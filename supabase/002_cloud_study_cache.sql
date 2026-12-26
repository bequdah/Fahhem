-- Run in the Fahhem project SQL Editor before enabling the Cloud Cache.
begin;

create table if not exists public.study_cache (
  user_id uuid not null references auth.users(id) on delete cascade,
  cache_key text not null check (cache_key ~ '^[0-9a-f]{64}$'),
  mode text not null check (mode in ('explain', 'questions', 'exam')),
  result jsonb not null check (jsonb_typeof(result) in ('object', 'array')
    and octet_length(result::text) <= 1048576),
  created_at timestamptz not null default now(),
  primary key (user_id, cache_key)
);
alter table public.study_cache enable row level security;

-- Students cannot call the table directly or forge generated answers.
-- The existing authenticated Express routes scope every read and write by verified user ID.
revoke all on public.study_cache from public, anon, authenticated;
grant select, insert, update on public.study_cache to service_role;
commit;
