-- Phase 2:
-- Step 0: Fix handle_new_user() to read role ONLY from raw_app_meta_data (server-only)
-- Step 1: patients, appointments (with GiST no-overlap constraint), sessions (auto-created on completed)
-- Step 2: Strict RLS and column-update guards across all three tables + safe therapist list RPC

-- ============================================================================
-- STEP 0: Fix signup role escalation hole in handle_new_user()
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_raw_role text;
  v_role text;
  v_full_name text;
  v_phone text;
begin
  -- Read role ONLY from server-controlled raw_app_meta_data, never raw_user_meta_data
  v_raw_role := nullif(trim(new.raw_app_meta_data ->> 'role'), '');
  if v_raw_role in ('owner', 'admin', 'reception', 'therapist', 'nurse', 'secretary') then
    v_role := v_raw_role;
  else
    v_role := 'therapist';
  end if;

  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'موظف جديد'
  );

  v_phone := nullif(trim(new.raw_user_meta_data ->> 'phone'), '');

  insert into public.profiles (id, full_name, role, phone)
  values (new.id, v_full_name, v_role, v_phone)
  on conflict (id) do nothing;

  return new;
end;
$$;

-- ============================================================================
-- STEP 1: Extensions & Tables
-- ============================================================================
create extension if not exists btree_gist;

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  date_of_birth date,
  gender text check (gender in ('male', 'female')),
  department text check (department in ('physio', 'pediatric')),
  referring_doctor text,
  notes text,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create index patients_full_name_idx on public.patients (full_name);
create index patients_phone_idx on public.patients (phone);
create index patients_is_active_idx on public.patients (is_active);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  therapist_id uuid not null references public.profiles(id),
  starts_at timestamptz not null,
  duration_min int not null default 45 check (duration_min > 0),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'arrived', 'completed', 'no_show', 'cancelled')),
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create index appointments_patient_id_idx on public.appointments (patient_id);
create index appointments_therapist_starts_idx on public.appointments (therapist_id, starts_at);
create index appointments_starts_at_idx on public.appointments (starts_at);

-- Immutable helper for GiST exclusion constraint (minute intervals have fixed UTC length)
create or replace function public.appointment_time_range(
  p_starts_at timestamptz,
  p_duration_min int
)
returns tstzrange
language sql
immutable
strict
set search_path = public, pg_temp
as $$
  select tstzrange(
    p_starts_at,
    p_starts_at + make_interval(mins => p_duration_min),
    '[)'
  )
$$;

alter table public.appointments
  add constraint appointments_no_overlap
  exclude using gist (
    therapist_id with =,
    public.appointment_time_range(starts_at, duration_min) with &&
  )
  where (status <> 'cancelled');

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  therapist_id uuid not null references public.profiles(id),
  appointment_id uuid references public.appointments(id),
  session_no int not null check (session_no > 0),
  done_at timestamptz not null default now(),
  notes text
);

create index sessions_patient_id_idx on public.sessions (patient_id, session_no desc);
create index sessions_therapist_id_idx on public.sessions (therapist_id, done_at desc);

-- Guarantee at most one session row per appointment
create unique index sessions_unique_appointment_idx
  on public.sessions (appointment_id)
  where appointment_id is not null;

-- ============================================================================
-- STEP 2: Triggers for appointment update rules & auto-creating session rows
-- ============================================================================

-- Therapists may only update status and notes on their own appointments
create or replace function public.enforce_appointment_update_rules()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller_id uuid;
  v_caller_role text;
begin
  v_caller_id := auth.uid();

  if v_caller_id is null then
    return new;
  end if;

  if new.id is distinct from old.id then
    raise exception 'Cannot change appointment id' using errcode = '42501';
  end if;

  v_caller_role := public.current_role();

  if v_caller_role = 'therapist' then
    if old.therapist_id is distinct from v_caller_id then
      raise exception 'Therapists can only update their own appointments' using errcode = '42501';
    end if;

    if new.patient_id is distinct from old.patient_id
       or new.therapist_id is distinct from old.therapist_id
       or new.starts_at is distinct from old.starts_at
       or new.duration_min is distinct from old.duration_min
       or new.created_by is distinct from old.created_by
       or new.created_at is distinct from old.created_at
    then
      raise exception 'Therapists may only change appointment status and notes' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_appointment_update_rules() from public;

drop trigger if exists trg_enforce_appointment_update_rules on public.appointments;
create trigger trg_enforce_appointment_update_rules
  before update on public.appointments
  for each row
  execute function public.enforce_appointment_update_rules();

-- Create exactly one session row when an appointment is marked completed
create or replace function public.create_session_on_appointment_completed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_next_session_no int;
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    -- Prevent duplicate session creation if one already exists for this appointment
    if exists (
      select 1
      from public.sessions s
      where s.appointment_id = new.id
    ) then
      return new;
    end if;

    -- Serialize per-patient session numbering within the transaction
    perform pg_advisory_xact_lock(hashtext(new.patient_id::text));

    select coalesce(max(s.session_no), 0) + 1
    into v_next_session_no
    from public.sessions s
    where s.patient_id = new.patient_id;

    insert into public.sessions (
      patient_id,
      therapist_id,
      appointment_id,
      session_no,
      done_at,
      notes
    )
    values (
      new.patient_id,
      new.therapist_id,
      new.id,
      v_next_session_no,
      now(),
      new.notes
    )
    on conflict (appointment_id) where appointment_id is not null do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.create_session_on_appointment_completed() from public;

drop trigger if exists trg_create_session_on_appointment_completed on public.appointments;
create trigger trg_create_session_on_appointment_completed
  after insert or update of status on public.appointments
  for each row
  execute function public.create_session_on_appointment_completed();

-- ============================================================================
-- STEP 3: Safe therapist directory RPC (never exposes staff phone numbers)
-- ============================================================================
create or replace function public.list_therapists()
returns table (
  id uuid,
  full_name text,
  is_active boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id, p.full_name, p.is_active
  from public.profiles p
  where p.role = 'therapist'
    and (
      public.current_role() in ('owner', 'admin', 'reception')
      or (public.current_role() = 'therapist' and p.id = auth.uid())
    )
  order by p.full_name asc
$$;

revoke all on function public.list_therapists() from public;
grant execute on function public.list_therapists() to authenticated;

-- ============================================================================
-- STEP 4: Row Level Security (patients, appointments, sessions)
-- ============================================================================

-- PATIENTS
alter table public.patients enable row level security;

revoke all on table public.patients from public, anon;
grant select, insert, update on table public.patients to authenticated;

create policy patients_select_staff
  on public.patients
  for select
  to authenticated
  using (public.current_role() in ('owner', 'admin', 'reception'));

create policy patients_select_therapist
  on public.patients
  for select
  to authenticated
  using (
    public.current_role() = 'therapist'
    and exists (
      select 1
      from public.appointments a
      where a.patient_id = patients.id
        and a.therapist_id = auth.uid()
    )
  );

create policy patients_insert_staff
  on public.patients
  for insert
  to authenticated
  with check (public.current_role() in ('owner', 'admin', 'reception'));

create policy patients_update_staff
  on public.patients
  for update
  to authenticated
  using (public.current_role() in ('owner', 'admin', 'reception'))
  with check (public.current_role() in ('owner', 'admin', 'reception'));

-- APPOINTMENTS
alter table public.appointments enable row level security;

revoke all on table public.appointments from public, anon;
grant select, insert, update, delete on table public.appointments to authenticated;

create policy appointments_all_staff
  on public.appointments
  for all
  to authenticated
  using (public.current_role() in ('owner', 'admin', 'reception'))
  with check (public.current_role() in ('owner', 'admin', 'reception'));

create policy appointments_select_therapist
  on public.appointments
  for select
  to authenticated
  using (
    public.current_role() = 'therapist'
    and therapist_id = auth.uid()
  );

create policy appointments_update_therapist
  on public.appointments
  for update
  to authenticated
  using (
    public.current_role() = 'therapist'
    and therapist_id = auth.uid()
  )
  with check (
    public.current_role() = 'therapist'
    and therapist_id = auth.uid()
  );

-- SESSIONS
alter table public.sessions enable row level security;

revoke all on table public.sessions from public, anon;
grant select, insert on table public.sessions to authenticated;

create policy sessions_select_staff
  on public.sessions
  for select
  to authenticated
  using (public.current_role() in ('owner', 'admin', 'reception'));

create policy sessions_select_therapist
  on public.sessions
  for select
  to authenticated
  using (
    public.current_role() = 'therapist'
    and therapist_id = auth.uid()
  );

create policy sessions_insert_therapist
  on public.sessions
  for insert
  to authenticated
  with check (
    public.current_role() = 'therapist'
    and therapist_id = auth.uid()
  );
