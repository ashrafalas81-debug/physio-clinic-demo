-- Phase 4 Step 0: Two fixes
-- Fix A: Deactivating a package must NOT zero out its remaining sessions in balance views/functions.
--        is_active only controls whether new completed sessions auto-charge to that package.
-- Fix B: Allow owner and admin to correct a non-void payment's amount ONLY through
--        correct_payment_amount(payment_id, new_amount, reason) with an audit trail in payment_corrections.
--        Direct UPDATE of payments.amount stays blocked.

-- ============================================================================
-- FIX A: Remaining sessions count every package that still has capacity
-- ============================================================================
create or replace view public.patient_session_balances_view as
with per_pkg as (
  select
    p.id,
    p.patient_id,
    p.is_active,
    p.total_sessions,
    coalesce(su.used_count, 0)::int as used_count,
    greatest(p.total_sessions - coalesce(su.used_count, 0)::int, 0)::int as pkg_remaining
  from public.packages p
  left join (
    select s.package_id, count(*)::int as used_count
    from public.sessions s
    where s.package_id is not null
    group by s.package_id
  ) su on su.package_id = p.id
),
agg as (
  select
    pp.patient_id,
    count(*) filter (where pp.is_active)::int as active_package_count,
    coalesce(sum(pp.total_sessions), 0)::int as total_sessions,
    coalesce(sum(pp.used_count), 0)::int as used_sessions,
    coalesce(sum(pp.pkg_remaining), 0)::int as remaining_sessions
  from per_pkg pp
  group by pp.patient_id
)
select
  pt.id as patient_id,
  coalesce(a.active_package_count, 0)::int as active_package_count,
  coalesce(a.total_sessions, 0)::int as total_sessions,
  coalesce(a.used_sessions, 0)::int as used_sessions,
  coalesce(a.remaining_sessions, 0)::int as remaining_sessions
from public.patients pt
left join agg a on a.patient_id = pt.id;

revoke all on public.patient_session_balances_view from public, anon, authenticated;

-- ============================================================================
-- FIX B: Audit table payment_corrections + correct_payment_amount() RPC
-- ============================================================================
create table public.payment_corrections (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  old_amount numeric(10,2) not null,
  new_amount numeric(10,2) not null check (new_amount > 0),
  reason text not null check (nullif(trim(reason), '') is not null),
  corrected_by uuid not null references public.profiles(id),
  corrected_at timestamptz not null default now()
);

create index payment_corrections_payment_id_idx
  on public.payment_corrections (payment_id, corrected_at desc);

alter table public.payment_corrections enable row level security;

revoke all on table public.payment_corrections from public, anon;
grant select on table public.payment_corrections to authenticated;

create policy payment_corrections_select_admin
  on public.payment_corrections
  for select
  to authenticated
  using (public.current_role() in ('owner', 'admin'));

-- Keep direct UPDATE of payments.amount blocked; allow only when invoked via correct_payment_amount()
create or replace function public.enforce_payment_update_rules()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller_id uuid;
  v_caller_role text;
  v_allow_amount_correction boolean;
begin
  v_caller_id := auth.uid();

  if v_caller_id is null then
    return new;
  end if;

  v_allow_amount_correction :=
    coalesce(current_setting('app.allow_payment_amount_correction', true), '') = 'true';

  if new.id is distinct from old.id
     or new.patient_id is distinct from old.patient_id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at
  then
    raise exception 'Immutable payment fields cannot be modified' using errcode = '42501';
  end if;

  if new.amount is distinct from old.amount and not v_allow_amount_correction then
    raise exception 'Direct update of payment amount is not allowed; use correct_payment_amount'
      using errcode = '42501';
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

create or replace function public.correct_payment_amount(
  payment_id uuid,
  new_amount numeric,
  reason text
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller_id uuid;
  v_caller_role text;
  v_trimmed_reason text;
  v_existing public.payments;
  v_updated public.payments;
  v_scaled_amount numeric(10,2);
begin
  v_caller_id := auth.uid();
  v_caller_role := public.current_role();

  if v_caller_id is null or v_caller_role not in ('owner', 'admin') then
    raise exception 'Only owner or admin can correct a payment amount' using errcode = '42501';
  end if;

  v_trimmed_reason := nullif(trim(coalesce(reason, '')), '');
  if v_trimmed_reason is null then
    raise exception 'A correction reason is required' using errcode = '23514';
  end if;

  if new_amount is null or new_amount <= 0 then
    raise exception 'Corrected amount must be greater than zero' using errcode = '23514';
  end if;

  v_scaled_amount := round(new_amount, 2)::numeric(10,2);

  select *
  into v_existing
  from public.payments p
  where p.id = correct_payment_amount.payment_id
  for update;

  if not found then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;

  if v_existing.is_void then
    raise exception 'Voided payments cannot be modified' using errcode = '42501';
  end if;

  if v_existing.amount = v_scaled_amount then
    raise exception 'New amount must differ from current amount' using errcode = '23514';
  end if;

  perform set_config('app.allow_payment_amount_correction', 'true', true);

  update public.payments p
  set amount = v_scaled_amount
  where p.id = v_existing.id
  returning * into v_updated;

  insert into public.payment_corrections (
    payment_id,
    old_amount,
    new_amount,
    reason,
    corrected_by
  )
  values (
    v_existing.id,
    v_existing.amount,
    v_scaled_amount,
    v_trimmed_reason,
    v_caller_id
  );

  return v_updated;
end;
$$;

revoke all on function public.correct_payment_amount(uuid, numeric, text) from public;
grant execute on function public.correct_payment_amount(uuid, numeric, text) to authenticated;
