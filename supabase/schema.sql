-- ============================================================================
-- SkillSwap Supabase PostgreSQL Schema & Row-Level Security (RLS)
-- Paste this entire script into the Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  display_name text not null,
  email text,
  email_verified boolean not null default false,
  photo_url text,
  bio text not null default '',
  languages text[] not null default array['English'],
  location_label text not null default 'Remote',
  location_visibility text not null default 'city' check (location_visibility in ('city', 'region', 'hidden')),
  distance_km integer,
  teaching_skills jsonb not null default '[]'::jsonb,
  learning_skills jsonb not null default '[]'::jsonb,
  availability text[] not null default array[]::text[],
  available_now boolean not null default false,
  session_formats text[] not null default array['online'],
  preferred_style text not null default 'Hands-on project walkthroughs',
  learning_goals text not null default '',
  rating_avg numeric(3,2) not null default 0.00,
  rating_count integer not null default 0,
  completed_swaps integer not null default 0,
  profile_complete integer not null default 0,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. SKILLS CATALOG
create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  category text not null,
  normalized_name text not null unique,
  aliases text[] not null default array[]::text[]
);

-- 3. TRADES (RECIPROCAL SKILL EXCHANGES)
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  requester_teach_skill text not null,
  requester_learn_skill text not null,
  recipient_teach_skill text not null,
  recipient_learn_skill text not null,
  goal text not null,
  session_count integer not null default 2 check (session_count between 1 and 12),
  session_minutes integer not null default 45 check (session_minutes in (30, 45, 60)),
  format text not null default 'online' check (format in ('online', 'in-person')),
  status text not null default 'pending' check (status in ('pending', 'countered', 'accepted', 'declined', 'completed', 'cancelled')),
  completed_sessions integer not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. CONVERSATIONS & MESSAGES
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid unique not null references public.trades(id) on delete cascade,
  participant_ids uuid[] not null,
  last_message text not null default '',
  last_message_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  text text not null,
  message_type text not null default 'text' check (message_type in ('text', 'session_proposal', 'status_update')),
  session_id uuid,
  read_by uuid[] not null default array[]::uuid[],
  created_at timestamptz not null default now()
);

-- 5. SESSIONS
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trades(id) on delete cascade,
  participant_ids uuid[] not null,
  proposed_by uuid not null references public.profiles(id) on delete cascade,
  start_at timestamptz not null,
  timezone text not null default 'UTC',
  duration_minutes integer not null default 45 check (duration_minutes in (30, 45, 60)),
  status text not null default 'proposed' check (status in ('proposed', 'confirmed', 'completed', 'cancelled')),
  meeting_mode text not null default 'online' check (meeting_mode in ('online', 'in-person')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- 6. REVIEWS (ONLY FOR COMPLETED TRADES, ONE REVIEW PER REVIEWER PER TRADE)
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trades(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewee_id uuid not null references public.profiles(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  clarity integer not null check (clarity between 1 and 5),
  reliability integer not null check (reliability between 1 and 5),
  comment text not null,
  goals_achieved boolean not null default true,
  created_at timestamptz not null default now(),
  unique (trade_id, reviewer_id)
);

-- 7. LEARNING ROADMAPS
create table if not exists public.roadmaps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  trade_id uuid references public.trades(id) on delete set null,
  skill_name text not null,
  current_level text not null default 'Beginner',
  target_goal text not null,
  hours_per_week integer not null default 3,
  title text not null,
  duration_weeks integer not null default 4,
  milestones jsonb not null default '[]'::jsonb,
  first_session_plan jsonb not null default '[]'::jsonb,
  disclaimer text not null default 'Adapt this plan with your learning partner.',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. COMMUNITY CHALLENGES & ENTRIES
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  skill_tags text[] not null default array[]::text[],
  start_at timestamptz not null default now(),
  end_at timestamptz not null default (now() + interval '7 days'),
  badge_name text not null,
  active boolean not null default true
);

create table if not exists public.challenge_entries (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  submission_text text not null,
  proof_url text,
  status text not null default 'submitted' check (status in ('submitted', 'verified')),
  created_at timestamptz not null default now(),
  unique (challenge_id, user_id)
);

-- 9. BOOKMARKS, REPORTS & BLOCKED USERS
create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  target_user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, target_user_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  details text not null default '',
  status text not null default 'open' check (status in ('open', 'reviewed', 'resolved')),
  created_at timestamptz not null default now()
);

create table if not exists public.blocked_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  blocked_user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, blocked_user_id)
);

-- Helper function: map auth.uid() -> profile id
create or replace function public.current_profile_id()
returns uuid
language sql
stable
security definer
as $$
  select id from public.profiles where auth_user_id = auth.uid() limit 1;
$$;

-- Enable RLS
alter table public.profiles enable row level security;
alter table public.skills enable row level security;
alter table public.trades enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.sessions enable row level security;
alter table public.reviews enable row level security;
alter table public.roadmaps enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_entries enable row level security;
alter table public.bookmarks enable row level security;
alter table public.reports enable row level security;
alter table public.blocked_users enable row level security;

-- RLS Policies
-- Profiles: readable by everyone (public discovery, no sensitive coords/passwords), writable only by owner
drop policy if exists "profiles_select_all" on public.profiles;
create policy "profiles_select_all" on public.profiles for select using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles for insert
  with check (auth.uid() = auth_user_id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update
  using (auth.uid() = auth_user_id)
  with check (auth.uid() = auth_user_id);

-- Skills & Challenges: public read
drop policy if exists "skills_select_all" on public.skills;
create policy "skills_select_all" on public.skills for select using (true);

drop policy if exists "challenges_select_all" on public.challenges;
create policy "challenges_select_all" on public.challenges for select using (true);

drop policy if exists "challenges_insert_auth" on public.challenges;
create policy "challenges_insert_auth" on public.challenges for insert
  with check (auth.role() = 'authenticated');

-- Trades: only participants can read or update; requester can create
drop policy if exists "trades_select_participant" on public.trades;
create policy "trades_select_participant" on public.trades for select
  using (public.current_profile_id() in (requester_id, recipient_id));

drop policy if exists "trades_insert_requester" on public.trades;
create policy "trades_insert_requester" on public.trades for insert
  with check (public.current_profile_id() = requester_id);

drop policy if exists "trades_update_participant" on public.trades;
create policy "trades_update_participant" on public.trades for update
  using (public.current_profile_id() in (requester_id, recipient_id));

-- Conversations & Messages: only participants
drop policy if exists "conversations_participant" on public.conversations;
create policy "conversations_participant" on public.conversations for all
  using (public.current_profile_id() = any(participant_ids))
  with check (public.current_profile_id() = any(participant_ids));

drop policy if exists "messages_participant" on public.messages;
create policy "messages_participant" on public.messages for all
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id and public.current_profile_id() = any(c.participant_ids)
    )
  )
  with check (
    public.current_profile_id() = sender_id and
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id and public.current_profile_id() = any(c.participant_ids)
    )
  );

-- Sessions: only trade participants
drop policy if exists "sessions_participant" on public.sessions;
create policy "sessions_participant" on public.sessions for all
  using (public.current_profile_id() = any(participant_ids))
  with check (public.current_profile_id() = any(participant_ids));

-- Reviews: public read; insert ONLY by trade participant after trade is completed
drop policy if exists "reviews_select_all" on public.reviews;
create policy "reviews_select_all" on public.reviews for select using (true);

drop policy if exists "reviews_insert_completed_participant" on public.reviews;
create policy "reviews_insert_completed_participant" on public.reviews for insert
  with check (
    public.current_profile_id() = reviewer_id and
    exists (
      select 1 from public.trades t
      where t.id = trade_id
        and t.status = 'completed'
        and public.current_profile_id() in (t.requester_id, t.recipient_id)
        and reviewee_id in (t.requester_id, t.recipient_id)
        and reviewee_id <> reviewer_id
    )
  );

-- Roadmaps, Bookmarks, Challenge Entries, Reports, Blocked Users: owner scoped
drop policy if exists "roadmaps_owner" on public.roadmaps;
create policy "roadmaps_owner" on public.roadmaps for all
  using (public.current_profile_id() = user_id)
  with check (public.current_profile_id() = user_id);

drop policy if exists "bookmarks_owner" on public.bookmarks;
create policy "bookmarks_owner" on public.bookmarks for all
  using (public.current_profile_id() = user_id)
  with check (public.current_profile_id() = user_id);

drop policy if exists "challenge_entries_select_all" on public.challenge_entries;
create policy "challenge_entries_select_all" on public.challenge_entries for select using (true);

drop policy if exists "challenge_entries_insert_own" on public.challenge_entries;
create policy "challenge_entries_insert_own" on public.challenge_entries for insert
  with check (public.current_profile_id() = user_id);

drop policy if exists "reports_insert_own" on public.reports;
create policy "reports_insert_own" on public.reports for insert
  with check (public.current_profile_id() = reporter_id);

drop policy if exists "reports_select_own" on public.reports;
create policy "reports_select_own" on public.reports for select
  using (public.current_profile_id() = reporter_id);

drop policy if exists "blocked_users_owner" on public.blocked_users;
create policy "blocked_users_owner" on public.blocked_users for all
  using (public.current_profile_id() = user_id)
  with check (public.current_profile_id() = user_id);

-- Clean zero-start schema: tables start empty with no pre-seeded rows.

