-- Shared data for the phone and laptop apps. Run once in Supabase: SQL Editor > New query > Run.
--
-- Every saved thing (one expense, one day's water, one setting) is one row.
-- "Row level security" is what keeps it private: the database itself only lets a
-- signed-in person see and change rows that carry their own user id.

create table public.assistant_records (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  collection text        not null,               -- e.g. 'expenses', 'water', 'kv' (settings)
  key        text        not null,               -- e.g. an expense id, or a date
  value      jsonb,
  deleted    boolean     not null default false, -- deleted things stay as a marker so the other device deletes them too
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, collection, key)
);

create index assistant_records_changes on public.assistant_records (user_id, updated_at);

alter table public.assistant_records enable row level security;

create policy "read own rows" on public.assistant_records
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own rows" on public.assistant_records
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own rows" on public.assistant_records
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- People who are not signed in get nothing at all.
revoke all on public.assistant_records from anon, authenticated;
grant select, insert, update on public.assistant_records to authenticated;

-- The server stamps the time of every change, so a wrong clock on a device doesn't matter.
create function public.assistant_stamp() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;

create trigger assistant_stamp before insert or update on public.assistant_records
  for each row execute function public.assistant_stamp();
