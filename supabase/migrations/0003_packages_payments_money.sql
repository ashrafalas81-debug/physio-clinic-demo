-- Phase 3: Packages, Payments (append-only with voiding), Session package charging,
-- SQL remaining-session balances, and owner/admin-only money aggregate functions

-- ============================================================================
-- STEP 1: Tables & Column Additions
-- ============================================================================
create table public.packages (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  title text not null default 'باقة جلسات',
  total_sessions int not null check (total_sessions > 0),
  price numeric(10,2) not null check (price >= 0),
  started_at date not null default current_date,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create index packages_patient_id_idx on public.packages (patient_id, is_active);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  package_id uuid references public.packages(id),
  amount numeric(10,2) not null check (amount > 0),
  method text not null check (method in ('cash', 'transfer', 'card')),
  paid_at timestamptz not null default now(),
  note text,
  is_void boolean not null default false,
  voided_by uuid references public.profiles(id),
  void_reason text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  constraint payments_void_reason_required check (
    not is_void or nullif(trim(coalesce(void_reason, '')), '') is not null
  )
);

create index payments_patient_id_idx on public.payments (patient_id, paid_at desc);
create index payments_paid_at_idx on public.payments (paid_at desc);
create index payments_package_id_idx on public.payments (package_id);

-- Link completed sessions to a package when charged (NULL = unpaid session)
alter table public.sessions
  add column if not exists package_id uuid references public.packages(id);

create index if not exists sessions_package_id_idx on public.sessions (package_id);

-- ============================================================================
-- STEP 2: Payment Immutability & Voiding Rules (never delete; owner/admin void)
-- ============================================================================
create or replace function public.enforce_payment_update_rules()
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
     or new.amount is distinct from old.amount
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at
  then
    raise exception 'Immutable payment fields cannot be modified' using errcode = '42501';
  end if;

  if old.is_void then
    raise exception 'Voided payments cannot be modified' using errcode = '42501';
  end if;

  v_caller_role := public.current_role();

  if new.is_void is distinct from old.is_void
     or new.voided_by is distinct from old.voided_by
     or new.void_reason is distinct from old.void_reason
  then
    if v_caller_role not in ('owner', 'admin') then
      raise exception 'Only owner or admin can void a payment' using errcode = '42501';
    end if;

    if not new.is_void then
      raise exception 'Voided status cannot be cleared' using errcode = '42501';
    end if;

    if nullif(trim(coalesce(new.void_reason, '')), '') is null then
      raise exception 'A void reason is required' using errcode = '23514';
    end if;

    new.voided_by := v_caller_id;
    new.void_reason := trim(new.void_reason);
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_payment_update_rules() from public;

drop trigger if exists trg_enforce_payment_update_rules on public.payments;
create trigger trg_enforce_payment_update_rules
  before update on public.payments
  for each row
  execute function public.enforce_payment_update_rules();

-- ============================================================================
-- STEP 3: Auto-charge completed appointments to an active package if available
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

    -- Serialize per-patient session numbering and package charging
    perform pg_advisory_xact_lock(hashtext(new.patient_id::text));

    select coalesce(max(s.session_no), 0) + 1
    into v_next_session_no
    from public.sessions s
    where s.patient_id = new.patient_id;

    -- Pick the earliest active package with remaining sessions (> 0)
    -- If none exists, v_package_id stays NULL (unpaid session; remaining never goes negative)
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
      now(),
      new.notes
    )
    on conflict (appointment_id) where appointment_id is not null do nothing;
  end if;

  return new;
end;
$$;

-- ============================================================================
-- STEP 4: SQL View & Functions for Remaining Sessions and Money Aggregates
-- ============================================================================

-- Remaining sessions = sum(total_sessions of active packages) - count(sessions charged to those packages)
create or replace view public.patient_session_balances_view as
with active_pkgs as (
  select
    p.id,
    p.patient_id,
    p.total_sessions
  from public.packages p
  where p.is_active = true
),
pkg_usage as (
  select
    ap.patient_id,
    count(ap.id)::int as active_package_count,
    coalesce(sum(ap.total_sessions), 0)::int as total_sessions,
    coalesce(sum(coalesce(su.used_count, 0)), 0)::int as used_sessions
  from active_pkgs ap
  left join (
    select s.package_id, count(*)::int as used_count
    from public.sessions s
    where s.package_id is not null
    group by s.package_id
  ) su on su.package_id = ap.id
  group by ap.patient_id
)
select
  pt.id as patient_id,
  coalesce(pu.active_package_count, 0)::int as active_package_count,
  coalesce(pu.total_sessions, 0)::int as total_sessions,
  coalesce(pu.used_sessions, 0)::int as used_sessions,
  greatest(coalesce(pu.total_sessions, 0) - coalesce(pu.used_sessions, 0), 0)::int as remaining_sessions
from public.patients pt
left join pkg_usage pu on pu.patient_id = pt.id;

revoke all on public.patient_session_balances_view from public, anon, authenticated;

-- Accurate remaining sessions for authorized staff (no money figures exposed)
create or replace function public.get_patient_session_balances(
  p_patient_ids uuid[] default null
)
returns table (
  patient_id uuid,
  active_package_count int,
  total_sessions int,
  used_sessions int,
  remaining_sessions int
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
      v.patient_id,
      v.active_package_count,
      v.total_sessions,
      v.used_sessions,
      v.remaining_sessions
    from public.patient_session_balances_view v
    where p_patient_ids is null or v.patient_id = any(p_patient_ids);
  else
    return query
    select
      v.patient_id,
      v.active_package_count,
      v.total_sessions,
      v.used_sessions,
      v.remaining_sessions
    from public.patient_session_balances_view v
    where (p_patient_ids is null or v.patient_id = any(p_patient_ids))
      and exists (
        select 1
        from public.appointments a
        where a.patient_id = v.patient_id
          and a.therapist_id = auth.uid()
      );
  end if;
end;
$$;

revoke all on function public.get_patient_session_balances(uuid[]) from public;
grant execute on function public.get_patient_session_balances(uuid[]) to authenticated;

-- Per-package used/remaining counts for a patient (no money aggregates)
create or replace function public.get_patient_package_usage(
  p_patient_id uuid
)
returns table (
  package_id uuid,
  used_sessions int,
  remaining_sessions int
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

  if v_role = 'therapist' and not exists (
    select 1
    from public.appointments a
    where a.patient_id = p_patient_id
      and a.therapist_id = auth.uid()
  ) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  return query
  select
    p.id as package_id,
    count(s.id)::int as used_sessions,
    greatest(p.total_sessions - count(s.id)::int, 0)::int as remaining_sessions
  from public.packages p
  left join public.sessions s on s.package_id = p.id
  where p.patient_id = p_patient_id
  group by p.id, p.total_sessions;
end;
$$;

revoke all on function public.get_patient_package_usage(uuid) from public;
grant execute on function public.get_patient_package_usage(uuid) to authenticated;

-- Patient paid total (numeric(10,2) computed in SQL; owner/admin/reception only, never therapists)
create or replace function public.get_patient_paid_total(
  p_patient_id uuid
)
returns table (
  paid_total numeric(10,2),
  packages_total numeric(10,2),
  unpaid_sessions_count int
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

  if v_role is null or v_role not in ('owner', 'admin', 'reception') then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  return query
  select
    coalesce((
      select sum(pay.amount)::numeric(10,2)
      from public.payments pay
      where pay.patient_id = p_patient_id
        and pay.is_void = false
    ), 0.00::numeric(10,2)) as paid_total,
    coalesce((
      select sum(pkg.price)::numeric(10,2)
      from public.packages pkg
      where pkg.patient_id = p_patient_id
    ), 0.00::numeric(10,2)) as packages_total,
    coalesce((
      select count(*)::int
      from public.sessions s
      where s.patient_id = p_patient_id
        and s.package_id is null
    ), 0) as unpaid_sessions_count;
end;
$$;

revoke all on function public.get_patient_paid_total(uuid) from public;
grant execute on function public.get_patient_paid_total(uuid) to authenticated;

-- Clinic-wide money aggregates (STRICTLY owner and admin only)
create or replace function public.get_money_summary()
returns table (
  today_revenue numeric(10,2),
  month_revenue numeric(10,2),
  outstanding_balance numeric(10,2),
  unpaid_sessions_count int
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
  v_cairo_today date;
  v_cairo_month_start date;
begin
  v_role := public.current_role();

  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'Only owner or admin can view revenue summaries' using errcode = '42501';
  end if;

  v_cairo_today := (now() at time zone 'Africa/Cairo')::date;
  v_cairo_month_start := date_trunc('month', now() at time zone 'Africa/Cairo')::date;

  return query
  select
    coalesce((
      select sum(pay.amount)::numeric(10,2)
      from public.payments pay
      where pay.is_void = false
        and (pay.paid_at at time zone 'Africa/Cairo')::date = v_cairo_today
    ), 0.00::numeric(10,2)) as today_revenue,

    coalesce((
      select sum(pay.amount)::numeric(10,2)
      from public.payments pay
      where pay.is_void = false
        and (pay.paid_at at time zone 'Africa/Cairo')::date >= v_cairo_month_start
        and (pay.paid_at at time zone 'Africa/Cairo')::date <= v_cairo_today
    ), 0.00::numeric(10,2)) as month_revenue,

    greatest(
      coalesce((select sum(pkg.price)::numeric(10,2) from public.packages pkg), 0.00::numeric(10,2))
      - coalesce((select sum(pay.amount)::numeric(10,2) from public.payments pay where pay.is_void = false), 0.00::numeric(10,2)),
      0.00::numeric(10,2)
    )::numeric(10,2) as outstanding_balance,

    coalesce((
      select count(*)::int
      from public.sessions s
      where s.package_id is null
    ), 0) as unpaid_sessions_count;
end;
$$;

revoke all on function public.get_money_summary() from public;
grant execute on function public.get_money_summary() to authenticated;

-- ============================================================================
-- STEP 5: Row Level Security (packages, payments)
-- ============================================================================

-- PACKAGES
alter table public.packages enable row level security;

revoke all on table public.packages from public, anon;
grant select, insert, update on table public.packages to authenticated;

create policy packages_select_staff
  on public.packages
  for select
  to authenticated
  using (public.current_role() in ('owner', 'admin', 'reception'));

create policy packages_select_therapist
  on public.packages
  for select
  to authenticated
  using (
    public.current_role() = 'therapist'
    and exists (
      select 1
      from public.appointments a
      where a.patient_id = packages.patient_id
        and a.therapist_id = auth.uid()
    )
  );

create policy packages_insert_staff
  on public.packages
  for insert
  to authenticated
  with check (public.current_role() in ('owner', 'admin', 'reception'));

create policy packages_update_staff
  on public.packages
  for update
  to authenticated
  using (public.current_role() in ('owner', 'admin', 'reception'))
  with check (public.current_role() in ('owner', 'admin', 'reception'));

-- PAYMENTS (never delete; voiding restricted to owner/admin in trigger)
alter table public.payments enable row level security;

revoke all on table public.payments from public, anon;
grant select, insert, update on table public.payments to authenticated;

create policy payments_select_staff
  on public.payments
  for select
  to authenticated
  using (public.current_role() in ('owner', 'admin', 'reception'));

create policy payments_select_therapist
  on public.payments
  for select
  to authenticated
  using (
    public.current_role() = 'therapist'
    and exists (
      select 1
      from public.appointments a
      where a.patient_id = payments.patient_id
        and a.therapist_id = auth.uid()
    )
  );

create policy payments_insert_staff
  on public.payments
  for insert
  to authenticated
  with check (public.current_role() in ('owner', 'admin', 'reception'));

create policy payments_update_staff
  on public.payments
  for update
  to authenticated
  using (public.current_role() in ('owner', 'admin', 'reception'))
  with check (public.current_role() in ('owner', 'admin', 'reception'));
