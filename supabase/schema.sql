-- EFootball Premier League database schema
create extension if not exists pgcrypto;

create table if not exists public.seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'active' check (status in ('active','completed','archived')),
  created_at timestamptz not null default now()
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  team_name text not null default 'Unassigned',
  created_at timestamptz not null default now()
);

create table if not exists public.fixtures (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  matchweek integer not null check (matchweek > 0),
  home_player_id uuid not null references public.players(id) on delete restrict,
  away_player_id uuid not null references public.players(id) on delete restrict,
  status text not null default 'scheduled' check (status in ('scheduled','completed')),
  home_score integer check (home_score is null or home_score >= 0),
  away_score integer check (away_score is null or away_score >= 0),
  played_at timestamptz,
  created_at timestamptz not null default now(),
  constraint different_players check (home_player_id <> away_player_id),
  constraint completed_has_score check (
    (status = 'scheduled' and home_score is null and away_score is null)
    or (status = 'completed' and home_score is not null and away_score is not null)
  )
);

create index if not exists fixtures_season_week_idx on public.fixtures(season_id, matchweek);
create index if not exists fixtures_home_idx on public.fixtures(home_player_id);
create index if not exists fixtures_away_idx on public.fixtures(away_player_id);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;

alter table public.seasons enable row level security;
alter table public.players enable row level security;
alter table public.fixtures enable row level security;

-- Public visitors can view league data.
create policy "Public can read seasons" on public.seasons for select using (true);
create policy "Public can read players" on public.players for select using (true);
create policy "Public can read fixtures" on public.fixtures for select using (true);

-- Only user IDs explicitly added to admin_users can write league data.
-- Create your Auth user first, then insert its UUID into admin_users (see README).
create policy "Only designated admin manages seasons" on public.seasons
for all to authenticated using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
create policy "Only designated admin manages players" on public.players
for all to authenticated using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
create policy "Only designated admin manages fixtures" on public.fixtures
for all to authenticated using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

-- After creating your admin account in Supabase Auth, authorize its UUID:
-- insert into public.admin_users (user_id) values ('YOUR-AUTH-USER-UUID');
-- Create the first season:
-- insert into public.seasons (name, status) values ('Season 01', 'active');
