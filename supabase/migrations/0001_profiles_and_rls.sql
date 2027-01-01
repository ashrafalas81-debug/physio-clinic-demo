-- Phase 1: Profiles table, auth trigger, current_role(), update guards, and RLS

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null check (role in ('owner', 'admin', 'reception', 'therapist', 'nurse', 'secretary')),
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index profiles_role_idx on public.profiles (role);
create index profiles_is_active_idx on public.profiles (is_active);

-- Security definer helper returning the active caller's role with pinned search_path
create or replace function public.current_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.is_active = true
$$;

revoke all on function public.current_role() from public;
grant execute on function public.current_role() to authenticated;

-- Trigger function to create a matching profile row whenever a new auth.users row is inserted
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
  v_raw_role := nullif(trim(new.raw_user_meta_data ->> 'role'), '');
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

revoke all on function public.handle_new_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Enforce column-level and role-transition rules on client updates
create or replace function public.enforce_profile_update_rules()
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

  -- Allow service role / SQL migrations where auth.uid() is null
  if v_caller_id is null then
    return new;
  end if;

  if new.id is distinct from old.id then
    raise exception 'Cannot change profile id' using errcode = '42501';
  end if;

  if new.created_at is distinct from old.created_at then
    raise exception 'Cannot change created_at' using errcode = '42501';
  end if;

  -- A user must never be able to change their own role through any client call
  if new.id = v_caller_id and new.role is distinct from old.role then
    raise exception 'Users cannot change their own role' using errcode = '42501';
  end if;

  v_caller_role := public.current_role();

  if v_caller_role is null then
    raise exception 'Account is inactive or unauthorized' using errcode = '42501';
  end if;

  -- Non-admin staff can only edit full_name and phone on their own row
  if v_caller_role not in ('owner', 'admin') then
    if new.id is distinct from v_caller_id then
      raise exception 'You can only update your own profile' using errcode = '42501';
    end if;

    if new.role is distinct from old.role or new.is_active is distinct from old.is_active then
      raise exception 'You can only update full_name and phone' using errcode = '42501';
    end if;

    return new;
  end if;

  -- Prevent admins and owners from deactivating themselves via client call
  if new.id = v_caller_id and new.is_active is distinct from old.is_active then
    raise exception 'Users cannot deactivate their own account' using errcode = '42501';
  end if;

  -- Admin cannot modify owner rows or assign owner role
  if v_caller_role = 'admin' then
    if old.role = 'owner' or new.role = 'owner' then
      raise exception 'Admins cannot modify owner accounts or assign owner role' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_profile_update_rules() from public;

drop trigger if exists trg_enforce_profile_update_rules on public.profiles;
create trigger trg_enforce_profile_update_rules
  before update on public.profiles
  for each row
  execute function public.enforce_profile_update_rules();

-- Enable RLS and revoke all anonymous / public access
alter table public.profiles enable row level security;

revoke all on table public.profiles from public;
revoke all on table public.profiles from anon;
grant select, update on table public.profiles to authenticated;

-- SELECT: own row, or owner/admin can read all rows
create policy profiles_select
  on public.profiles
  for select
  to authenticated
  using (
    id = auth.uid()
    or public.current_role() in ('owner', 'admin')
  );

-- UPDATE own row (column restrictions enforced by trg_enforce_profile_update_rules)
create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- UPDATE by admin: any row except owner rows (cannot promote to owner either)
create policy profiles_update_admin
  on public.profiles
  for update
  to authenticated
  using (
    public.current_role() = 'admin'
    and role <> 'owner'
  )
  with check (
    public.current_role() = 'admin'
    and role <> 'owner'
  );

-- UPDATE by owner: any row (self-role change still blocked by trigger)
create policy profiles_update_owner
  on public.profiles
  for update
  to authenticated
  using (public.current_role() = 'owner')
  with check (public.current_role() = 'owner');

-- Intentionally NO client INSERT or DELETE policies on public.profiles.
-- Staff creation is handled exclusively through the admin-create-user Edge Function.
