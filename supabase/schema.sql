-- ============================================================================
-- SkillSwap Supabase PostgreSQL Schema, Username/Password Auth, Notifications & RLS
-- Paste this entire script into Supabase Dashboard -> SQL Editor -> Run
-- Clean zero-start setup: zero email rate limits, zero pre-seeded rows.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  username text unique,
  display_name text not null,
  email text,
  email_verified boolean not null default false,
  photo_url text,
  bio text not null default '',
  languages text[] not null default array[]::text[],
  location_label text not null default '',
  location_visibility text not null default 'city' check (location_visibility in ('city', 'region', 'hidden')),
  distance_km integer,
  teaching_skills jsonb not null default '[]'::jsonb,
  learning_skills jsonb not null default '[]'::jsonb,
  availability text[] not null default array[]::text[],
  available_now boolean not null default false,
  session_formats text[] not null default array['online'],
  preferred_style text not null default '',
  learning_goals text not null default '',
  rating_avg numeric(3,2) not null default 0.00,
  rating_count integer not null default 0,
  completed_swaps integer not null default 0,
  profile_complete integer not null default 25,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists username text unique;
alter table public.profiles add column if not exists last_seen_at timestamptz;

-- 2. USERNAME + PASSWORD ACCOUNTS & SESSIONS (NO EMAIL REQUIRED / NO RATE LIMIT)
create table if not exists public.app_accounts (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  password_hash text not null,
  security_question text,
  security_answer_hash text,
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.app_accounts add column if not exists security_question text;
alter table public.app_accounts add column if not exists security_answer_hash text;

create table if not exists public.app_sessions (
  token_hash text primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '30 days'),
  created_at timestamptz not null default now()
);

-- 3. SKILLS CATALOG
create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  category text not null,
  normalized_name text not null unique,
  aliases text[] not null default array[]::text[]
);

-- 4. TRADES (RECIPROCAL SKILL EXCHANGES)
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

-- 5. CONVERSATIONS & MESSAGES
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

-- 6. SESSIONS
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

-- 7. REVIEWS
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

-- 8. LEARNING ROADMAPS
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

-- 9. COMMUNITY CHALLENGES & ENTRIES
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

-- 10. BOOKMARKS, REPORTS & BLOCKED USERS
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

-- 11. ACTIVITY & REAL-TIME NOTIFICATIONS
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  type text not null,
  title text not null,
  body text not null,
  entity_id text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_created
  on public.notifications (user_id, created_at desc);

-- Enable RLS on every table
alter table public.profiles enable row level security;
alter table public.app_accounts enable row level security;
alter table public.app_sessions enable row level security;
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
alter table public.notifications enable row level security;

-- Lock down private auth & notification tables completely from direct REST access
-- (Accessed exclusively through SECURITY DEFINER RPC functions using verified session tokens)
drop policy if exists "app_accounts_deny_all" on public.app_accounts;
create policy "app_accounts_deny_all" on public.app_accounts for all using (false) with check (false);

drop policy if exists "app_sessions_deny_all" on public.app_sessions;
create policy "app_sessions_deny_all" on public.app_sessions for all using (false) with check (false);

drop policy if exists "notifications_deny_all" on public.notifications;
create policy "notifications_deny_all" on public.notifications for all using (false) with check (false);

drop policy if exists "profiles_select_all" on public.profiles;
create policy "profiles_select_all" on public.profiles for select using (true);

drop policy if exists "skills_select_all" on public.skills;
create policy "skills_select_all" on public.skills for select using (true);

drop policy if exists "challenges_select_all" on public.challenges;
create policy "challenges_select_all" on public.challenges for select using (true);

drop policy if exists "reviews_select_all" on public.reviews;
create policy "reviews_select_all" on public.reviews for select using (true);

-- Helper: Verify session token -> profile_id
create or replace function public.verify_app_session(p_session_token text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_profile_id uuid;
begin
  if p_session_token is null or length(trim(p_session_token)) < 16 then
    return null;
  end if;
  v_hash := encode(digest(p_session_token, 'sha256'), 'hex');
  select profile_id into v_profile_id
  from public.app_sessions
  where token_hash = v_hash and expires_at > now()
  limit 1;
  return v_profile_id;
end;
$$;

-- Readiness probe for Username + Password Auth
create or replace function public.skillswap_auth_ready()
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select true;
$$;

-- Live Username Availability Check
create or replace function public.skillswap_check_username_available(p_username text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_username text := lower(trim(coalesce(p_username, '')));
begin
  if v_username !~ '^[a-z0-9_.-]{3,24}$' then
    return false;
  end if;
  return not exists (
    select 1 from public.app_accounts where username = v_username
  ) and not exists (
    select 1 from public.profiles where lower(username) = v_username
  );
end;
$$;

-- Register with Username + Password + Security Question (zero email rate limit)
drop function if exists public.skillswap_register_user(text, text, text);
create or replace function public.skillswap_register_user(
  p_username text,
  p_password text,
  p_display_name text default null,
  p_security_question text default null,
  p_security_answer text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_username text := lower(trim(coalesce(p_username, '')));
  v_display text := trim(coalesce(p_display_name, ''));
  v_question text := nullif(trim(coalesce(p_security_question, '')), '');
  v_answer text := lower(regexp_replace(trim(coalesce(p_security_answer, '')), '\s+', ' ', 'g'));
  v_answer_hash text := null;
  v_profile public.profiles;
  v_token text;
  v_token_hash text;
begin
  if v_username !~ '^[a-z0-9_.-]{3,24}$' then
    raise exception 'Username must be 3-24 characters using letters, numbers, underscores, dots, or hyphens.';
  end if;
  if length(coalesce(p_password, '')) < 6 then
    raise exception 'Password must be at least 6 characters long.';
  end if;
  if exists (select 1 from public.app_accounts where username = v_username) then
    raise exception 'Username "%" is already taken.', v_username;
  end if;
  if v_display = '' then
    v_display := v_username;
  end if;
  if v_question is not null and length(v_answer) >= 2 then
    v_answer_hash := crypt(v_answer, gen_salt('bf', 10));
  end if;

  insert into public.profiles (username, display_name, profile_complete)
  values (v_username, v_display, 25)
  returning * into v_profile;

  insert into public.app_accounts (username, password_hash, security_question, security_answer_hash, profile_id)
  values (v_username, crypt(p_password, gen_salt('bf', 10)), v_question, v_answer_hash, v_profile.id);

  v_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_token, 'sha256'), 'hex');
  insert into public.app_sessions (token_hash, profile_id)
  values (v_token_hash, v_profile.id);

  return jsonb_build_object(
    'session_token', v_token,
    'profile', to_jsonb(v_profile)
  );
end;
$$;

-- Fetch Security Question for Forgot Password Flow
create or replace function public.skillswap_get_security_question(p_username text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_username text := lower(trim(coalesce(p_username, '')));
  v_acc public.app_accounts;
begin
  select * into v_acc
  from public.app_accounts
  where username = v_username
  limit 1;

  if not found then
    return jsonb_build_object(
      'found', false,
      'hasSecurityQuestion', false,
      'securityQuestion', null
    );
  end if;

  return jsonb_build_object(
    'found', true,
    'hasSecurityQuestion', (v_acc.security_question is not null and v_acc.security_answer_hash is not null),
    'securityQuestion', v_acc.security_question
  );
end;
$$;

-- Reset Password by Verifying Security Answer
create or replace function public.skillswap_reset_password_with_security(
  p_username text,
  p_security_answer text,
  p_new_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_username text := lower(trim(coalesce(p_username, '')));
  v_answer text := lower(regexp_replace(trim(coalesce(p_security_answer, '')), '\s+', ' ', 'g'));
  v_acc public.app_accounts;
begin
  if length(coalesce(p_new_password, '')) < 6 or length(coalesce(p_new_password, '')) > 128 then
    raise exception 'New password must be between 6 and 128 characters.';
  end if;

  select * into v_acc
  from public.app_accounts
  where username = v_username
  limit 1;

  if not found then
    raise exception 'Account not found.';
  end if;

  if v_acc.security_question is null or v_acc.security_answer_hash is null then
    raise exception 'This account does not have a security question configured.';
  end if;

  if v_answer = '' or v_acc.security_answer_hash <> crypt(v_answer, v_acc.security_answer_hash) then
    raise exception 'Incorrect security answer. Please try again.';
  end if;

  update public.app_accounts
  set password_hash = crypt(p_new_password, gen_salt('bf', 10))
  where id = v_acc.id;

  delete from public.app_sessions where profile_id = v_acc.profile_id;

  return jsonb_build_object('ok', true);
end;
$$;

-- Login with Username + Password
create or replace function public.skillswap_login_user(
  p_username text,
  p_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_username text := lower(trim(coalesce(p_username, '')));
  v_acc public.app_accounts;
  v_profile public.profiles;
  v_token text;
  v_token_hash text;
begin
  select * into v_acc
  from public.app_accounts
  where username = v_username
  limit 1;

  if not found or v_acc.password_hash <> crypt(coalesce(p_password, ''), v_acc.password_hash) then
    raise exception 'Invalid username or password.';
  end if;

  select * into v_profile from public.profiles where id = v_acc.profile_id limit 1;
  v_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_token, 'sha256'), 'hex');
  insert into public.app_sessions (token_hash, profile_id)
  values (v_token_hash, v_profile.id);

  return jsonb_build_object(
    'session_token', v_token,
    'profile', to_jsonb(v_profile)
  );
end;
$$;

-- Logout session
create or replace function public.skillswap_logout_user(p_session_token text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  delete from public.app_sessions
  where token_hash = encode(digest(coalesce(p_session_token, ''), 'sha256'), 'hex');
  return true;
end;
$$;

-- Fetch full authenticated user workspace
create or replace function public.skillswap_fetch_workspace(p_session_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
begin
  if v_uid is null then
    raise exception 'Unauthorized session.';
  end if;

  return jsonb_build_object(
    'activeUser', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'profiles', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc) from public.profiles p), '[]'::jsonb),
    'trades', coalesce((select jsonb_agg(to_jsonb(t) order by t.updated_at desc) from public.trades t where v_uid in (t.requester_id, t.recipient_id)), '[]'::jsonb),
    'conversations', coalesce((select jsonb_agg(to_jsonb(c) order by c.last_message_at desc) from public.conversations c where v_uid = any(c.participant_ids)), '[]'::jsonb),
    'messages', coalesce((
      select jsonb_agg(to_jsonb(m) order by m.created_at asc)
      from public.messages m
      join public.conversations c on c.id = m.conversation_id
      where v_uid = any(c.participant_ids)
    ), '[]'::jsonb),
    'sessions', coalesce((select jsonb_agg(to_jsonb(s) order by s.start_at asc) from public.sessions s where v_uid = any(s.participant_ids)), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from public.reviews r), '[]'::jsonb),
    'roadmaps', coalesce((select jsonb_agg(to_jsonb(rm) order by rm.created_at desc) from public.roadmaps rm where rm.user_id = v_uid), '[]'::jsonb),
    'challenges', coalesce((select jsonb_agg(to_jsonb(ch) order by ch.start_at desc) from public.challenges ch), '[]'::jsonb),
    'challengeEntries', coalesce((select jsonb_agg(to_jsonb(ce) order by ce.created_at desc) from public.challenge_entries ce), '[]'::jsonb),
    'bookmarks', coalesce((select jsonb_agg(b.target_user_id) from public.bookmarks b where b.user_id = v_uid), '[]'::jsonb),
    'blockedIds', coalesce((select jsonb_agg(bu.blocked_user_id) from public.blocked_users bu where bu.user_id = v_uid), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(to_jsonb(rp) order by rp.created_at desc) from public.reports rp where rp.reporter_id = v_uid), '[]'::jsonb),
    'notifications', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc) from (select * from public.notifications where user_id = v_uid order by created_at desc limit 60) n), '[]'::jsonb)
  );
end;
$$;

-- Save own profile (supports clearing/updating photo_url cleanly)
create or replace function public.skillswap_save_profile(p_session_token text, p_profile jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
  v_row public.profiles;
begin
  if v_uid is null then
    raise exception 'Unauthorized session.';
  end if;

  update public.profiles
  set
    display_name = coalesce(nullif(trim(p_profile->>'displayName'), ''), display_name),
    bio = coalesce(p_profile->>'bio', bio),
    photo_url = case
      when p_profile ? 'photoURL' then coalesce(p_profile->>'photoURL', '')
      else photo_url
    end,
    languages = case
      when jsonb_typeof(p_profile->'languages') = 'array' then
        coalesce((select array_agg(x) from jsonb_array_elements_text(p_profile->'languages') as x), array[]::text[])
      else languages
    end,
    location_label = coalesce(p_profile->>'locationLabel', location_label),
    location_visibility = coalesce(p_profile->>'locationVisibility', location_visibility),
    teaching_skills = coalesce(p_profile->'teachingSkills', teaching_skills),
    learning_skills = coalesce(p_profile->'learningSkills', learning_skills),
    availability = case
      when jsonb_typeof(p_profile->'availability') = 'array' then
        coalesce((select array_agg(x) from jsonb_array_elements_text(p_profile->'availability') as x), array[]::text[])
      else availability
    end,
    available_now = coalesce((p_profile->>'availableNow')::boolean, available_now),
    session_formats = case
      when jsonb_typeof(p_profile->'sessionFormats') = 'array' and jsonb_array_length(p_profile->'sessionFormats') > 0 then
        coalesce((select array_agg(x) from jsonb_array_elements_text(p_profile->'sessionFormats') as x), session_formats)
      else session_formats
    end,
    preferred_style = coalesce(p_profile->>'preferredStyle', preferred_style),
    learning_goals = coalesce(p_profile->>'learningGoals', learning_goals),
    profile_complete = coalesce((p_profile->>'profileComplete')::integer, profile_complete),
    updated_at = now()
  where id = v_uid
  returning * into v_row;

  return to_jsonb(v_row);
end;
$$;

-- Save trade + increment completed_swaps atomically on completion
create or replace function public.skillswap_save_trade(p_session_token text, p_trade jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
  v_trade_id uuid := (p_trade->>'id')::uuid;
  v_req uuid := (p_trade->>'requesterId')::uuid;
  v_rec uuid := (p_trade->>'recipientId')::uuid;
  v_new_status text := coalesce(p_trade->>'status', 'pending');
  v_prev_status text;
begin
  if v_uid is null or v_uid not in (v_req, v_rec) then
    raise exception 'Unauthorized trade write.';
  end if;

  select status into v_prev_status from public.trades where id = v_trade_id;

  insert into public.trades (
    id, requester_id, recipient_id, requester_teach_skill, requester_learn_skill,
    recipient_teach_skill, recipient_learn_skill, goal, session_count,
    session_minutes, format, status, completed_sessions, notes, updated_at
  ) values (
    v_trade_id, v_req, v_rec,
    p_trade->>'requesterTeachSkill', p_trade->>'requesterLearnSkill',
    p_trade->>'recipientTeachSkill', p_trade->>'recipientLearnSkill',
    coalesce(p_trade->>'goal', ''),
    coalesce((p_trade->>'sessionCount')::integer, 2),
    coalesce((p_trade->>'sessionMinutes')::integer, 45),
    coalesce(p_trade->>'format', 'online'),
    v_new_status,
    coalesce((p_trade->>'completedSessions')::integer, 0),
    coalesce(p_trade->>'notes', ''),
    now()
  )
  on conflict (id) do update set
    status = excluded.status,
    session_count = excluded.session_count,
    session_minutes = excluded.session_minutes,
    goal = excluded.goal,
    completed_sessions = excluded.completed_sessions,
    notes = excluded.notes,
    updated_at = now()
  where v_uid in (public.trades.requester_id, public.trades.recipient_id);

  if v_new_status = 'completed' and coalesce(v_prev_status, '') <> 'completed' then
    update public.profiles
    set completed_swaps = completed_swaps + 1, updated_at = now()
    where id in (v_req, v_rec);
  end if;
end;
$$;

-- Save conversation
create or replace function public.skillswap_save_conversation(p_session_token text, p_conv jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
  v_participants uuid[] := (select array_agg(x::uuid) from jsonb_array_elements_text(p_conv->'participantIds') as x);
begin
  if v_uid is null or not (v_uid = any(v_participants)) then
    raise exception 'Unauthorized conversation write.';
  end if;

  insert into public.conversations (id, trade_id, participant_ids, last_message, last_message_at)
  values (
    (p_conv->>'id')::uuid,
    (p_conv->>'tradeId')::uuid,
    v_participants,
    coalesce(p_conv->>'lastMessage', ''),
    coalesce((p_conv->>'lastMessageAt')::timestamptz, now())
  )
  on conflict (id) do update set
    last_message = excluded.last_message,
    last_message_at = excluded.last_message_at;
end;
$$;

-- Insert message
create or replace function public.skillswap_insert_message(p_session_token text, p_msg jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
begin
  if v_uid is null or v_uid <> (p_msg->>'senderId')::uuid then
    raise exception 'Unauthorized message write.';
  end if;

  insert into public.messages (id, conversation_id, sender_id, text, message_type, session_id, read_by, created_at)
  values (
    (p_msg->>'id')::uuid,
    (p_msg->>'conversationId')::uuid,
    v_uid,
    coalesce(p_msg->>'text', ''),
    coalesce(p_msg->>'messageType', 'text'),
    nullif(p_msg->>'sessionId', '')::uuid,
    array[v_uid],
    coalesce((p_msg->>'createdAt')::timestamptz, now())
  )
  on conflict (id) do nothing;
end;
$$;

-- Mark all incoming messages in a conversation as read by current user
create or replace function public.skillswap_mark_conversation_read(
  p_session_token text,
  p_conversation_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
begin
  if v_uid is null then
    raise exception 'Unauthorized session.';
  end if;

  if not exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id and v_uid = any(c.participant_ids)
  ) then
    raise exception 'Unauthorized conversation read update.';
  end if;

  update public.messages
  set read_by = array_append(read_by, v_uid)
  where conversation_id = p_conversation_id
    and sender_id <> v_uid
    and not (v_uid = any(read_by));

  update public.notifications
  set is_read = true
  where user_id = v_uid
    and type = 'message'
    and entity_id = p_conversation_id::text
    and is_read = false;
end;
$$;

-- Save session + increment trade completed_sessions atomically on completion
create or replace function public.skillswap_save_session(p_session_token text, p_session jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
  v_session_id uuid := (p_session->>'id')::uuid;
  v_trade_id uuid := (p_session->>'tradeId')::uuid;
  v_new_status text := coalesce(p_session->>'status', 'proposed');
  v_prev_status text;
  v_participants uuid[] := (select array_agg(x::uuid) from jsonb_array_elements_text(p_session->'participantIds') as x);
begin
  if v_uid is null or not (v_uid = any(v_participants)) then
    raise exception 'Unauthorized session write.';
  end if;

  select status into v_prev_status from public.sessions where id = v_session_id;

  insert into public.sessions (id, trade_id, participant_ids, proposed_by, start_at, timezone, duration_minutes, status, meeting_mode, notes)
  values (
    v_session_id,
    v_trade_id,
    v_participants,
    (p_session->>'proposedBy')::uuid,
    (p_session->>'startAt')::timestamptz,
    coalesce(p_session->>'timezone', 'UTC'),
    coalesce((p_session->>'durationMinutes')::integer, 45),
    v_new_status,
    coalesce(p_session->>'meetingMode', 'online'),
    coalesce(p_session->>'notes', '')
  )
  on conflict (id) do update set
    status = excluded.status,
    start_at = excluded.start_at,
    proposed_by = excluded.proposed_by;

  if v_new_status = 'completed' and coalesce(v_prev_status, '') <> 'completed' then
    update public.trades
    set
      completed_sessions = least(session_count, completed_sessions + 1),
      updated_at = now()
    where id = v_trade_id;
  end if;
end;
$$;

-- Insert review + recalculate reviewee rating_avg & rating_count
create or replace function public.skillswap_insert_review(p_session_token text, p_review jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
  v_reviewee uuid := (p_review->>'revieweeId')::uuid;
  v_avg numeric(3,2);
  v_cnt integer;
begin
  if v_uid is null or v_uid <> (p_review->>'reviewerId')::uuid then
    raise exception 'Unauthorized review write.';
  end if;

  insert into public.reviews (id, trade_id, reviewer_id, reviewee_id, rating, clarity, reliability, comment, goals_achieved)
  values (
    (p_review->>'id')::uuid,
    (p_review->>'tradeId')::uuid,
    v_uid,
    v_reviewee,
    (p_review->>'rating')::integer,
    (p_review->>'clarity')::integer,
    (p_review->>'reliability')::integer,
    p_review->>'comment',
    coalesce((p_review->>'goalsAchieved')::boolean, true)
  )
  on conflict (trade_id, reviewer_id) do nothing;

  select coalesce(round(avg(rating)::numeric, 2), 0.00), count(*)
  into v_avg, v_cnt
  from public.reviews
  where reviewee_id = v_reviewee;

  update public.profiles
  set rating_avg = v_avg, rating_count = v_cnt, updated_at = now()
  where id = v_reviewee;
end;
$$;

-- Save roadmap
create or replace function public.skillswap_save_roadmap(p_session_token text, p_roadmap jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
begin
  if v_uid is null then
    raise exception 'Unauthorized roadmap write.';
  end if;

  insert into public.roadmaps (
    id, user_id, trade_id, skill_name, current_level, target_goal,
    hours_per_week, title, duration_weeks, milestones, first_session_plan, disclaimer, updated_at
  ) values (
    (p_roadmap->>'id')::uuid,
    v_uid,
    nullif(p_roadmap->>'tradeId', '')::uuid,
    p_roadmap->>'skillName',
    coalesce(p_roadmap->>'currentLevel', 'Beginner'),
    p_roadmap->>'targetGoal',
    coalesce((p_roadmap->>'hoursPerWeek')::integer, 3),
    p_roadmap->>'title',
    coalesce((p_roadmap->>'durationWeeks')::integer, 4),
    coalesce(p_roadmap->'milestones', '[]'::jsonb),
    coalesce(p_roadmap->'firstSessionPlan', '[]'::jsonb),
    coalesce(p_roadmap->>'disclaimer', 'Adapt this plan with your learning partner.'),
    now()
  )
  on conflict (id) do update set
    milestones = excluded.milestones,
    updated_at = now()
  where public.roadmaps.user_id = v_uid;
end;
$$;

-- Toggle bookmark
create or replace function public.skillswap_toggle_bookmark(p_session_token text, p_target_user_id uuid, p_bookmarked boolean)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
begin
  if v_uid is null then
    raise exception 'Unauthorized bookmark write.';
  end if;

  if p_bookmarked then
    insert into public.bookmarks (user_id, target_user_id)
    values (v_uid, p_target_user_id)
    on conflict (user_id, target_user_id) do nothing;
  else
    delete from public.bookmarks
    where user_id = v_uid and target_user_id = p_target_user_id;
  end if;
end;
$$;

-- Create challenge
create or replace function public.skillswap_insert_challenge(p_session_token text, p_challenge jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
begin
  if v_uid is null then
    raise exception 'Unauthorized challenge write.';
  end if;

  insert into public.challenges (id, title, description, skill_tags, start_at, end_at, badge_name, active)
  values (
    (p_challenge->>'id')::uuid,
    p_challenge->>'title',
    p_challenge->>'description',
    coalesce((select array_agg(x) from jsonb_array_elements_text(p_challenge->'skillTags') as x), array['General']),
    coalesce((p_challenge->>'startAt')::timestamptz, now()),
    coalesce((p_challenge->>'endAt')::timestamptz, now() + interval '7 days'),
    coalesce(p_challenge->>'badgeName', 'Skill Builder'),
    coalesce((p_challenge->>'active')::boolean, true)
  );
end;
$$;

-- Submit challenge entry
create or replace function public.skillswap_upsert_challenge_entry(p_session_token text, p_entry jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
begin
  if v_uid is null then
    raise exception 'Unauthorized challenge entry write.';
  end if;

  insert into public.challenge_entries (id, challenge_id, user_id, submission_text, proof_url, status)
  values (
    (p_entry->>'id')::uuid,
    (p_entry->>'challengeId')::uuid,
    v_uid,
    p_entry->>'submissionText',
    nullif(p_entry->>'proofNotes', ''),
    coalesce(p_entry->>'status', 'verified')
  )
  on conflict (challenge_id, user_id) do update set
    submission_text = excluded.submission_text,
    proof_url = excluded.proof_url,
    status = excluded.status;
end;
$$;

-- Reports & Blocks
create or replace function public.skillswap_insert_report(p_session_token text, p_report jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
begin
  if v_uid is null then
    raise exception 'Unauthorized report write.';
  end if;

  insert into public.reports (id, reporter_id, reported_user_id, reason, details, status)
  values (
    (p_report->>'id')::uuid,
    v_uid,
    (p_report->>'reportedUserId')::uuid,
    p_report->>'reason',
    coalesce(p_report->>'details', ''),
    'open'
  );
end;
$$;

create or replace function public.skillswap_toggle_block(p_session_token text, p_target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
begin
  if v_uid is null then
    raise exception 'Unauthorized block update.';
  end if;

  if exists (select 1 from public.blocked_users where user_id = v_uid and blocked_user_id = p_target_user_id) then
    delete from public.blocked_users where user_id = v_uid and blocked_user_id = p_target_user_id;
  else
    insert into public.blocked_users (user_id, blocked_user_id) values (v_uid, p_target_user_id);
  end if;
end;
$$;

-- Insert persistent activity notification
create or replace function public.skillswap_insert_notification(p_session_token text, p_notif jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
  v_target_user uuid := (p_notif->>'userId')::uuid;
begin
  if v_uid is null or v_target_user is null then
    raise exception 'Unauthorized notification write.';
  end if;

  insert into public.notifications (id, user_id, actor_id, type, title, body, entity_id, is_read, created_at)
  values (
    (p_notif->>'id')::uuid,
    v_target_user,
    coalesce(nullif(p_notif->>'actorId', '')::uuid, v_uid),
    coalesce(p_notif->>'type', 'trade_request'),
    coalesce(p_notif->>'title', 'New activity'),
    coalesce(p_notif->>'body', ''),
    nullif(p_notif->>'entityId', ''),
    coalesce((p_notif->>'read')::boolean, false),
    coalesce((p_notif->>'createdAt')::timestamptz, now())
  )
  on conflict (id) do nothing;
end;
$$;

-- Mark one or all notifications read for current user
create or replace function public.skillswap_mark_notifications_read(
  p_session_token text,
  p_notification_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := public.verify_app_session(p_session_token);
begin
  if v_uid is null then
    raise exception 'Unauthorized notification read update.';
  end if;

  if p_notification_id is null then
    update public.notifications
    set is_read = true
    where user_id = v_uid and is_read = false;
  else
    update public.notifications
    set is_read = true
    where id = p_notification_id and user_id = v_uid;
  end if;
end;
$$;

-- Clean zero-start schema: tables start completely empty with zero pre-seeded accounts or records.
