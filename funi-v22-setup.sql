-- Study with Funi v22: school years (start a new year, keep the old one as history)
-- Run this once in Supabase: SQL editor → New query → paste → Run (after funi-v21-setup.sql). Safe to run again.
-- • Each module belongs to a year (and a semester); old years are kept, read-only, as history
-- • Modules you're still doing come along to the new year with a fresh marks book
-- • Final marks per module per year, so Funi can show your year average

alter table public.modules add column if not exists year int;
alter table public.modules add column if not exists semester text;
alter table public.modules add column if not exists archived boolean not null default false;
alter table public.modules add column if not exists final_mark numeric;
alter table public.modules drop constraint if exists modules_semester_check;
alter table public.modules add constraint modules_semester_check check (semester is null or semester in ('S1', 'S2', 'Year'));
update public.modules set year = extract(year from (created_at at time zone 'Africa/Johannesburg'))::int where year is null;

-- marks book rows belong to a year too (a module you repeat gets a fresh marks book)
alter table public.grade_items add column if not exists year int;
update public.grade_items set year = extract(year from (created_at at time zone 'Africa/Johannesburg'))::int where year is null;
create index if not exists grade_items_user_code_year on public.grade_items (user_id, module_code, year);

-- the year you're in now (empty = this calendar year)
alter table public.study_profiles add column if not exists study_year int;
alter table public.study_profiles add column if not exists study_year_at timestamptz;

-- history: every module of every year you finished, with its final mark
create table if not exists public.module_years (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  year int not null,
  code text not null check (char_length(code) between 1 and 20),
  name text check (name is null or char_length(name) <= 60),
  semester text check (semester is null or semester in ('S1', 'S2', 'Year')),
  final_mark numeric check (final_mark is null or (final_mark >= 0 and final_mark <= 100)),
  so_far boolean not null default false,   -- the mark was worked out before every mark was in
  carried boolean not null default false,  -- still doing it the next year
  created_at timestamptz not null default now(),
  unique (user_id, year, code)
);
alter table public.module_years enable row level security;
drop policy if exists "module years own" on public.module_years;
create policy "module years own" on public.module_years for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

notify pgrst, 'reload schema';
