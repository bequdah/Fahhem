-- Run in the SQL Editor of your Fahhem Supabase project.
-- No service-role key is needed. Auth manages account/password records.
begin;

create table if not exists public.lectures (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null check (mime_type in ('application/pdf','image/png','image/jpeg')),
  file_size bigint not null check (file_size between 1 and 26214400),
  slide_count integer not null check (slide_count between 1 and 10000),
  status text not null default 'uploading' check (status in ('uploading','ready')),
  storage_path text generated always as (user_id::text || '/' || id::text) stored unique,
  created_at timestamptz not null default now()
);

create index if not exists lectures_user_created_idx on public.lectures(user_id, created_at desc);
alter table public.lectures enable row level security;
revoke all on public.lectures from anon, authenticated;
grant select, delete on public.lectures to authenticated;
grant insert (id, file_name, mime_type, file_size, slide_count) on public.lectures to authenticated;
grant update (status) on public.lectures to authenticated;

drop policy if exists "lecture read own" on public.lectures;
create policy "lecture read own" on public.lectures for select to authenticated
using ((select auth.uid()) = user_id);
drop policy if exists "lecture insert own" on public.lectures;
create policy "lecture insert own" on public.lectures for insert to authenticated
with check ((select auth.uid()) = user_id and status = 'uploading');
drop policy if exists "lecture update own" on public.lectures;
create policy "lecture update own" on public.lectures for update to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "lecture delete own" on public.lectures;
create policy "lecture delete own" on public.lectures for delete to authenticated
using ((select auth.uid()) = user_id);

-- A private bucket, with a 25 MiB limit per object and restricted MIME types.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lecture-files', 'lecture-files', false, 26214400, array['application/pdf','image/png','image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "lecture object insert own" on storage.objects;
create policy "lecture object insert own" on storage.objects for insert to authenticated
with check (
  bucket_id = 'lecture-files'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.lectures l where l.storage_path = name
              and l.user_id = (select auth.uid()) and l.status = 'uploading')
);
drop policy if exists "lecture object read own" on storage.objects;
create policy "lecture object read own" on storage.objects for select to authenticated
using (bucket_id = 'lecture-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "lecture object delete own" on storage.objects;
create policy "lecture object delete own" on storage.objects for delete to authenticated
using (bucket_id = 'lecture-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- No UPDATE policy: one uploaded file is immutable. Delete and upload a new file instead.
commit;
