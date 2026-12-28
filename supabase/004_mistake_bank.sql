-- Private mistake bank. Run after 001_accounts_and_lectures.sql.
begin;
alter table public.lectures add column if not exists file_fingerprint text
  check (file_fingerprint ~ '^[0-9a-f]{64}$');
grant insert (file_fingerprint), update (file_fingerprint) on public.lectures to authenticated;
create index if not exists lectures_user_fingerprint_idx on public.lectures(user_id, file_fingerprint);

create table if not exists public.study_mistakes (
  user_id uuid not null references auth.users(id) on delete cascade,
  question_hash text not null check (question_hash ~ '^[0-9a-f]{64}$'),
  lecture_fingerprint text not null check (lecture_fingerprint ~ '^[0-9a-f]{64}$'),
  lecture_name text not null check (char_length(lecture_name) between 1 and 255),
  source_slide integer not null check (source_slide between 1 and 10000),
  question text not null check (char_length(question) between 1 and 12000),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4 and octet_length(options::text) <= 48000),
  correct_answer integer not null check (correct_answer between 0 and 3),
  last_wrong_answer integer check (last_wrong_answer between 0 and 3 and last_wrong_answer <> correct_answer),
  explanation text not null check (char_length(explanation) <= 12000),
  wrong_count integer not null default 1 check (wrong_count > 0),
  corrected boolean not null default false,
  last_source text not null check (last_source in ('quiz','exam','practice')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, question_hash)
);
create index if not exists study_mistakes_user_updated_idx on public.study_mistakes(user_id, updated_at desc);
alter table public.study_mistakes enable row level security;
revoke all on public.study_mistakes from public, anon, authenticated;
grant select, insert, update, delete on public.study_mistakes to authenticated;
drop policy if exists "own mistakes" on public.study_mistakes;
create policy "own mistakes" on public.study_mistakes for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Idempotency receipts: retrying a lost response must not increment twice.
create table if not exists public.study_mistake_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null,
  primary key (user_id, event_id)
);
alter table public.study_mistake_events enable row level security;
revoke all on public.study_mistake_events from public, anon, authenticated;
grant select, insert on public.study_mistake_events to authenticated;
drop policy if exists "own mistake events" on public.study_mistake_events;
create policy "own mistake events" on public.study_mistake_events for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Security invoker, so all reads/writes remain subject to the caller's RLS.
-- A whole exam is saved in one transaction, never partially.
create or replace function public.record_study_attempts(p_user_id uuid, p_events jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  item jsonb;
  selected integer;
  correct integer;
  receipt uuid;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Account mismatch';
  end if;
  if jsonb_typeof(p_events) is distinct from 'array' or jsonb_array_length(p_events) not between 1 and 30 then
    raise exception 'Invalid attempt batch';
  end if;
  for item in select value from jsonb_array_elements(p_events) loop
    selected := (item->>'selected_answer')::integer;
    correct := (item->>'correct_answer')::integer;
    if correct is null or correct not between 0 and 3 or
       (selected is not null and selected not between 0 and 3) or
       coalesce(item->>'question_hash','') !~ '^[0-9a-f]{64}$' or
       coalesce(item->>'source','') not in ('quiz','exam','practice') then
      raise exception 'Invalid answer';
    end if;
    receipt := null;
    insert into public.study_mistake_events(user_id,event_id)
      values (p_user_id,(item->>'event_id')::uuid)
      on conflict do nothing returning event_id into receipt;
    if receipt is null then continue; end if;
    if selected = correct then
      -- Correct answers are not added to the bank; they resolve existing errors.
      update public.study_mistakes set corrected = true, updated_at = now()
      where user_id = p_user_id and question_hash = item->>'question_hash' and not corrected;
    else
      insert into public.study_mistakes
        (user_id,question_hash,lecture_fingerprint,lecture_name,source_slide,question,options,correct_answer,last_wrong_answer,explanation,last_source)
      values
        (p_user_id,item->>'question_hash',item->>'lecture_fingerprint',item->>'lecture_name',
         (item->>'source_slide')::integer,item->>'question',item->'options',correct,selected,
         coalesce(item->>'explanation',''),item->>'source')
      on conflict (user_id,question_hash) do update set
        wrong_count = public.study_mistakes.wrong_count + 1,
        corrected = false, lecture_name = excluded.lecture_name,
        question = excluded.question, options = excluded.options,
        correct_answer = excluded.correct_answer, last_wrong_answer = excluded.last_wrong_answer,
        explanation = excluded.explanation, last_source = excluded.last_source, updated_at = now();
    end if;
  end loop;
end;
$$;
revoke all on function public.record_study_attempts(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.record_study_attempts(uuid,jsonb) to authenticated;
commit;
