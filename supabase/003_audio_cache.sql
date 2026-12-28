-- Run once in the Fahhem Supabase SQL Editor before deploying Lecture Mode.
-- Private bucket, no browser-role object policies. Only the server secret can access it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fahhem-audio-cache', 'fahhem-audio-cache', false, 8388608, array['application/json'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
