-- Fix Round 1:
-- B3: Remove therapist SELECT policies on packages and payments
-- S1: Owner/admin-only undo_appointment_completion(appointment_id, new_status)
--     deleting the created session and freeing the package slot atomically
-- S2: Use new.starts_at instead of now() for sessions.done_at
-- S3: Editable session notes (only owning therapist or owner/admin) with author & timestamp

-- ============================================================================
-- B3: Therapists must not read packages or payments at all
-- ============================================================================
drop policy if exists packages_select_therapist on public.packages;
drop policy if exists payments_select_therapist on public.payments;

-- ============================================================================
-- S2: Session date must be the appointment date (new.starts_at), not now()
-- ============================================================================
create or replace function public.create_session_on_appointment_completed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_next_session_no int;
  v_package_id uuid;
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    if exists (
      select 1
      from public.sessions s
      where s.appointment_id = new.id
    ) then
      return new;
    end if;

    perform pg_advisory_xact_lock(hashtext(new.patient_id::text));

    select coalesce(max(s.session_no), 0) + 1
    into v_next_session_no
    from public.sessions s
    where s.patient_id = new.patient_id;

    -- Pick the earliest active package with remaining capacity (> 0)
    select p.id
    into v_package_id
    from public.packages p
    where p.patient_id = new.patient_id
      and p.is_active = true
      and p.total_sessions > (
        select count(*)::int
        from public.sessions s
        where s.package_id = p.id
      )
    order by p.started_at asc, p.created_at asc
    limit 1;

    insert into public.sessions (
      patient_id,
      therapist_id,
      appointment_id,
      package_id,
      session_no,
      done_at,
      notes
    )
    values (
      new.patient_id,
      new.therapist_id,
      new.id,
      v_package_id,
      v_next_session_no,
      new.starts_at,
      new.notes
    )
    on conflict (appointment_id) where appointment_id is not null do nothing;
  end if;

  return new;
end;
$$;

-- ============================================================================
-- S1: Undo completion (owner and admin only) in one atomic transaction
-- ============================================================================
create or replace function public.enforce_appointment_update_rules()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller_id uuid;
  v_caller_role text;
  v_allow_undo boolean;
begin
  v_caller_id := auth.uid();

  if v_caller_id is null then
    return new;
  end if;

  if new.id is distinct from old.id then
    raise exception 'Cannot change appointment id' using errcode = '42501';
  end if;

  v_allow_undo :=
    coalesce(current_setting('app.allow_undo_completion', true), '') = 'true';

  -- Prevent leaving orphan sessions by requiring undo_appointment_completion()
  if old.status = 'completed' and new.status is distinct from 'completed' and not v_allow_undo then
    raise exception 'Use undo_appointment_completion to revert a completed appointment'
      using errcode = '42501';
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

create or replace function public.undo_appointment_completion(
  p_appointment_id uuid,
  p_new_status text
)
returns public.appointments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller_id uuid;
  v_caller_role text;
  v_existing public.appointments;
  v_updated public.appointments;
begin
  v_caller_id := auth.uid();
  v_caller_role := public.current_role();

  if v_caller_id is null or v_caller_role not in ('owner', 'admin') then
    raise exception 'Only owner or admin can undo appointment completion'
      using errcode = '42501';
  end if;

  if p_new_status not in ('scheduled', 'cancelled') then
    raise exception 'Target status must be scheduled or cancelled'
      using errcode = '23514';
  end if;

  select *
  into v_existing
  from public.appointments a
  where a.id = p_appointment_id
  for update;

  if not found then
    raise exception 'Appointment not found' using errcode = 'P0002';
  end if;

  if v_existing.status <> 'completed' then
    raise exception 'Only completed appointments can be undone'
      using errcode = '23514';
  end if;

  -- Serialize against package balance/session creation for this patient
  perform pg_advisory_xact_lock(hashtext(v_existing.patient_id::text));

  -- 1. Delete the session created by this appointment (frees package slot)
  delete from public.sessions s
  where s.appointment_id = v_existing.id;

  -- 2. Revert appointment status in the same transaction
  perform set_config('app.allow_undo_completion', 'true', true);

  update public.appointments a
  set status = p_new_status
  where a.id = v_existing.id
  returning * into v_updated;

  return v_updated;
end;
$$;

revoke all on function public.undo_appointment_completion(uuid, text) from public;
grant execute on function public.undo_appointment_completion(uuid, text) to authenticated;

-- ============================================================================
-- S3: Editable session notes with author & timestamp + strict RLS
-- ============================================================================
alter table public.sessions
  add column if not exists notes_updated_by uuid references public.profiles(id),
  add column if not exists notes_updated_at timestamptz;

create or replace function public.enforce_session_update_rules()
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

  if new.id is distinct from old.id
     or new.patient_id is distinct from old.patient_id
     or new.therapist_id is distinct from old.therapist_id
     or new.appointment_id is distinct from old.appointment_id
     or new.package_id is distinct from old.package_id
     or new.session_no is distinct from old.session_no
     or new.done_at is distinct from old.done_at
  then
    raise exception 'Only session notes can be edited' using errcode = '42501';
  end if;

  v_caller_role := public.current_role();

  if v_caller_role not in ('owner', 'admin')
     and not (v_caller_role = 'therapist' and old.therapist_id = v_caller_id)
  then
    raise exception 'Only the owning therapist or owner/admin can edit session notes'
      using errcode = '42501';
  end if;

  new.notes_updated_by := v_caller_id;
  new.notes_updated_at := now();

  return new;
end;
$$;

revoke all on function public.enforce_session_update_rules() from public;

drop trigger if exists trg_enforce_session_update_rules on public.sessions;
create trigger trg_enforce_session_update_rules
  before update on public.sessions
  for each row
  execute function public.enforce_session_update_rules();

grant update on table public.sessions to authenticated;

drop policy if exists sessions_update_owner_admin on public.sessions;
create policy sessions_update_owner_admin
  on public.sessions
  for update
  to authenticated
  using (public.current_role() in ('owner', 'admin'))
  with check (public.current_role() in ('owner', 'admin'));

drop policy if exists sessions_update_therapist_own on public.sessions;
create policy sessions_update_therapist_own
  on public.sessions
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

-- Safe session listing with author name (no staff phone numbers exposed)
create or replace function public.list_patient_sessions(p_patient_id uuid)
returns table (
  id uuid,
  patient_id uuid,
  therapist_id uuid,
  appointment_id uuid,
  package_id uuid,
  session_no int,
  done_at timestamptz,
  notes text,
  notes_updated_by uuid,
  notes_updated_at timestamptz,
  therapist_name text,
  notes_updated_by_name text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
begin
  v_role := public.current_role();

  if v_role is null or v_role not in ('owner', 'admin', 'reception', 'therapist') then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  if v_role in ('owner', 'admin', 'reception') then
    return query
    select
      s.id,
      s.patient_id,
      s.therapist_id,
      s.appointment_id,
      s.package_id,
      s.session_no,
      s.done_at,
      s.notes,
      s.notes_updated_by,
      s.notes_updated_at,
      th.full_name as therapist_name,
      au.full_name as notes_updated_by_name
    from public.sessions s
    left join public.profiles th on th.id = s.therapist_id
    left join public.profiles au on au.id = s.notes_updated_by
    where s.patient_id = p_patient_id
    order by s.session_no desc;
  else
    return query
    select
      s.id,
      s.patient_id,
      s.therapist_id,
      s.appointment_id,
      s.package_id,
      s.session_no,
      s.done_at,
      s.notes,
      s.notes_updated_by,
      s.notes_updated_at,
      th.full_name as therapist_name,
      au.full_name as notes_updated_by_name
    from public.sessions s
    left join public.profiles th on th.id = s.therapist_id
    left join public.profiles au on au.id = s.notes_updated_by
    where s.patient_id = p_patient_id
      and s.therapist_id = auth.uid()
    order by s.session_no desc;
  end if;
end;
$$;

revoke all on function public.list_patient_sessions(uuid) from public;
grant execute on function public.list_patient_sessions(uuid) to authenticated;
