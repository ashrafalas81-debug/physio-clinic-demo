-- Phase 4: Private patient-files storage bucket, patient_files table,
-- report_links table, and public get_shared_report(token) security definer RPC

-- ============================================================================
-- 1. PRIVATE STORAGE BUCKET: patient-files (10 MB, images + PDF only)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'patient-files',
  'patient-files',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

-- Storage object RLS policies for bucket 'patient-files'
-- Path convention: {patient_id}/{uuid}.{ext}
drop policy if exists patient_files_storage_select_staff on storage.objects;
create policy patient_files_storage_select_staff
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'patient-files'
    and public.current_role() in ('owner', 'admin', 'reception')
  );

drop policy if exists patient_files_storage_insert_staff on storage.objects;
create policy patient_files_storage_insert_staff
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'patient-files'
    and public.current_role() in ('owner', 'admin', 'reception')
  );

drop policy if exists patient_files_storage_delete_staff on storage.objects;
create policy patient_files_storage_delete_staff
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'patient-files'
    and public.current_role() in ('owner', 'admin', 'reception')
  );

drop policy if exists patient_files_storage_select_therapist on storage.objects;
create policy patient_files_storage_select_therapist
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'patient-files'
    and public.current_role() = 'therapist'
    and exists (
      select 1
      from public.appointments a
      where a.patient_id::text = (storage.foldername(name))[1]
        and a.therapist_id = auth.uid()
    )
  );

drop policy if exists patient_files_storage_insert_therapist on storage.objects;
create policy patient_files_storage_insert_therapist
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'patient-files'
    and public.current_role() = 'therapist'
    and exists (
      select 1
      from public.appointments a
      where a.patient_id::text = (storage.foldername(name))[1]
        and a.therapist_id = auth.uid()
    )
  );

-- ============================================================================
-- 2. TABLE: public.patient_files + RLS
-- ============================================================================
create table public.patient_files (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  uploaded_by uuid references public.profiles(id),
  file_path text not null unique,
  file_name text not null,
  mime_type text,
  size_bytes bigint check (size_bytes is null or (size_bytes >= 0 and size_bytes <= 10485760)),
  note text,
  created_at timestamptz not null default now()
);

create index patient_files_patient_id_idx on public.patient_files (patient_id, created_at desc);

alter table public.patient_files enable row level security;

revoke all on table public.patient_files from public, anon;
grant select, insert, delete on table public.patient_files to authenticated;

create policy patient_files_select_staff
  on public.patient_files
  for select
  to authenticated
  using (public.current_role() in ('owner', 'admin', 'reception'));

create policy patient_files_insert_staff
  on public.patient_files
  for insert
  to authenticated
  with check (public.current_role() in ('owner', 'admin', 'reception'));

create policy patient_files_delete_staff
  on public.patient_files
  for delete
  to authenticated
  using (public.current_role() in ('owner', 'admin', 'reception'));

create policy patient_files_select_therapist
  on public.patient_files
  for select
  to authenticated
  using (
    public.current_role() = 'therapist'
    and exists (
      select 1
      from public.appointments a
      where a.patient_id = patient_files.patient_id
        and a.therapist_id = auth.uid()
    )
  );

create policy patient_files_insert_therapist
  on public.patient_files
  for insert
  to authenticated
  with check (
    public.current_role() = 'therapist'
    and exists (
      select 1
      from public.appointments a
      where a.patient_id = patient_files.patient_id
        and a.therapist_id = auth.uid()
    )
  );

-- ============================================================================
-- 3. TABLE: public.report_links + RLS
-- ============================================================================
create table public.report_links (
  token uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  created_by uuid references public.profiles(id),
  expires_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now()
);

create index report_links_patient_id_idx on public.report_links (patient_id, expires_at desc);

alter table public.report_links enable row level security;

revoke all on table public.report_links from public, anon;
grant select, insert on table public.report_links to authenticated;

create policy report_links_select_staff
  on public.report_links
  for select
  to authenticated
  using (public.current_role() in ('owner', 'admin', 'reception'));

create policy report_links_insert_staff
  on public.report_links
  for insert
  to authenticated
  with check (public.current_role() in ('owner', 'admin', 'reception'));

create policy report_links_select_therapist
  on public.report_links
  for select
  to authenticated
  using (
    public.current_role() = 'therapist'
    and exists (
      select 1
      from public.appointments a
      where a.patient_id = report_links.patient_id
        and a.therapist_id = auth.uid()
    )
  );

create policy report_links_insert_therapist
  on public.report_links
  for insert
  to authenticated
  with check (
    public.current_role() = 'therapist'
    and exists (
      select 1
      from public.appointments a
      where a.patient_id = report_links.patient_id
        and a.therapist_id = auth.uid()
    )
  );

-- ============================================================================
-- 4. PUBLIC SECURITY DEFINER RPC: get_shared_report(token uuid)
--    Callable without login; exposes ONLY the patient report fields (no revenue).
-- ============================================================================
create or replace function public.get_shared_report(p_token uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_link public.report_links;
  v_patient public.patients;
  v_therapist_name text;
  v_sessions jsonb;
  v_session_count int;
begin
  select *
  into v_link
  from public.report_links rl
  where rl.token = p_token
    and rl.expires_at > now();

  if not found then
    raise exception 'Report link is invalid or expired' using errcode = 'P0002';
  end if;

  select *
  into v_patient
  from public.patients p
  where p.id = v_link.patient_id;

  if not found then
    raise exception 'Report link is invalid or expired' using errcode = 'P0002';
  end if;

  -- Primary therapist name from latest session or latest appointment
  select pr.full_name
  into v_therapist_name
  from public.sessions s
  join public.profiles pr on pr.id = s.therapist_id
  where s.patient_id = v_patient.id
  order by s.done_at desc
  limit 1;

  if v_therapist_name is null then
    select pr.full_name
    into v_therapist_name
    from public.appointments a
    join public.profiles pr on pr.id = a.therapist_id
    where a.patient_id = v_patient.id
    order by a.starts_at desc
    limit 1;
  end if;

  select
    count(*)::int,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'session_no', s.session_no,
          'done_at', s.done_at,
          'notes', s.notes,
          'therapist_name', pr.full_name
        )
        order by s.session_no asc
      ),
      '[]'::jsonb
    )
  into v_session_count, v_sessions
  from public.sessions s
  left join public.profiles pr on pr.id = s.therapist_id
  where s.patient_id = v_patient.id;

  return jsonb_build_object(
    'patient_name', v_patient.full_name,
    'date_of_birth', v_patient.date_of_birth,
    'phone', v_patient.phone,
    'department', v_patient.department,
    'referring_doctor', v_patient.referring_doctor,
    'notes', v_patient.notes,
    'therapist_name', v_therapist_name,
    'session_count', v_session_count,
    'sessions', v_sessions,
    'expires_at', v_link.expires_at
  );
end;
$$;

revoke all on function public.get_shared_report(uuid) from public;
grant execute on function public.get_shared_report(uuid) to anon, authenticated;
