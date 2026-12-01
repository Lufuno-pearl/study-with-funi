-- Study with Funi v21: Break mode
-- Run this once in Supabase: SQL editor → New query → paste → Run (after funi-v20-setup.sql). Safe to run again.
-- • You can say you're on school break: your streak freezes and study pings go quiet
-- • Your partners and houses see "On break" (and what you're up to) instead of "not studying"
-- • Break goals: small things you want to do over the holiday (only you can see them)

alter table public.study_profiles add column if not exists break_from date;
alter table public.study_profiles add column if not exists break_until date;    -- the day school starts again
alter table public.study_profiles add column if not exists break_note text;     -- "What I'm up to"
alter table public.study_profiles add column if not exists break_quiet boolean not null default true;  -- no study pings
alter table public.study_profiles add column if not exists break_public boolean not null default true; -- partners and houses see "On break"
alter table public.study_profiles add column if not exists break_streak int;   -- your streak when the break started (kept safe)
alter table public.study_profiles drop constraint if exists study_profiles_break_note_check;
alter table public.study_profiles add constraint study_profiles_break_note_check check (break_note is null or char_length(break_note) <= 80);
alter table public.study_profiles drop constraint if exists study_profiles_break_dates_check;
alter table public.study_profiles add constraint study_profiles_break_dates_check check (break_from is null or break_until is null or break_until >= break_from);

-- break goals (private)
create table if not exists public.break_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists break_goals_user on public.break_goals (user_id, created_at);
alter table public.break_goals enable row level security;
drop policy if exists "break goals own" on public.break_goals;
create policy "break goals own" on public.break_goals for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- the year in review: your own numbers for one year, worked out on the server so it's quick
create or replace function public.funi_year_recap(y int) returns json
language sql stable security invoker set search_path = public, pg_temp as $$
  with s as (
    select (started_at at time zone 'Africa/Johannesburg')::date as day, coalesce(focus_seconds, 0) as sec, nullif(trim(upper(module_code)), '') as module
    from public.study_sessions
    where user_id = auth.uid() and started_at >= make_timestamptz(y, 1, 1, 0, 0, 0, 'Africa/Johannesburg') and started_at < make_timestamptz(y + 1, 1, 1, 0, 0, 0, 'Africa/Johannesburg')
  ), days as (select day, sum(sec) as sec from s group by day),
  good as (select day, day - (row_number() over (order by day))::int as grp from days where sec >= 900),
  runs as (select count(*) as n, min(day) as a, max(day) as b from good group by grp)
  select json_build_object(
    'seconds', coalesce((select sum(sec) from s), 0),
    'sessions', (select count(*) from s where sec >= 60),
    'days', (select count(*) from days where sec >= 900),
    'top_module', (select module from s where module is not null group by module order by sum(sec) desc limit 1),
    'top_module_seconds', coalesce((select sum(sec) from s where module is not null group by module order by sum(sec) desc limit 1), 0),
    'best_day', (select day from days order by sec desc limit 1),
    'best_day_seconds', coalesce((select max(sec) from days), 0),
    'streak', coalesce((select n from runs order by n desc, b desc limit 1), 0),
    'streak_from', (select a from runs order by n desc, b desc limit 1),
    'streak_to', (select b from runs order by n desc, b desc limit 1),
    'written', (select count(*) from public.assessments where user_id = auth.uid() and due_date >= make_date(y, 1, 1) and due_date < least(make_date(y + 1, 1, 1), public.funi_jhb_today() + 1))
  );
$$;
revoke all on function public.funi_year_recap(int) from public, anon;
grant execute on function public.funi_year_recap(int) to authenticated;

notify pgrst, 'reload schema';
