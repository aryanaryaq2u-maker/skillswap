import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  ActivityNotification,
  ChallengeEntry,
  ChatMessage,
  CommunityChallenge,
  Conversation,
  Review,
  Roadmap,
  SafetyReport,
  Session,
  Trade,
  UserProfile,
} from '../types/skillswap';

export interface AuthResponsePayload {
  token: string;
  profile: UserProfile;
  workspace?: {
    activeUser?: UserProfile | null;
    profiles?: UserProfile[];
    trades?: Trade[];
    conversations?: Conversation[];
    messages?: ChatMessage[];
    sessions?: Session[];
    reviews?: Review[];
    roadmaps?: Roadmap[];
    challenges?: CommunityChallenge[];
    challengeEntries?: ChallengeEntry[];
    bookmarks?: string[];
    blockedIds?: string[];
    reports?: SafetyReport[];
    notifications?: ActivityNotification[];
  };
  storageMode?: 'supabase' | 'local-server';
  error?: string;
}

const SESSION_STORAGE_KEY = 'skillswap_session_v1';

interface StoredSessionRecord {
  token: string;
  transport: 'api' | 'supabase-direct';
}

let inMemoryBearerToken: string | null = null;
let directSessionToken: string | null = null;
let activeTransport: 'api' | 'supabase-direct' = 'api';
let apiEndpointUnavailable = false;

let cachedSupabaseClient: SupabaseClient | null | undefined;

function saveStoredSession(token: string, transport: 'api' | 'supabase-direct') {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({ token, transport } satisfies StoredSessionRecord)
      );
    }
  } catch {
    // Ignore storage access errors
  }
}

function readStoredSession(): StoredSessionRecord | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSessionRecord>;
    if (
      typeof parsed.token === 'string' &&
      parsed.token.length > 0 &&
      (parsed.transport === 'api' || parsed.transport === 'supabase-direct')
    ) {
      return { token: parsed.token, transport: parsed.transport };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearStoredSession() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function hasStoredSession(): boolean {
  return readStoredSession() !== null;
}

export function getDirectSupabaseClient(): SupabaseClient | null {
  if (cachedSupabaseClient !== undefined) {
    return cachedSupabaseClient;
  }
  const url = (import.meta.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const key = (import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '').trim();
  if (!url || !key) {
    cachedSupabaseClient = null;
    return null;
  }
  cachedSupabaseClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return cachedSupabaseClient;
}

export function setAuthBearerToken(token: string | null) {
  inMemoryBearerToken = token;
  if (!token) {
    directSessionToken = null;
    activeTransport = 'api';
    clearStoredSession();
  }
}

export function getAuthBearerToken(): string | null {
  return inMemoryBearerToken;
}

function mapDbProfileToClient(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id ?? ''),
    username: String(row.username ?? ''),
    displayName: String(row.display_name ?? row.displayName ?? row.username ?? ''),
    photoURL: String(row.photo_url ?? row.photoURL ?? ''),
    bio: String(row.bio ?? ''),
    languages: Array.isArray(row.languages) ? row.languages.map(String) : [],
    locationLabel: String(row.location_label ?? row.locationLabel ?? ''),
    locationVisibility:
      (String(row.location_visibility ?? row.locationVisibility ?? 'city') as
        | 'city'
        | 'region'
        | 'hidden') || 'city',
    distanceKm:
      typeof row.distance_km === 'number'
        ? row.distance_km
        : typeof row.distanceKm === 'number'
        ? row.distanceKm
        : undefined,
    teachingSkills: Array.isArray(row.teaching_skills ?? row.teachingSkills)
      ? ((row.teaching_skills ?? row.teachingSkills) as UserProfile['teachingSkills'])
      : [],
    learningSkills: Array.isArray(row.learning_skills ?? row.learningSkills)
      ? ((row.learning_skills ?? row.learningSkills) as UserProfile['learningSkills'])
      : [],
    availability: Array.isArray(row.availability) ? row.availability.map(String) : [],
    availableNow: Boolean(row.available_now ?? row.availableNow),
    sessionFormats: Array.isArray(row.session_formats ?? row.sessionFormats)
      ? ((row.session_formats ?? row.sessionFormats) as UserProfile['sessionFormats'])
      : ['online'],
    preferredStyle: String(row.preferred_style ?? row.preferredStyle ?? ''),
    learningGoals: String(row.learning_goals ?? row.learningGoals ?? ''),
    ratingAvg: Number(row.rating_avg ?? row.ratingAvg ?? 0),
    ratingCount: Number(row.rating_count ?? row.ratingCount ?? 0),
    completedSwaps: Number(row.completed_swaps ?? row.completedSwaps ?? 0),
    profileComplete: Number(row.profile_complete ?? row.profileComplete ?? 25),
    isDemo: false,
    lastSeenAt:
      row.last_seen_at || row.lastSeenAt
        ? String(row.last_seen_at ?? row.lastSeenAt)
        : undefined,
    createdAt: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
  };
}

function mapDbWorkspaceToClient(
  raw: Record<string, unknown>
): NonNullable<AuthResponsePayload['workspace']> {
  const toList = <T,>(
    items: unknown,
    mapper: (row: Record<string, unknown>) => T
  ): T[] =>
    Array.isArray(items) ? items.map((item) => mapper(item as Record<string, unknown>)) : [];

  return {
    activeUser: raw.activeUser
      ? mapDbProfileToClient(raw.activeUser as Record<string, unknown>)
      : null,
    profiles: toList(raw.profiles, mapDbProfileToClient),
    trades: toList(raw.trades, (t) => ({
      id: String(t.id),
      requesterId: String(t.requester_id),
      recipientId: String(t.recipient_id),
      requesterTeachSkill: String(t.requester_teach_skill),
      requesterLearnSkill: String(t.requester_learn_skill),
      recipientTeachSkill: String(t.recipient_teach_skill),
      recipientLearnSkill: String(t.recipient_learn_skill),
      goal: String(t.goal ?? ''),
      sessionCount: Number(t.session_count ?? 2),
      sessionMinutes: (Number(t.session_minutes ?? 45) as 30 | 45 | 60) || 45,
      format: (String(t.format ?? 'online') as Trade['format']) || 'online',
      status: (String(t.status ?? 'pending') as Trade['status']) || 'pending',
      completedSessions: Number(t.completed_sessions ?? 0),
      notes: String(t.notes ?? ''),
      createdAt: String(t.created_at),
      updatedAt: String(t.updated_at),
    })),
    conversations: toList(raw.conversations, (c) => ({
      id: String(c.id),
      tradeId: String(c.trade_id),
      participantIds: Array.isArray(c.participant_ids) ? c.participant_ids.map(String) : [],
      lastMessage: String(c.last_message ?? ''),
      lastMessageAt: String(c.last_message_at),
    })),
    messages: toList(raw.messages, (m) => ({
      id: String(m.id),
      conversationId: String(m.conversation_id),
      senderId: String(m.sender_id),
      text: String(m.text),
      messageType:
        (String(m.message_type ?? 'text') as ChatMessage['messageType']) || 'text',
      sessionId: m.session_id ? String(m.session_id) : undefined,
      readBy: Array.isArray(m.read_by) ? m.read_by.map(String) : [],
      createdAt: String(m.created_at),
    })),
    sessions: toList(raw.sessions, (s) => ({
      id: String(s.id),
      tradeId: String(s.trade_id),
      participantIds: Array.isArray(s.participant_ids) ? s.participant_ids.map(String) : [],
      proposedBy: String(s.proposed_by),
      startAt: String(s.start_at),
      timezone: String(s.timezone ?? 'UTC'),
      durationMinutes: (Number(s.duration_minutes ?? 45) as 30 | 45 | 60) || 45,
      status: (String(s.status ?? 'proposed') as Session['status']) || 'proposed',
      meetingMode: (String(s.meeting_mode ?? 'online') as Session['meetingMode']) || 'online',
      notes: String(s.notes ?? ''),
      createdAt: String(s.created_at),
    })),
    reviews: toList(raw.reviews, (r) => ({
      id: String(r.id),
      tradeId: String(r.trade_id),
      reviewerId: String(r.reviewer_id),
      revieweeId: String(r.reviewee_id),
      rating: Number(r.rating),
      clarity: Number(r.clarity),
      reliability: Number(r.reliability),
      comment: String(r.comment),
      goalsAchieved: Boolean(r.goals_achieved),
      createdAt: String(r.created_at),
    })),
    roadmaps: toList(raw.roadmaps, (rm) => ({
      id: String(rm.id),
      userId: String(rm.user_id),
      tradeId: rm.trade_id ? String(rm.trade_id) : undefined,
      skillName: String(rm.skill_name),
      currentLevel: (String(rm.current_level ?? 'Beginner') as Roadmap['currentLevel']) || 'Beginner',
      targetGoal: String(rm.target_goal),
      hoursPerWeek: Number(rm.hours_per_week ?? 3),
      title: String(rm.title),
      durationWeeks: Number(rm.duration_weeks ?? 4),
      milestones: Array.isArray(rm.milestones)
        ? (rm.milestones as Roadmap['milestones'])
        : [],
      firstSessionPlan: Array.isArray(rm.first_session_plan)
        ? rm.first_session_plan.map(String)
        : [],
      disclaimer: String(rm.disclaimer ?? ''),
      source: 'ai',
      createdAt: String(rm.created_at),
      updatedAt: String(rm.updated_at),
    })),
    challenges: toList(raw.challenges, (ch) => ({
      id: String(ch.id),
      title: String(ch.title),
      description: String(ch.description),
      skillTags: Array.isArray(ch.skill_tags) ? ch.skill_tags.map(String) : [],
      startAt: String(ch.start_at),
      endAt: String(ch.end_at),
      badgeName: String(ch.badge_name),
      active: Boolean(ch.active),
    })),
    challengeEntries: toList(raw.challengeEntries, (ce) => ({
      id: String(ce.id),
      challengeId: String(ce.challenge_id),
      userId: String(ce.user_id),
      submissionText: String(ce.submission_text),
      proofNotes: ce.proof_url ? String(ce.proof_url) : '',
      status: (String(ce.status ?? 'verified') as ChallengeEntry['status']) || 'verified',
      createdAt: String(ce.created_at),
    })),
    bookmarks: Array.isArray(raw.bookmarks) ? raw.bookmarks.map(String) : [],
    blockedIds: Array.isArray(raw.blockedIds) ? raw.blockedIds.map(String) : [],
    reports: toList(raw.reports, (rp) => ({
      id: String(rp.id),
      reporterId: String(rp.reporter_id),
      reportedUserId: String(rp.reported_user_id),
      reason: String(rp.reason),
      details: String(rp.details ?? ''),
      status: (String(rp.status ?? 'open') as SafetyReport['status']) || 'open',
      createdAt: String(rp.created_at),
    })),
    notifications: toList(raw.notifications, (n) => ({
      id: String(n.id),
      userId: String(n.user_id),
      actorId: n.actor_id ? String(n.actor_id) : undefined,
      type: (String(n.type ?? 'trade_request') as ActivityNotification['type']) || 'trade_request',
      title: String(n.title ?? 'New activity'),
      body: String(n.body ?? ''),
      entityId: n.entity_id ? String(n.entity_id) : undefined,
      read: Boolean(n.is_read ?? n.read),
      createdAt: String(n.created_at),
    })),
  };
}

async function directSupabaseSignup(input: {
  username: string;
  password: string;
  confirmPassword: string;
  displayName?: string;
  securityQuestion?: string;
  securityAnswer?: string;
}): Promise<AuthResponsePayload> {
  const client = getDirectSupabaseClient();
  if (!client) {
    return {
      token: '',
      profile: {} as UserProfile,
      error: 'Authentication service unavailable. Please verify Supabase environment configuration.',
    };
  }
  if (input.password !== input.confirmPassword) {
    return {
      token: '',
      profile: {} as UserProfile,
      error: 'Password 1 and Confirm Password (Password 2) do not match.',
    };
  }

  let { data, error } = await client.rpc('skillswap_register_user', {
    p_username: input.username,
    p_password: input.password,
    p_display_name: input.displayName?.trim() || null,
    p_security_question: input.securityQuestion?.trim() || null,
    p_security_answer: input.securityAnswer?.trim() || null,
  });

  if (
    error &&
    (error.code === 'PGRST202' ||
      error.message?.toLowerCase().includes('could not find the function'))
  ) {
    const legacy = await client.rpc('skillswap_register_user', {
      p_username: input.username,
      p_password: input.password,
      p_display_name: input.displayName?.trim() || null,
    });
    data = legacy.data;
    error = legacy.error;
  }

  if (error || !data) {
    return {
      token: '',
      profile: {} as UserProfile,
      error: error?.message || 'Could not create account.',
    };
  }

  const resObj = data as { session_token: string; profile: Record<string, unknown> };
  const profile = mapDbProfileToClient(resObj.profile);
  directSessionToken = resObj.session_token;
  inMemoryBearerToken = resObj.session_token;
  activeTransport = 'supabase-direct';
  saveStoredSession(resObj.session_token, 'supabase-direct');

  const wsRes = await client.rpc('skillswap_fetch_workspace', {
    p_session_token: resObj.session_token,
  });
  const workspace = wsRes.data
    ? mapDbWorkspaceToClient(wsRes.data as Record<string, unknown>)
    : { activeUser: profile };

  return {
    token: resObj.session_token,
    profile,
    workspace,
    storageMode: 'supabase',
  };
}

async function directSupabaseLogin(input: {
  username: string;
  password: string;
}): Promise<AuthResponsePayload> {
  const client = getDirectSupabaseClient();
  if (!client) {
    return {
      token: '',
      profile: {} as UserProfile,
      error: 'Authentication service unavailable. Please verify Supabase environment configuration.',
    };
  }

  const { data, error } = await client.rpc('skillswap_login_user', {
    p_username: input.username,
    p_password: input.password,
  });

  if (error || !data) {
    return {
      token: '',
      profile: {} as UserProfile,
      error: error?.message || 'Invalid username or password.',
    };
  }

  const resObj = data as { session_token: string; profile: Record<string, unknown> };
  const profile = mapDbProfileToClient(resObj.profile);
  directSessionToken = resObj.session_token;
  inMemoryBearerToken = resObj.session_token;
  activeTransport = 'supabase-direct';
  saveStoredSession(resObj.session_token, 'supabase-direct');

  const wsRes = await client.rpc('skillswap_fetch_workspace', {
    p_session_token: resObj.session_token,
  });
  const workspace = wsRes.data
    ? mapDbWorkspaceToClient(wsRes.data as Record<string, unknown>)
    : { activeUser: profile };

  return {
    token: resObj.session_token,
    profile,
    workspace,
    storageMode: 'supabase',
  };
}

export async function apiCheckUsernameAvailable(
  username: string,
  signal?: AbortSignal
): Promise<{ available: boolean; username: string; error?: string }> {
  const clean = username.trim().toLowerCase();
  const checkDirect = async () => {
    const client = getDirectSupabaseClient();
    if (!client) return { available: true, username: clean };
    const { data, error } = await client.rpc('skillswap_check_username_available', {
      p_username: clean,
    });
    if (!error && typeof data === 'boolean') {
      return { available: data, username: clean };
    }
    const { data: rows } = await client
      .from('profiles')
      .select('id')
      .ilike('username', clean)
      .limit(1);
    return { available: !rows || rows.length === 0, username: clean };
  };

  if (apiEndpointUnavailable && getDirectSupabaseClient()) {
    return checkDirect();
  }

  try {
    const resp = await fetch(`/api/auth/check-username?username=${encodeURIComponent(clean)}`, {
      signal,
    });
    if (resp.status === 404 || resp.status >= 502) {
      apiEndpointUnavailable = true;
      return checkDirect();
    }
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      apiEndpointUnavailable = true;
      return checkDirect();
    }
    const json = (await resp.json().catch(() => ({}))) as {
      available?: boolean;
      username?: string;
      error?: string;
    };
    return {
      available: Boolean(json.available),
      username: json.username ?? clean,
      error: json.error,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    apiEndpointUnavailable = true;
    return checkDirect();
  }
}

export async function apiGetSecurityQuestion(username: string): Promise<{
  found: boolean;
  hasSecurityQuestion: boolean;
  securityQuestion: string | null;
  error?: string;
}> {
  const clean = username.trim().toLowerCase();
  const direct = async () => {
    const client = getDirectSupabaseClient();
    if (!client) {
      return {
        found: false,
        hasSecurityQuestion: false,
        securityQuestion: null,
        error: 'Authentication service unavailable.',
      };
    }
    const { data, error } = await client.rpc('skillswap_get_security_question', {
      p_username: clean,
    });
    if (error) {
      return {
        found: false,
        hasSecurityQuestion: false,
        securityQuestion: null,
        error: error.message,
      };
    }
    const obj = (data ?? {}) as {
      found?: boolean;
      hasSecurityQuestion?: boolean;
      securityQuestion?: string | null;
    };
    return {
      found: Boolean(obj.found),
      hasSecurityQuestion: Boolean(obj.hasSecurityQuestion),
      securityQuestion: obj.securityQuestion ?? null,
    };
  };

  if (apiEndpointUnavailable && getDirectSupabaseClient()) {
    return direct();
  }

  try {
    const resp = await fetch(`/api/auth/security-question?username=${encodeURIComponent(clean)}`);
    if (resp.status === 404 || resp.status >= 502) {
      apiEndpointUnavailable = true;
      return direct();
    }
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      apiEndpointUnavailable = true;
      return direct();
    }
    const json = (await resp.json().catch(() => ({}))) as {
      found?: boolean;
      hasSecurityQuestion?: boolean;
      securityQuestion?: string | null;
      error?: string;
    };
    if (!resp.ok) {
      return {
        found: false,
        hasSecurityQuestion: false,
        securityQuestion: null,
        error: json.error || 'Could not look up account.',
      };
    }
    return {
      found: Boolean(json.found),
      hasSecurityQuestion: Boolean(json.hasSecurityQuestion),
      securityQuestion: json.securityQuestion ?? null,
    };
  } catch {
    apiEndpointUnavailable = true;
    return direct();
  }
}

export async function apiResetPasswordWithSecurity(input: {
  username: string;
  securityAnswer: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ ok: boolean; error?: string }> {
  const direct = async () => {
    const client = getDirectSupabaseClient();
    if (!client) {
      return { ok: false, error: 'Authentication service unavailable.' };
    }
    if (input.newPassword !== input.confirmPassword) {
      return { ok: false, error: 'New password and confirm password do not match.' };
    }
    const { error } = await client.rpc('skillswap_reset_password_with_security', {
      p_username: input.username.trim().toLowerCase(),
      p_security_answer: input.securityAnswer.trim().toLowerCase().replace(/\s+/g, ' '),
      p_new_password: input.newPassword,
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  };

  if (apiEndpointUnavailable && getDirectSupabaseClient()) {
    return direct();
  }

  try {
    const resp = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (resp.status === 404 || resp.status >= 502) {
      const json404 = (await resp.json().catch(() => null)) as { error?: string } | null;
      if (json404?.error === 'Account not found.') {
        return { ok: false, error: json404.error };
      }
      apiEndpointUnavailable = true;
      return direct();
    }
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      apiEndpointUnavailable = true;
      return direct();
    }
    const json = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!resp.ok || !json.ok) {
      return { ok: false, error: json.error || 'Could not reset password.' };
    }
    return { ok: true };
  } catch {
    apiEndpointUnavailable = true;
    return direct();
  }
}

export async function apiSignupWithUsername(input: {
  username: string;
  password: string;
  confirmPassword: string;
  displayName?: string;
  securityQuestion?: string;
  securityAnswer?: string;
}): Promise<AuthResponsePayload> {
  if (apiEndpointUnavailable && getDirectSupabaseClient()) {
    return directSupabaseSignup(input);
  }
  try {
    const resp = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });

    if (resp.status === 404 || resp.status >= 502) {
      apiEndpointUnavailable = true;
      return directSupabaseSignup(input);
    }

    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      apiEndpointUnavailable = true;
      return directSupabaseSignup(input);
    }

    const json = (await resp.json().catch(() => ({}))) as Partial<AuthResponsePayload> & {
      error?: string;
    };
    if (!resp.ok || !json.token || !json.profile) {
      return {
        token: '',
        profile: {} as UserProfile,
        error: json.error || `Could not create account (${resp.status}).`,
      };
    }
    activeTransport = 'api';
    directSessionToken = null;
    inMemoryBearerToken = json.token;
    saveStoredSession(json.token, 'api');
    return json as AuthResponsePayload;
  } catch {
    apiEndpointUnavailable = true;
    return directSupabaseSignup(input);
  }
}

export async function apiLoginWithUsername(input: {
  username: string;
  password: string;
}): Promise<AuthResponsePayload> {
  if (apiEndpointUnavailable && getDirectSupabaseClient()) {
    return directSupabaseLogin(input);
  }
  try {
    const resp = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });

    if (resp.status === 404 || resp.status >= 502) {
      apiEndpointUnavailable = true;
      return directSupabaseLogin(input);
    }

    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      apiEndpointUnavailable = true;
      return directSupabaseLogin(input);
    }

    const json = (await resp.json().catch(() => ({}))) as Partial<AuthResponsePayload> & {
      error?: string;
    };
    if (!resp.ok || !json.token || !json.profile) {
      return {
        token: '',
        profile: {} as UserProfile,
        error: json.error || 'Invalid username or password.',
      };
    }
    activeTransport = 'api';
    directSessionToken = null;
    inMemoryBearerToken = json.token;
    saveStoredSession(json.token, 'api');
    return json as AuthResponsePayload;
  } catch {
    apiEndpointUnavailable = true;
    return directSupabaseLogin(input);
  }
}

export async function apiRestoreSession(): Promise<AuthResponsePayload | null> {
  const saved = readStoredSession();
  if (!saved) return null;

  const restoreDirect = async (token: string): Promise<AuthResponsePayload | null> => {
    const client = getDirectSupabaseClient();
    if (!client) return null;
    const { data, error } = await client.rpc('skillswap_fetch_workspace', {
      p_session_token: token,
    });
    if (error || !data) {
      clearStoredSession();
      return null;
    }
    const workspace = mapDbWorkspaceToClient(data as Record<string, unknown>);
    if (!workspace.activeUser) {
      clearStoredSession();
      return null;
    }
    directSessionToken = token;
    inMemoryBearerToken = token;
    activeTransport = 'supabase-direct';
    saveStoredSession(token, 'supabase-direct');
    return {
      token,
      profile: workspace.activeUser,
      workspace,
      storageMode: 'supabase',
    };
  };

  if (saved.transport === 'supabase-direct') {
    return restoreDirect(saved.token);
  }

  try {
    const resp = await fetch('/api/workspace', {
      headers: {
        Authorization: `Bearer ${saved.token}`,
      },
    });
    if (resp.status === 404 || resp.status >= 502) {
      apiEndpointUnavailable = true;
      return restoreDirect(saved.token);
    }
    if (!resp.ok) {
      clearStoredSession();
      return null;
    }
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      apiEndpointUnavailable = true;
      return restoreDirect(saved.token);
    }
    const json = (await resp.json()) as {
      workspace?: AuthResponsePayload['workspace'];
      storageMode?: 'supabase' | 'local-server';
    };
    const activeUser = json.workspace?.activeUser;
    if (!activeUser) {
      clearStoredSession();
      return null;
    }
    activeTransport = 'api';
    directSessionToken = null;
    inMemoryBearerToken = saved.token;
    return {
      token: saved.token,
      profile: activeUser,
      workspace: json.workspace,
      storageMode: json.storageMode,
    };
  } catch {
    apiEndpointUnavailable = true;
    return restoreDirect(saved.token);
  }
}

export async function apiRefreshWorkspace(): Promise<AuthResponsePayload | null> {
  return apiRestoreSession();
}

export async function apiLogoutSession(): Promise<void> {
  const token = inMemoryBearerToken;
  const sbToken = directSessionToken;
  const transport = activeTransport;

  inMemoryBearerToken = null;
  directSessionToken = null;
  activeTransport = 'api';
  clearStoredSession();

  if (transport === 'supabase-direct' && sbToken) {
    const client = getDirectSupabaseClient();
    if (client) {
      try {
        await client.rpc('skillswap_logout_user', { p_session_token: sbToken });
      } catch {
        // Best-effort direct Supabase logout
      }
    }
    return;
  }

  if (!token) return;
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Best-effort server logout
  }
}

async function syncViaDirectSupabase(
  action: string,
  payload: unknown
): Promise<{ error?: string }> {
  const client = getDirectSupabaseClient();
  const sbToken = directSessionToken;
  if (!client || !sbToken) {
    return { error: 'Not signed in' };
  }
  const obj = (payload ?? {}) as Record<string, unknown>;
  const rpcMap: Record<string, { fn: string; args: Record<string, unknown> }> = {
    saveProfile: {
      fn: 'skillswap_save_profile',
      args: { p_session_token: sbToken, p_profile: payload },
    },
    saveTrade: {
      fn: 'skillswap_save_trade',
      args: { p_session_token: sbToken, p_trade: payload },
    },
    saveConversation: {
      fn: 'skillswap_save_conversation',
      args: { p_session_token: sbToken, p_conv: payload },
    },
    insertMessage: {
      fn: 'skillswap_insert_message',
      args: { p_session_token: sbToken, p_msg: payload },
    },
    markConversationRead: {
      fn: 'skillswap_mark_conversation_read',
      args: {
        p_session_token: sbToken,
        p_conversation_id: obj.conversationId,
      },
    },
    saveSession: {
      fn: 'skillswap_save_session',
      args: { p_session_token: sbToken, p_session: payload },
    },
    insertReview: {
      fn: 'skillswap_insert_review',
      args: { p_session_token: sbToken, p_review: payload },
    },
    saveRoadmap: {
      fn: 'skillswap_save_roadmap',
      args: { p_session_token: sbToken, p_roadmap: payload },
    },
    toggleBookmark: {
      fn: 'skillswap_toggle_bookmark',
      args: {
        p_session_token: sbToken,
        p_target_user_id: obj.targetUserId,
        p_bookmarked: Boolean(obj.isBookmarked),
      },
    },
    insertChallenge: {
      fn: 'skillswap_insert_challenge',
      args: { p_session_token: sbToken, p_challenge: payload },
    },
    upsertChallengeEntry: {
      fn: 'skillswap_upsert_challenge_entry',
      args: { p_session_token: sbToken, p_entry: payload },
    },
    insertReport: {
      fn: 'skillswap_insert_report',
      args: { p_session_token: sbToken, p_report: payload },
    },
    toggleBlock: {
      fn: 'skillswap_toggle_block',
      args: {
        p_session_token: sbToken,
        p_target_user_id: obj.targetUserId,
      },
    },
    insertNotification: {
      fn: 'skillswap_insert_notification',
      args: { p_session_token: sbToken, p_notif: payload },
    },
    markNotificationsRead: {
      fn: 'skillswap_mark_notifications_read',
      args: {
        p_session_token: sbToken,
        p_notification_id: obj.notificationId ?? null,
      },
    },
  };

  const target = rpcMap[action];
  if (!target) {
    return { error: 'Unknown sync action.' };
  }
  const { error } = await client.rpc(target.fn, target.args);
  if (error) {
    const isOptionalNewRpc =
      (error.code === 'PGRST202' ||
        error.message?.toLowerCase().includes('could not find the function')) &&
      (action === 'markConversationRead' ||
        action === 'insertNotification' ||
        action === 'markNotificationsRead');
    if (isOptionalNewRpc) {
      return {};
    }
    return { error: error.message };
  }
  return {};
}

export async function syncWorkspaceAction(
  action: string,
  payload: unknown
): Promise<{ error?: string }> {
  if (activeTransport === 'supabase-direct') {
    return syncViaDirectSupabase(action, payload);
  }

  const token = inMemoryBearerToken;
  if (!token) return { error: 'Not signed in' };
  try {
    const resp = await fetch('/api/workspace/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action, payload }),
    });
    if (resp.status === 404 && directSessionToken) {
      return syncViaDirectSupabase(action, payload);
    }
    if (!resp.ok) {
      const err = (await resp.json().catch(() => ({}))) as { error?: string };
      return { error: err.error || 'Sync failed' };
    }
    return {};
  } catch {
    if (directSessionToken) {
      return syncViaDirectSupabase(action, payload);
    }
    return { error: 'Network sync error' };
  }
}
