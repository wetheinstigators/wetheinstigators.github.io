-- We the Instigators: Initial Schema (PostgreSQL + PostGIS + RLS + Storage)
-- Fully idempotent so fresh databases and already-provisioned projects sync cleanly.

create extension if not exists postgis with schema extensions;

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  avatar_badge text not null default 'spark',
  wellbeing_counts jsonb not null default '{"1":0,"2":0,"3":0,"4":0,"5":0}'::jsonb,
  kudos_received integer not null default 0,
  created_at timestamptz not null default now()
);

-- 2. Challenges (Open Undated Beacons, Scheduled Raids, Active Raids, Completed Raid Legacies)
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid references auth.users (id) on delete set null,
  creator_name text not null default 'Neighbour',
  title text not null check (char_length(title) between 3 and 80),
  goal text not null check (char_length(goal) between 3 and 280),
  template_key text not null default 'custom',
  place_label text not null check (char_length(place_label) between 2 and 100),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  location extensions.geography(Point, 4326) not null,
  nhs_steps smallint[] not null default array[1]::smallint[],
  status text not null default 'open_undated'
    check (status in ('open_undated', 'scheduled', 'active_raid', 'completed_legacy')),
  starts_at timestamptz null,
  duration_mins integer not null default 90 check (duration_mins between 15 and 480),
  backup_plan text not null default '',
  handshake_code text not null default upper(substr(md5(random()::text), 1, 4)),
  accessibility_tags text[] not null default array[]::text[],
  legacy_summary text null check (legacy_summary is null or char_length(legacy_summary) <= 280),
  legacy_photo_url text null,
  completed_at timestamptz null,
  flagged_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_challenges_location on public.challenges using gist (location);
create index if not exists idx_challenges_status on public.challenges (status);
create index if not exists idx_challenges_creator_id on public.challenges (creator_id);

-- Keep PostGIS geography point synced with lat/lng
create or replace function public.sync_challenge_location()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.location := extensions.st_setsrid(extensions.st_makepoint(new.lng, new.lat), 4326)::extensions.geography;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_sync_challenge_location on public.challenges;
create trigger trg_sync_challenge_location
  before insert or update of lat, lng, status, starts_at, title, goal, backup_plan, legacy_summary
  on public.challenges
  for each row execute function public.sync_challenge_location();

-- 3. Kanban War-Room Cards (Strict FR-06 anti-bloat: 60-char titles, 3 lanes)
create table if not exists public.kanban_cards (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  kind text not null check (kind in ('role', 'gear', 'prep')),
  title text not null check (char_length(title) between 2 and 60),
  lane text not null default 'needed' check (lane in ('needed', 'claimed', 'ready')),
  is_required boolean not null default true,
  claimed_by uuid null references auth.users (id) on delete set null,
  claimed_by_name text null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_kanban_cards_challenge_id on public.kanban_cards (challenge_id);
create index if not exists idx_kanban_cards_claimed_by on public.kanban_cards (claimed_by);

-- 4. Squad Members (Roster, 24h Ready-Up, IRL Check-In & Mutual Verification)
create table if not exists public.squad_members (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null default 'Instigator',
  is_ready_up boolean not null default false,
  checked_in_at timestamptz null,
  verified_complete_at timestamptz null,
  joined_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);

create index if not exists idx_squad_members_user_id on public.squad_members (user_id);

-- 5. Date Proposals (for Undated / Open Beacons)
create table if not exists public.date_proposals (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  proposed_by uuid null references auth.users (id) on delete set null,
  proposed_by_name text not null default 'Instigator',
  proposed_start timestamptz not null,
  duration_mins integer not null default 90 check (duration_mins between 15 and 480),
  voter_ids uuid[] not null default array[]::uuid[],
  created_at timestamptz not null default now()
);

create index if not exists idx_date_proposals_challenge_id on public.date_proposals (challenge_id);
create index if not exists idx_date_proposals_proposed_by on public.date_proposals (proposed_by);

-- 6. Peer-to-Peer Kudos
create table if not exists public.kudos (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  from_user_id uuid not null references auth.users (id) on delete cascade,
  to_user_id uuid not null references auth.users (id) on delete cascade,
  kudos_type text not null check (
    kudos_type in ('patient_teacher', 'brave_first_timer', 'ace_organiser', 'kind_neighbour', 'graft_and_grit')
  ),
  note text null check (note is null or char_length(note) <= 140),
  created_at timestamptz not null default now(),
  constraint kudos_no_self check (from_user_id <> to_user_id)
);

create index if not exists idx_kudos_challenge_id on public.kudos (challenge_id);
create index if not exists idx_kudos_from_user_id on public.kudos (from_user_id);
create index if not exists idx_kudos_to_user_id on public.kudos (to_user_id);

-- 7. Hyper-local PostGIS query RPC
create or replace function public.nearby_challenges(
  p_lat double precision,
  p_lng double precision,
  p_radius_m integer default 10000
)
returns setof public.challenges
language sql
stable
set search_path = ''
as $$
  select c.*
  from public.challenges c
  where
    p_radius_m >= 50000
    or extensions.st_dwithin(
      c.location,
      extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
      p_radius_m
    )
  order by
    case c.status
      when 'active_raid' then 1
      when 'scheduled' then 2
      when 'open_undated' then 3
      else 4
    end,
    c.created_at desc
  limit 100;
$$;

-- 8. Row Level Security
alter table public.profiles enable row level security;
alter table public.challenges enable row level security;
alter table public.kanban_cards enable row level security;
alter table public.squad_members enable row level security;
alter table public.date_proposals enable row level security;
alter table public.kudos enable row level security;

drop policy if exists "Profiles readable by everyone" on public.profiles;
create policy "Profiles readable by everyone"
  on public.profiles for select
  using (true);

drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "Challenges readable by everyone" on public.challenges;
create policy "Challenges readable by everyone"
  on public.challenges for select
  using (true);

drop policy if exists "Authenticated users create challenges" on public.challenges;
create policy "Authenticated users create challenges"
  on public.challenges for insert
  to authenticated
  with check ((select auth.uid()) = creator_id or creator_id is null);

drop policy if exists "Creator or squad member updates challenge" on public.challenges;
create policy "Creator or squad member updates challenge"
  on public.challenges for update
  to authenticated
  using (
    (select auth.uid()) = creator_id
    or exists (
      select 1 from public.squad_members sm
      where sm.challenge_id = challenges.id
        and sm.user_id = (select auth.uid())
    )
  )
  with check (true);

drop policy if exists "Kanban cards readable by everyone" on public.kanban_cards;
create policy "Kanban cards readable by everyone"
  on public.kanban_cards for select
  using (true);

drop policy if exists "Authenticated users add kanban cards" on public.kanban_cards;
create policy "Authenticated users add kanban cards"
  on public.kanban_cards for insert
  to authenticated
  with check ((select auth.uid()) is not null);

drop policy if exists "Authenticated users claim or advance kanban cards" on public.kanban_cards;
create policy "Authenticated users claim or advance kanban cards"
  on public.kanban_cards for update
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "Creator removes kanban card" on public.kanban_cards;
create policy "Creator removes kanban card"
  on public.kanban_cards for delete
  to authenticated
  using (
    exists (
      select 1 from public.challenges c
      where c.id = kanban_cards.challenge_id
        and c.creator_id = (select auth.uid())
    )
  );

drop policy if exists "Squad rosters readable by everyone" on public.squad_members;
create policy "Squad rosters readable by everyone"
  on public.squad_members for select
  using (true);

drop policy if exists "Users join squad as themselves" on public.squad_members;
create policy "Users join squad as themselves"
  on public.squad_members for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users update own squad status" on public.squad_members;
create policy "Users update own squad status"
  on public.squad_members for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users leave squad" on public.squad_members;
create policy "Users leave squad"
  on public.squad_members for delete
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Date proposals readable by everyone" on public.date_proposals;
create policy "Date proposals readable by everyone"
  on public.date_proposals for select
  using (true);

drop policy if exists "Authenticated users propose dates" on public.date_proposals;
create policy "Authenticated users propose dates"
  on public.date_proposals for insert
  to authenticated
  with check ((select auth.uid()) = proposed_by);

drop policy if exists "Authenticated users vote on date proposals" on public.date_proposals;
create policy "Authenticated users vote on date proposals"
  on public.date_proposals for update
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "Kudos readable by everyone" on public.kudos;
create policy "Kudos readable by everyone"
  on public.kudos for select
  using (true);

drop policy if exists "Users award kudos from themselves" on public.kudos;
create policy "Users award kudos from themselves"
  on public.kudos for insert
  to authenticated
  with check ((select auth.uid()) = from_user_id and from_user_id <> to_user_id);

-- 9. Storage Bucket for optional compressed Raid Legacy photos (~40 KB target, 100 KB hard cap)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'raid-legacies',
  'raid-legacies',
  true,
  102400,
  array['image/jpeg', 'image/webp', 'image/png']
)
on conflict (id) do nothing;

drop policy if exists "Public read raid legacy photos" on storage.objects;
create policy "Public read raid legacy photos"
  on storage.objects for select
  using (bucket_id = 'raid-legacies');

drop policy if exists "Authenticated upload raid legacy photos" on storage.objects;
create policy "Authenticated upload raid legacy photos"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'raid-legacies');

-- 10. Realtime Publication
do $$
begin
  alter publication supabase_realtime add table public.challenges;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.kanban_cards;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.squad_members;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.date_proposals;
exception when duplicate_object then null;
end $$;
