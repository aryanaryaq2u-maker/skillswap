import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { WebSocket, WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT) || 3000;

function resolveSessionSecret(): string {
  const fromEnv = (process.env.SESSION_SECRET || '').trim();
  if (fromEnv) return fromEnv;
  const secretPath = path.join(os.tmpdir(), '.skillswap_session_secret');
  try {
    if (fs.existsSync(secretPath)) {
      const saved = fs.readFileSync(secretPath, 'utf-8').trim();
      if (saved.length >= 32) return saved;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = resolveSessionSecret();

interface LocalAccountRecord {
  id: string;
  username: string;
  passwordHash: string;
  securityQuestion?: string;
  securityAnswerHash?: string;
  profile: Record<string, unknown>;
}

interface LocalWorkspaceStore {
  accountsByUsername: Map<string, LocalAccountRecord>;
  profilesById: Map<string, Record<string, unknown>>;
  trades: Record<string, unknown>[];
  conversations: Record<string, unknown>[];
  messages: Record<string, unknown>[];
  sessions: Record<string, unknown>[];
  reviews: Record<string, unknown>[];
  roadmaps: Record<string, unknown>[];
  challenges: Record<string, unknown>[];
  challengeEntries: Record<string, unknown>[];
  bookmarksByUser: Map<string, string[]>;
  blockedByUser: Map<string, string[]>;
  reports: Record<string, unknown>[];
  notifications: Record<string, unknown>[];
}

const localStore: LocalWorkspaceStore = {
  accountsByUsername: new Map(),
  profilesById: new Map(),
  trades: [],
  conversations: [],
  messages: [],
  sessions: [],
  reviews: [],
  roadmaps: [],
  challenges: [],
  challengeEntries: [],
  bookmarksByUser: new Map(),
  blockedByUser: new Map(),
  reports: [],
  notifications: [],
};

const wsClientsByUser = new Map<string, Set<WebSocket>>();
const lastSeenByUser = new Map<string, string>();

function registerWsClient(userId: string, ws: WebSocket) {
  const existing = wsClientsByUser.get(userId) ?? new Set<WebSocket>();
  const wasOffline = existing.size === 0;
  existing.add(ws);
  wsClientsByUser.set(userId, existing);
  const now = new Date().toISOString();
  lastSeenByUser.set(userId, now);
  const localProf = localStore.profilesById.get(userId);
  if (localProf) {
    localStore.profilesById.set(userId, { ...localProf, lastSeenAt: now });
  }
  if (wasOffline) {
    broadcastWsEvent('presence:update', { userId, isOnline: true, lastSeenAt: now }, 'all', userId);
  }
}

function unregisterWsClient(userId: string, ws: WebSocket) {
  const existing = wsClientsByUser.get(userId);
  if (!existing) return;
  existing.delete(ws);
  if (existing.size === 0) {
    wsClientsByUser.delete(userId);
    const now = new Date().toISOString();
    lastSeenByUser.set(userId, now);
    const localProf = localStore.profilesById.get(userId);
    if (localProf) {
      localStore.profilesById.set(userId, { ...localProf, lastSeenAt: now });
    }
    broadcastWsEvent('presence:update', { userId, isOnline: false, lastSeenAt: now }, 'all', userId);
  }
}

function broadcastWsEvent(
  eventType: string,
  payload: unknown,
  targetUserIds: string[] | 'all',
  excludeUserId?: string
) {
  const frame = JSON.stringify({ type: eventType, payload });
  if (targetUserIds === 'all') {
    for (const [uid, sockets] of wsClientsByUser.entries()) {
      if (excludeUserId && uid === excludeUserId) continue;
      for (const client of sockets) {
        if (client.readyState === WebSocket.OPEN) {
          client.send(frame);
        }
      }
    }
    return;
  }

  const uniqueTargets = new Set(targetUserIds.filter(Boolean));
  for (const uid of uniqueTargets) {
    if (excludeUserId && uid === excludeUserId) continue;
    const sockets = wsClientsByUser.get(uid);
    if (!sockets) continue;
    for (const client of sockets) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(frame);
      }
    }
  }
}

const authRateMap = new Map<string, number[]>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (authRateMap.get(ip) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 25) {
    authRateMap.set(ip, recent);
    return false;
  }
  recent.push(now);
  authRateMap.set(ip, recent);
  return true;
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  const expected = Buffer.from(hexHash, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

interface SessionTokenPayload {
  profileId: string;
  username: string;
  sbToken?: string;
  mode: 'supabase' | 'local';
  exp: number;
}

function signSessionToken(payload: SessionTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as SessionTokenPayload;
    if (!parsed.profileId || !parsed.username || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getGroqConfig(): { apiKey: string; model: string } | null {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GROQ_API_KEY') {
    return null;
  }
  const model = (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim();
  return { apiKey, model };
}

async function callGroqChat(params: {
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
}): Promise<string> {
  const cfg = getGroqConfig();
  if (!cfg) {
    throw new Error('GROQ_API_KEY is not configured.');
  }

  const body: Record<string, unknown> = {
    model: cfg.model,
    messages: [
      { role: 'system', content: params.systemPrompt },
      { role: 'user', content: params.userPrompt },
    ],
    temperature: params.temperature ?? 0.3,
    max_tokens: params.maxTokens ?? 1200,
  };
  if (params.jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Groq API error (${resp.status})${errText ? `: ${errText.slice(0, 180)}` : ''}`);
  }

  const json = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const content = json.choices?.[0]?.message?.content?.trim() ?? '';
  if (!content) {
    throw new Error('Groq API returned an empty response.');
  }
  return content;
}

function getSupabaseServerConfig() {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).trim();
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return {
    url,
    anonKey,
    key: serviceKey || anonKey,
    configured: Boolean(url && (serviceKey || anonKey)),
  };
}

async function callSupabaseRpc<T = unknown>(
  fnName: string,
  args: Record<string, unknown>
): Promise<{ data?: T; error?: string; notFound?: boolean }> {
  const sb = getSupabaseServerConfig();
  if (!sb.configured) {
    return { error: 'Supabase not configured', notFound: true };
  }
  try {
    const resp = await fetch(`${sb.url}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: sb.key,
        Authorization: `Bearer ${sb.key}`,
      },
      body: JSON.stringify(args),
    });
    if (!resp.ok) {
      const errBody = (await resp.json().catch(() => ({}))) as {
        message?: string;
        code?: string;
      };
      const msg = errBody.message || `Supabase error (${resp.status})`;
      const isMissingFn =
        resp.status === 404 ||
        errBody.code === 'PGRST202' ||
        msg.toLowerCase().includes('could not find the function');
      return { error: msg, notFound: isMissingFn };
    }
    const text = await resp.text();
    const data = text ? (JSON.parse(text) as T) : (undefined as T);
    return { data };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Supabase network error' };
  }
}

async function probeSupabaseStatus() {
  const sb = getSupabaseServerConfig();
  let schemaReady = false;
  let authSchemaReady = false;
  if (sb.configured) {
    try {
      const probe = await fetch(`${sb.url}/rest/v1/profiles?select=id&limit=1`, {
        headers: {
          apikey: sb.key,
          Authorization: `Bearer ${sb.key}`,
        },
      });
      schemaReady = probe.ok;
    } catch {
      schemaReady = false;
    }
    const rpcProbe = await callSupabaseRpc<boolean>('skillswap_auth_ready', {});
    authSchemaReady = Boolean(!rpcProbe.error && rpcProbe.data === true);
  }
  return { configured: sb.configured, schemaReady, authSchemaReady };
}

function mapDbProfileToClient(row: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(row.id),
    username: String(row.username ?? ''),
    displayName: String(row.display_name ?? row.displayName ?? row.username ?? ''),
    photoURL: String(row.photo_url ?? row.photoURL ?? ''),
    bio: String(row.bio ?? ''),
    languages: Array.isArray(row.languages) ? row.languages : [],
    locationLabel: String(row.location_label ?? row.locationLabel ?? ''),
    locationVisibility: String(row.location_visibility ?? row.locationVisibility ?? 'city'),
    distanceKm: typeof row.distance_km === 'number' ? row.distance_km : row.distanceKm,
    teachingSkills: Array.isArray(row.teaching_skills ?? row.teachingSkills)
      ? row.teaching_skills ?? row.teachingSkills
      : [],
    learningSkills: Array.isArray(row.learning_skills ?? row.learningSkills)
      ? row.learning_skills ?? row.learningSkills
      : [],
    availability: Array.isArray(row.availability) ? row.availability : [],
    availableNow: Boolean(row.available_now ?? row.availableNow),
    sessionFormats: Array.isArray(row.session_formats ?? row.sessionFormats)
      ? row.session_formats ?? row.sessionFormats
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
        : lastSeenByUser.get(String(row.id)),
    createdAt: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
  };
}

function mapDbWorkspaceToClient(raw: Record<string, unknown>): Record<string, unknown> {
  const mapList = (items: unknown, mapper: (r: Record<string, unknown>) => Record<string, unknown>) =>
    Array.isArray(items)
      ? items.map((item) => mapper(item as Record<string, unknown>))
      : [];

  return {
    activeUser: raw.activeUser
      ? mapDbProfileToClient(raw.activeUser as Record<string, unknown>)
      : null,
    profiles: mapList(raw.profiles, mapDbProfileToClient),
    trades: mapList(raw.trades, (t) => ({
      id: String(t.id),
      requesterId: String(t.requester_id),
      recipientId: String(t.recipient_id),
      requesterTeachSkill: String(t.requester_teach_skill),
      requesterLearnSkill: String(t.requester_learn_skill),
      recipientTeachSkill: String(t.recipient_teach_skill),
      recipientLearnSkill: String(t.recipient_learn_skill),
      goal: String(t.goal ?? ''),
      sessionCount: Number(t.session_count ?? 2),
      sessionMinutes: Number(t.session_minutes ?? 45),
      format: String(t.format ?? 'online'),
      status: String(t.status ?? 'pending'),
      completedSessions: Number(t.completed_sessions ?? 0),
      notes: String(t.notes ?? ''),
      createdAt: String(t.created_at),
      updatedAt: String(t.updated_at),
    })),
    conversations: mapList(raw.conversations, (c) => ({
      id: String(c.id),
      tradeId: String(c.trade_id),
      participantIds: Array.isArray(c.participant_ids) ? c.participant_ids : [],
      lastMessage: String(c.last_message ?? ''),
      lastMessageAt: String(c.last_message_at),
    })),
    messages: mapList(raw.messages, (m) => ({
      id: String(m.id),
      conversationId: String(m.conversation_id),
      senderId: String(m.sender_id),
      text: String(m.text),
      messageType: String(m.message_type ?? 'text'),
      sessionId: m.session_id ? String(m.session_id) : undefined,
      readBy: Array.isArray(m.read_by) ? m.read_by : [],
      createdAt: String(m.created_at),
    })),
    sessions: mapList(raw.sessions, (s) => ({
      id: String(s.id),
      tradeId: String(s.trade_id),
      participantIds: Array.isArray(s.participant_ids) ? s.participant_ids : [],
      proposedBy: String(s.proposed_by),
      startAt: String(s.start_at),
      timezone: String(s.timezone ?? 'UTC'),
      durationMinutes: Number(s.duration_minutes ?? 45),
      status: String(s.status ?? 'proposed'),
      meetingMode: String(s.meeting_mode ?? 'online'),
      notes: String(s.notes ?? ''),
      createdAt: String(s.created_at),
    })),
    reviews: mapList(raw.reviews, (r) => ({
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
    roadmaps: mapList(raw.roadmaps, (rm) => ({
      id: String(rm.id),
      userId: String(rm.user_id),
      tradeId: rm.trade_id ? String(rm.trade_id) : undefined,
      skillName: String(rm.skill_name),
      currentLevel: String(rm.current_level ?? 'Beginner'),
      targetGoal: String(rm.target_goal),
      hoursPerWeek: Number(rm.hours_per_week ?? 3),
      title: String(rm.title),
      durationWeeks: Number(rm.duration_weeks ?? 4),
      milestones: Array.isArray(rm.milestones) ? rm.milestones : [],
      firstSessionPlan: Array.isArray(rm.first_session_plan) ? rm.first_session_plan : [],
      disclaimer: String(rm.disclaimer ?? ''),
      source: 'ai',
      createdAt: String(rm.created_at),
      updatedAt: String(rm.updated_at),
    })),
    challenges: mapList(raw.challenges, (ch) => ({
      id: String(ch.id),
      title: String(ch.title),
      description: String(ch.description),
      skillTags: Array.isArray(ch.skill_tags) ? ch.skill_tags : [],
      startAt: String(ch.start_at),
      endAt: String(ch.end_at),
      badgeName: String(ch.badge_name),
      active: Boolean(ch.active),
    })),
    challengeEntries: mapList(raw.challengeEntries, (ce) => ({
      id: String(ce.id),
      challengeId: String(ce.challenge_id),
      userId: String(ce.user_id),
      submissionText: String(ce.submission_text),
      proofNotes: ce.proof_url ? String(ce.proof_url) : '',
      status: String(ce.status ?? 'verified'),
      createdAt: String(ce.created_at),
    })),
    bookmarks: Array.isArray(raw.bookmarks) ? raw.bookmarks.map(String) : [],
    blockedIds: Array.isArray(raw.blockedIds) ? raw.blockedIds.map(String) : [],
    reports: mapList(raw.reports, (rp) => ({
      id: String(rp.id),
      reporterId: String(rp.reporter_id),
      reportedUserId: String(rp.reported_user_id),
      reason: String(rp.reason),
      details: String(rp.details ?? ''),
      status: String(rp.status ?? 'open'),
      createdAt: String(rp.created_at),
    })),
    notifications: mapList(raw.notifications, (n) => ({
      id: String(n.id),
      userId: String(n.user_id),
      actorId: n.actor_id ? String(n.actor_id) : undefined,
      type: String(n.type ?? 'trade_request'),
      title: String(n.title ?? 'Activity'),
      body: String(n.body ?? ''),
      entityId: n.entity_id ? String(n.entity_id) : undefined,
      read: Boolean(n.is_read ?? n.read),
      createdAt: String(n.created_at),
    })),
  };
}

function buildLocalWorkspace(profileId: string) {
  const activeUser = localStore.profilesById.get(profileId) ?? null;
  return {
    activeUser,
    profiles: Array.from(localStore.profilesById.values()),
    trades: localStore.trades.filter(
      (t) => t.requesterId === profileId || t.recipientId === profileId
    ),
    conversations: localStore.conversations.filter(
      (c) => Array.isArray(c.participantIds) && c.participantIds.includes(profileId)
    ),
    messages: localStore.messages.filter((m) =>
      localStore.conversations.some(
        (c) =>
          c.id === m.conversationId &&
          Array.isArray(c.participantIds) &&
          c.participantIds.includes(profileId)
      )
    ),
    sessions: localStore.sessions.filter(
      (s) => Array.isArray(s.participantIds) && s.participantIds.includes(profileId)
    ),
    reviews: localStore.reviews,
    roadmaps: localStore.roadmaps.filter((rm) => rm.userId === profileId),
    challenges: localStore.challenges,
    challengeEntries: localStore.challengeEntries,
    bookmarks: localStore.bookmarksByUser.get(profileId) ?? [],
    blockedIds: localStore.blockedByUser.get(profileId) ?? [],
    reports: localStore.reports.filter((rp) => rp.reporterId === profileId),
    notifications: localStore.notifications
      .filter((n) => n.userId === profileId)
      .slice(0, 60),
  };
}

function createBlankLocalProfile(id: string, username: string, displayName: string) {
  return {
    id,
    username,
    displayName: displayName || username,
    photoURL: '',
    bio: '',
    languages: [],
    locationLabel: '',
    locationVisibility: 'city',
    teachingSkills: [],
    learningSkills: [],
    availability: [],
    availableNow: false,
    sessionFormats: ['online'],
    preferredStyle: '',
    learningGoals: '',
    ratingAvg: 0,
    ratingCount: 0,
    completedSwaps: 0,
    profileComplete: 25,
    isDemo: false,
    createdAt: new Date().toISOString(),
  };
}

interface AuthenticatedRequest extends Request {
  authSession?: SessionTokenPayload;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  req.authSession = payload;
  next();
}

function validateUsernameServer(raw: unknown): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (!/^[a-z0-9_.-]{3,24}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Username must be 3–24 characters using letters, numbers, underscores, dots, or hyphens.',
    };
  }
  return { valid: true, normalized };
}

function normalizeSecurityAnswerServer(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    const sb = getSupabaseServerConfig();
    const groqConfigured = Boolean(getGroqConfig());
    res.json({
      ok: true,
      supabaseConfigured: sb.configured,
      groqConfigured,
    });
  });

  // ---------------------------------------------------------------------------
  // Username + Password Authentication Routes (Zero email required / zero limit)
  // ---------------------------------------------------------------------------
  app.get('/api/auth/check-username', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const uCheck = validateUsernameServer(req.query.username);
    if (!uCheck.valid) {
      res.status(400).json({ available: false, username: uCheck.normalized, error: uCheck.error });
      return;
    }

    const sb = getSupabaseServerConfig();
    if (sb.configured) {
      const rpc = await callSupabaseRpc<boolean>('skillswap_check_username_available', {
        p_username: uCheck.normalized,
      });
      if (!rpc.error && typeof rpc.data === 'boolean') {
        res.json({ available: rpc.data, username: uCheck.normalized });
        return;
      }
      // Fallback: check profiles table directly if updated RPC hasn't been executed yet
      try {
        const probe = await fetch(
          `${sb.url}/rest/v1/profiles?username=ilike.${encodeURIComponent(uCheck.normalized)}&select=id&limit=1`,
          {
            headers: {
              apikey: sb.key,
              Authorization: `Bearer ${sb.key}`,
            },
          }
        );
        if (probe.ok) {
          const rows = (await probe.json().catch(() => [])) as Array<{ id: string }>;
          res.json({ available: rows.length === 0, username: uCheck.normalized });
          return;
        }
      } catch {
        // Fall through to local store check
      }
    }

    const available = !localStore.accountsByUsername.has(uCheck.normalized);
    res.json({ available, username: uCheck.normalized });
  });

  app.get('/api/auth/security-question', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a minute and try again.' });
      return;
    }

    const uCheck = validateUsernameServer(req.query.username);
    if (!uCheck.valid) {
      res.status(400).json({ error: uCheck.error });
      return;
    }

    const sbStatus = await probeSupabaseStatus();
    if (sbStatus.configured && sbStatus.authSchemaReady) {
      const rpc = await callSupabaseRpc<{
        found?: boolean;
        hasSecurityQuestion?: boolean;
        securityQuestion?: string | null;
      }>('skillswap_get_security_question', {
        p_username: uCheck.normalized,
      });

      if (!rpc.error && rpc.data) {
        res.json({
          found: Boolean(rpc.data.found),
          hasSecurityQuestion: Boolean(rpc.data.hasSecurityQuestion),
          securityQuestion: rpc.data.securityQuestion ?? null,
        });
        return;
      }
      if (rpc.notFound) {
        res.status(503).json({
          error: 'Password reset RPC is not installed in Supabase yet. Please run the updated supabase/schema.sql script.',
        });
        return;
      }
      res.status(400).json({ error: rpc.error || 'Could not look up security question.' });
      return;
    }

    const record = localStore.accountsByUsername.get(uCheck.normalized);
    if (!record) {
      res.json({ found: false, hasSecurityQuestion: false, securityQuestion: null });
      return;
    }
    res.json({
      found: true,
      hasSecurityQuestion: Boolean(record.securityQuestion && record.securityAnswerHash),
      securityQuestion: record.securityQuestion ?? null,
    });
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'Too many reset attempts. Please wait a minute.' });
      return;
    }

    const { username, securityAnswer, newPassword, confirmPassword } = req.body ?? {};
    const uCheck = validateUsernameServer(username);
    if (!uCheck.valid) {
      res.status(400).json({ error: uCheck.error });
      return;
    }

    const normAnswer = normalizeSecurityAnswerServer(securityAnswer);
    if (normAnswer.length < 2) {
      res.status(400).json({ error: 'Please enter your security question answer.' });
      return;
    }

    const pass1 = String(newPassword ?? '');
    const pass2 = String(confirmPassword ?? '');
    if (pass1.length < 6 || pass1.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
      return;
    }
    if (pass1 !== pass2) {
      res.status(400).json({ error: 'New password and confirm password do not match.' });
      return;
    }

    const sbStatus = await probeSupabaseStatus();
    if (sbStatus.configured && sbStatus.authSchemaReady) {
      const rpc = await callSupabaseRpc<{ ok?: boolean }>('skillswap_reset_password_with_security', {
        p_username: uCheck.normalized,
        p_security_answer: normAnswer,
        p_new_password: pass1,
      });

      if (rpc.notFound) {
        res.status(503).json({
          error: 'Password reset RPC is not installed in Supabase yet. Please run the updated supabase/schema.sql script.',
        });
        return;
      }
      if (rpc.error) {
        res.status(400).json({ error: rpc.error });
        return;
      }
      res.json({ ok: true });
      return;
    }

    const record = localStore.accountsByUsername.get(uCheck.normalized);
    if (!record) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (!record.securityQuestion || !record.securityAnswerHash) {
      res.status(400).json({ error: 'This account does not have a security question configured.' });
      return;
    }
    if (!verifyPasswordScrypt(normAnswer, record.securityAnswerHash)) {
      res.status(401).json({ error: 'Incorrect security answer. Please try again.' });
      return;
    }

    record.passwordHash = hashPasswordScrypt(pass1);
    res.json({ ok: true });
  });

  app.post('/api/auth/signup', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a minute and try again.' });
      return;
    }

    const {
      username,
      password,
      confirmPassword,
      displayName,
      securityQuestion,
      securityAnswer,
    } = req.body ?? {};
    const uCheck = validateUsernameServer(username);
    if (!uCheck.valid) {
      res.status(400).json({ error: uCheck.error });
      return;
    }
    const pass1 = String(password ?? '');
    const pass2 = String(confirmPassword ?? '');
    if (pass1.length < 6 || pass1.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }
    if (pass1 !== pass2) {
      res.status(400).json({ error: 'Password 1 and Confirm Password (Password 2) do not match.' });
      return;
    }
    const cleanDisplay = String(displayName ?? '').trim().slice(0, 50) || uCheck.normalized;
    const cleanQuestion = String(securityQuestion ?? '').trim().slice(0, 160);
    const normAnswer = normalizeSecurityAnswerServer(securityAnswer);

    const sbStatus = await probeSupabaseStatus();
    if (sbStatus.configured && sbStatus.authSchemaReady) {
      let rpc = await callSupabaseRpc<{
        session_token: string;
        profile: Record<string, unknown>;
      }>('skillswap_register_user', {
        p_username: uCheck.normalized,
        p_password: pass1,
        p_display_name: cleanDisplay,
        p_security_question: cleanQuestion || null,
        p_security_answer: normAnswer.length >= 2 ? normAnswer : null,
      });

      if (rpc.notFound) {
        rpc = await callSupabaseRpc<{
          session_token: string;
          profile: Record<string, unknown>;
        }>('skillswap_register_user', {
          p_username: uCheck.normalized,
          p_password: pass1,
          p_display_name: cleanDisplay,
        });
      }

      if (rpc.error || !rpc.data) {
        res.status(400).json({ error: rpc.error || 'Could not create account.' });
        return;
      }

      const profile = mapDbProfileToClient(rpc.data.profile);
      const token = signSessionToken({
        profileId: String(profile.id),
        username: uCheck.normalized,
        sbToken: rpc.data.session_token,
        mode: 'supabase',
        exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
      });

      const wsRpc = await callSupabaseRpc<Record<string, unknown>>('skillswap_fetch_workspace', {
        p_session_token: rpc.data.session_token,
      });
      const workspace = wsRpc.data ? mapDbWorkspaceToClient(wsRpc.data) : { activeUser: profile };

      res.status(201).json({
        token,
        profile,
        workspace,
        storageMode: 'supabase',
      });
      return;
    }

    // Local server fallback (when Supabase is unconfigured or updated SQL hasn't been executed yet)
    if (localStore.accountsByUsername.has(uCheck.normalized)) {
      res.status(409).json({ error: `Username "${uCheck.normalized}" is already taken.` });
      return;
    }
    const profileId = crypto.randomUUID();
    const profile = createBlankLocalProfile(profileId, uCheck.normalized, cleanDisplay);
    localStore.accountsByUsername.set(uCheck.normalized, {
      id: profileId,
      username: uCheck.normalized,
      passwordHash: hashPasswordScrypt(pass1),
      securityQuestion: cleanQuestion || undefined,
      securityAnswerHash: normAnswer.length >= 2 ? hashPasswordScrypt(normAnswer) : undefined,
      profile,
    });
    localStore.profilesById.set(profileId, profile);

    const token = signSessionToken({
      profileId,
      username: uCheck.normalized,
      mode: 'local',
      exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    });

    res.status(201).json({
      token,
      profile,
      workspace: buildLocalWorkspace(profileId),
      storageMode: 'local-server',
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }

    const { username, password } = req.body ?? {};
    const uCheck = validateUsernameServer(username);
    const pass = String(password ?? '');
    if (!uCheck.valid || !pass) {
      res.status(400).json({ error: 'Please enter a valid username and password.' });
      return;
    }

    const sbStatus = await probeSupabaseStatus();
    if (sbStatus.configured && sbStatus.authSchemaReady) {
      const rpc = await callSupabaseRpc<{
        session_token: string;
        profile: Record<string, unknown>;
      }>('skillswap_login_user', {
        p_username: uCheck.normalized,
        p_password: pass,
      });

      if (rpc.error || !rpc.data) {
        res.status(401).json({ error: rpc.error || 'Invalid username or password.' });
        return;
      }

      const profile = mapDbProfileToClient(rpc.data.profile);
      const token = signSessionToken({
        profileId: String(profile.id),
        username: uCheck.normalized,
        sbToken: rpc.data.session_token,
        mode: 'supabase',
        exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
      });

      const wsRpc = await callSupabaseRpc<Record<string, unknown>>('skillswap_fetch_workspace', {
        p_session_token: rpc.data.session_token,
      });
      const workspace = wsRpc.data ? mapDbWorkspaceToClient(wsRpc.data) : { activeUser: profile };

      res.json({
        token,
        profile,
        workspace,
        storageMode: 'supabase',
      });
      return;
    }

    const record = localStore.accountsByUsername.get(uCheck.normalized);
    if (!record || !verifyPasswordScrypt(pass, record.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = signSessionToken({
      profileId: record.id,
      username: record.username,
      mode: 'local',
      exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    });

    res.json({
      token,
      profile: localStore.profilesById.get(record.id) ?? record.profile,
      workspace: buildLocalWorkspace(record.id),
      storageMode: 'local-server',
    });
  });

  app.post('/api/auth/logout', requireAuth, async (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const uid = req.authSession?.profileId;
    if (uid) {
      const now = new Date().toISOString();
      lastSeenByUser.set(uid, now);
      broadcastWsEvent('presence:update', { userId: uid, isOnline: false, lastSeenAt: now }, 'all', uid);
    }
    if (req.authSession?.mode === 'supabase' && req.authSession.sbToken) {
      await callSupabaseRpc('skillswap_logout_user', {
        p_session_token: req.authSession.sbToken,
      });
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Authenticated Workspace Sync Routes
  // ---------------------------------------------------------------------------
  app.get('/api/workspace', requireAuth, async (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = req.authSession!;
    if (session.mode === 'supabase' && session.sbToken) {
      const wsRpc = await callSupabaseRpc<Record<string, unknown>>('skillswap_fetch_workspace', {
        p_session_token: session.sbToken,
      });
      if (wsRpc.error || !wsRpc.data) {
        res.status(401).json({ error: wsRpc.error || 'Session expired.' });
        return;
      }
      res.json({ workspace: mapDbWorkspaceToClient(wsRpc.data), storageMode: 'supabase' });
      return;
    }
    res.json({
      workspace: buildLocalWorkspace(session.profileId),
      storageMode: 'local-server',
    });
  });

  app.post('/api/workspace/sync', requireAuth, async (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = req.authSession!;
    const { action, payload } = req.body ?? {};
    if (!action || typeof action !== 'string') {
      res.status(400).json({ error: 'Sync action is required.' });
      return;
    }

    if (session.mode === 'supabase' && session.sbToken) {
      const rpcMap: Record<string, { fn: string; args: Record<string, unknown> }> = {
        saveProfile: {
          fn: 'skillswap_save_profile',
          args: { p_session_token: session.sbToken, p_profile: payload },
        },
        saveTrade: {
          fn: 'skillswap_save_trade',
          args: { p_session_token: session.sbToken, p_trade: payload },
        },
        saveConversation: {
          fn: 'skillswap_save_conversation',
          args: { p_session_token: session.sbToken, p_conv: payload },
        },
        insertMessage: {
          fn: 'skillswap_insert_message',
          args: { p_session_token: session.sbToken, p_msg: payload },
        },
        markConversationRead: {
          fn: 'skillswap_mark_conversation_read',
          args: {
            p_session_token: session.sbToken,
            p_conversation_id: payload?.conversationId,
          },
        },
        saveSession: {
          fn: 'skillswap_save_session',
          args: { p_session_token: session.sbToken, p_session: payload },
        },
        insertReview: {
          fn: 'skillswap_insert_review',
          args: { p_session_token: session.sbToken, p_review: payload },
        },
        saveRoadmap: {
          fn: 'skillswap_save_roadmap',
          args: { p_session_token: session.sbToken, p_roadmap: payload },
        },
        toggleBookmark: {
          fn: 'skillswap_toggle_bookmark',
          args: {
            p_session_token: session.sbToken,
            p_target_user_id: payload?.targetUserId,
            p_bookmarked: Boolean(payload?.isBookmarked),
          },
        },
        insertChallenge: {
          fn: 'skillswap_insert_challenge',
          args: { p_session_token: session.sbToken, p_challenge: payload },
        },
        upsertChallengeEntry: {
          fn: 'skillswap_upsert_challenge_entry',
          args: { p_session_token: session.sbToken, p_entry: payload },
        },
        insertReport: {
          fn: 'skillswap_insert_report',
          args: { p_session_token: session.sbToken, p_report: payload },
        },
        toggleBlock: {
          fn: 'skillswap_toggle_block',
          args: {
            p_session_token: session.sbToken,
            p_target_user_id: payload?.targetUserId,
          },
        },
        insertNotification: {
          fn: 'skillswap_insert_notification',
          args: { p_session_token: session.sbToken, p_notif: payload },
        },
        markNotificationsRead: {
          fn: 'skillswap_mark_notifications_read',
          args: {
            p_session_token: session.sbToken,
            p_notification_id: payload?.notificationId ?? null,
          },
        },
      };

      const target = rpcMap[action];
      if (!target) {
        res.status(400).json({ error: 'Unknown sync action.' });
        return;
      }
      const rpcRes = await callSupabaseRpc(target.fn, target.args);
      if (rpcRes.error) {
        const isOptionalNewRpc =
          rpcRes.notFound &&
          (action === 'markConversationRead' ||
            action === 'insertNotification' ||
            action === 'markNotificationsRead');
        if (isOptionalNewRpc) {
          emitSyncBroadcast(action, payload, session.profileId);
          res.json({ ok: true, schemaPending: true });
          return;
        }
        res.status(400).json({ error: rpcRes.error });
        return;
      }

      emitSyncBroadcast(action, payload, session.profileId);
      res.json({ ok: true });
      return;
    }

    // Local server store updates (ownership enforced by session.profileId)
    const uid = session.profileId;
    switch (action) {
      case 'saveProfile': {
        const existing = localStore.profilesById.get(uid) ?? {};
        const merged = { ...existing, ...(payload as Record<string, unknown>), id: uid };
        localStore.profilesById.set(uid, merged);
        break;
      }
      case 'saveTrade': {
        const t = payload as Record<string, unknown>;
        if (t.requesterId !== uid && t.recipientId !== uid) {
          res.status(403).json({ error: 'Forbidden.' });
          return;
        }
        const idx = localStore.trades.findIndex((item) => item.id === t.id);
        const prevStatus = idx >= 0 ? String(localStore.trades[idx].status ?? '') : '';
        if (idx >= 0) localStore.trades[idx] = t;
        else localStore.trades.unshift(t);
        if (t.status === 'completed' && prevStatus !== 'completed') {
          for (const participantId of [String(t.requesterId), String(t.recipientId)]) {
            const prof = localStore.profilesById.get(participantId);
            if (prof) {
              localStore.profilesById.set(participantId, {
                ...prof,
                completedSwaps: Number(prof.completedSwaps ?? 0) + 1,
              });
            }
          }
        }
        break;
      }
      case 'saveConversation': {
        const c = payload as Record<string, unknown>;
        const idx = localStore.conversations.findIndex((item) => item.id === c.id);
        if (idx >= 0) localStore.conversations[idx] = c;
        else localStore.conversations.unshift(c);
        break;
      }
      case 'insertMessage': {
        const m = payload as Record<string, unknown>;
        if (m.senderId !== uid) {
          res.status(403).json({ error: 'Forbidden.' });
          return;
        }
        if (!localStore.messages.some((existing) => existing.id === m.id)) {
          localStore.messages.push(m);
        }
        break;
      }
      case 'markConversationRead': {
        const convId = String(payload?.conversationId ?? '');
        const conv = localStore.conversations.find((c) => c.id === convId);
        if (!conv || !Array.isArray(conv.participantIds) || !conv.participantIds.includes(uid)) {
          res.status(403).json({ error: 'Forbidden.' });
          return;
        }
        localStore.messages = localStore.messages.map((m) => {
          if (m.conversationId !== convId || m.senderId === uid) return m;
          const readBy = Array.isArray(m.readBy) ? m.readBy.map(String) : [];
          if (readBy.includes(uid)) return m;
          return { ...m, readBy: [...readBy, uid] };
        });
        localStore.notifications = localStore.notifications.map((n) =>
          n.userId === uid && n.type === 'message' && n.entityId === convId
            ? { ...n, read: true }
            : n
        );
        const participants = Array.isArray(conv.participantIds)
          ? conv.participantIds.map(String)
          : [];
        broadcastWsEvent('messages:read', { conversationId: convId, readerId: uid }, participants, uid);
        res.json({ ok: true });
        return;
      }
      case 'saveSession': {
        const s = payload as Record<string, unknown>;
        const idx = localStore.sessions.findIndex((item) => item.id === s.id);
        const prevStatus = idx >= 0 ? String(localStore.sessions[idx].status ?? '') : '';
        if (idx >= 0) localStore.sessions[idx] = s;
        else localStore.sessions.unshift(s);
        if (s.status === 'completed' && prevStatus !== 'completed') {
          localStore.trades = localStore.trades.map((tr) =>
            tr.id === s.tradeId
              ? {
                  ...tr,
                  completedSessions: Math.min(
                    Number(tr.sessionCount ?? 2),
                    Number(tr.completedSessions ?? 0) + 1
                  ),
                  updatedAt: new Date().toISOString(),
                }
              : tr
          );
        }
        break;
      }
      case 'insertReview': {
        const r = payload as Record<string, unknown>;
        if (r.reviewerId !== uid) {
          res.status(403).json({ error: 'Forbidden.' });
          return;
        }
        localStore.reviews.unshift(r);
        const revieweeId = String(r.revieweeId ?? '');
        const revieweeProf = localStore.profilesById.get(revieweeId);
        if (revieweeProf) {
          const allForUser = localStore.reviews.filter((item) => item.revieweeId === revieweeId);
          const avg =
            allForUser.reduce((sum, item) => sum + Number(item.rating ?? 0), 0) /
            Math.max(1, allForUser.length);
          localStore.profilesById.set(revieweeId, {
            ...revieweeProf,
            ratingAvg: Number(avg.toFixed(2)),
            ratingCount: allForUser.length,
          });
        }
        break;
      }
      case 'saveRoadmap': {
        const rm: Record<string, unknown> = { ...(payload as Record<string, unknown>), userId: uid };
        const idx = localStore.roadmaps.findIndex((item) => item.id === rm.id);
        if (idx >= 0) localStore.roadmaps[idx] = rm;
        else localStore.roadmaps.unshift(rm);
        break;
      }
      case 'toggleBookmark': {
        const targetId = String(payload?.targetUserId ?? '');
        const current = localStore.bookmarksByUser.get(uid) ?? [];
        const next = payload?.isBookmarked
          ? Array.from(new Set([...current, targetId]))
          : current.filter((id) => id !== targetId);
        localStore.bookmarksByUser.set(uid, next);
        break;
      }
      case 'insertChallenge': {
        localStore.challenges.unshift(payload as Record<string, unknown>);
        break;
      }
      case 'upsertChallengeEntry': {
        const ce: Record<string, unknown> = { ...(payload as Record<string, unknown>), userId: uid };
        localStore.challengeEntries = [
          ce,
          ...localStore.challengeEntries.filter(
            (e) => !(e.challengeId === ce.challengeId && e.userId === uid)
          ),
        ];
        break;
      }
      case 'insertReport': {
        localStore.reports.unshift({ ...(payload as Record<string, unknown>), reporterId: uid });
        break;
      }
      case 'toggleBlock': {
        const targetId = String(payload?.targetUserId ?? '');
        const current = localStore.blockedByUser.get(uid) ?? [];
        const next = current.includes(targetId)
          ? current.filter((id) => id !== targetId)
          : [...current, targetId];
        localStore.blockedByUser.set(uid, next);
        break;
      }
      case 'insertNotification': {
        const rawNotif = (payload ?? {}) as Record<string, unknown>;
        const n: Record<string, unknown> = {
          ...rawNotif,
          actorId: rawNotif.actorId ?? uid,
        };
        if (!localStore.notifications.some((item) => item.id === n.id)) {
          localStore.notifications.unshift(n);
        }
        break;
      }
      case 'markNotificationsRead': {
        const nid = payload?.notificationId ? String(payload.notificationId) : null;
        localStore.notifications = localStore.notifications.map((n) => {
          if (n.userId !== uid) return n;
          if (!nid || n.id === nid) return { ...n, read: true };
          return n;
        });
        break;
      }
      default:
        res.status(400).json({ error: 'Unknown sync action.' });
        return;
    }

    emitSyncBroadcast(action, payload, uid);
    res.json({ ok: true });
  });

  function emitSyncBroadcast(action: string, payload: unknown, senderUid: string) {
    const obj = (payload ?? {}) as Record<string, unknown>;
    switch (action) {
      case 'saveProfile':
        broadcastWsEvent('profile:updated', obj, 'all', senderUid);
        break;
      case 'saveTrade':
        broadcastWsEvent(
          'trade:updated',
          obj,
          [String(obj.requesterId ?? ''), String(obj.recipientId ?? '')],
          senderUid
        );
        break;
      case 'saveConversation':
        broadcastWsEvent(
          'conversation:updated',
          obj,
          Array.isArray(obj.participantIds) ? obj.participantIds.map(String) : [],
          senderUid
        );
        break;
      case 'insertMessage': {
        const convId = String(obj.conversationId ?? '');
        const recipientIds = Array.isArray(obj.recipientIds)
          ? obj.recipientIds.map(String)
          : localStore.conversations
              .find((c) => c.id === convId)
              ?.participantIds?.toString()
              .split(',') ?? [];
        const convParticipants = localStore.conversations.find((c) => c.id === convId)
          ?.participantIds;
        const targets = Array.isArray(convParticipants)
          ? convParticipants.map(String)
          : recipientIds;
        if (targets.length > 0) {
          broadcastWsEvent('message:created', obj, targets, senderUid);
        } else {
          broadcastWsEvent('message:created', obj, 'all', senderUid);
        }
        break;
      }
      case 'markConversationRead': {
        const convId = String(obj.conversationId ?? '');
        const recipientIds = Array.isArray(obj.participantIds)
          ? obj.participantIds.map(String)
          : [];
        broadcastWsEvent(
          'messages:read',
          { conversationId: convId, readerId: senderUid },
          recipientIds.length > 0 ? recipientIds : 'all',
          senderUid
        );
        break;
      }
      case 'saveSession':
        broadcastWsEvent(
          'session:updated',
          obj,
          Array.isArray(obj.participantIds) ? obj.participantIds.map(String) : [],
          senderUid
        );
        break;
      case 'insertReview':
        broadcastWsEvent('review:created', obj, 'all', senderUid);
        break;
      case 'insertNotification':
        broadcastWsEvent('notification:new', obj, [String(obj.userId ?? '')], senderUid);
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------------------
  // Server-Side Groq AI Routes
  // ---------------------------------------------------------------------------
  app.post('/api/ai/match-explain', async (req, res) => {
    if (!getGroqConfig()) {
      res.json({ fallback: true, error: 'GROQ_API_KEY is not configured.' });
      return;
    }

    const { currentUser, candidate } = req.body ?? {};
    if (!currentUser || !candidate) {
      res.status(400).json({ error: 'Both currentUser and candidate profiles are required.' });
      return;
    }

    const prompt = `Compare two user profiles and explain whether a reciprocal skill exchange may be useful.
Do not invent skills, availability, experience or ratings. If reciprocal fit is missing, say so clearly.

Return strict JSON matching this schema:
{
  "matchStrength": "strong" | "possible" | "weak",
  "sharedLearningFit": string[],
  "reciprocalFit": string[],
  "availabilityFit": "overlap" | "unknown" | "mismatch",
  "reasons": string[],
  "questionsToConfirm": string[]
}

Current User: ${JSON.stringify({
      name: currentUser.displayName,
      teaches: currentUser.teachingSkills,
      wants: currentUser.learningSkills,
      availability: currentUser.availability,
      languages: currentUser.languages,
      formats: currentUser.sessionFormats,
    })}

Candidate: ${JSON.stringify({
      name: candidate.displayName,
      teaches: candidate.teachingSkills,
      wants: candidate.learningSkills,
      availability: candidate.availability,
      languages: candidate.languages,
      formats: candidate.sessionFormats,
    })}`;

    try {
      const text = await callGroqChat({
        systemPrompt:
          "You are SkillSwap's matching assistant. Output valid JSON only with no markdown or commentary.",
        userPrompt: prompt,
        jsonMode: true,
        temperature: 0.2,
      });

      const parsed = JSON.parse(text);
      res.json({ data: parsed });
    } catch (err) {
      res.json({
        fallback: true,
        error: err instanceof Error ? err.message : 'AI match explanation failed.',
      });
    }
  });

  app.post('/api/ai/roadmap', async (req, res) => {
    if (!getGroqConfig()) {
      res.json({ fallback: true, error: 'GROQ_API_KEY is not configured.' });
      return;
    }

    const { skill, level, goal, hours } = req.body ?? {};
    if (!skill || !goal) {
      res.status(400).json({ error: 'Skill and target goal are required.' });
      return;
    }

    const prompt = `Create a practical beginner-friendly 4-week learning roadmap.
Input: skill=${String(skill)}, current level=${String(level || 'Beginner')}, target outcome=${String(goal)}, time per week=${String(hours || 3)} hours.
Use realistic steps, no paid-resource requirement, and keep the plan aligned to the user's time. Do not claim certification.

Return strict JSON matching this schema:
{
  "title": string,
  "durationWeeks": number,
  "milestones": [
    {
      "week": number,
      "title": string,
      "tasks": string[],
      "successCheck": string
    }
  ],
  "firstSessionPlan": string[],
  "disclaimer": string
}`;

    try {
      const text = await callGroqChat({
        systemPrompt:
          'You are SkillSwap curriculum planner. Output valid JSON only with no markdown fences.',
        userPrompt: prompt,
        jsonMode: true,
        temperature: 0.3,
        maxTokens: 1600,
      });

      const parsed = JSON.parse(text);
      res.json({ data: parsed });
    } catch (err) {
      res.json({
        fallback: true,
        error: err instanceof Error ? err.message : 'AI roadmap generation failed.',
      });
    }
  });

  app.post('/api/ai/bio', async (req, res) => {
    if (!getGroqConfig()) {
      res.json({ fallback: true, error: 'GROQ_API_KEY is not configured.' });
      return;
    }

    const { profileDetails } = req.body ?? {};
    if (!profileDetails) {
      res.status(400).json({ error: 'Profile details are required.' });
      return;
    }

    const prompt = `Rewrite the user's profile details into a friendly 2-3 sentence SkillSwap bio. Use only the supplied information. Do not invent qualifications, years of experience or achievements. Keep the tone welcoming and honest. Input: ${JSON.stringify(profileDetails)}`;

    try {
      const bio = await callGroqChat({
        systemPrompt:
          'Return plain text only (2-3 concise sentences, no quotes or markdown). Never invent credentials.',
        userPrompt: prompt,
        jsonMode: false,
        temperature: 0.4,
        maxTokens: 300,
      });

      res.json({ bio: bio.replace(/^["']|["']$/g, '').trim() });
    } catch (err) {
      res.json({
        fallback: true,
        error: err instanceof Error ? err.message : 'AI bio generation failed.',
      });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    // Serve a WebSocket-free /@vite/client shim in dev middleware mode because HMR
    // is disabled behind the Cloud Run proxy and Vite 8's default client still
    // attempts a wss://...:24678 connection that fails with "WebSocket closed without opened."
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll(\`link[rel="stylesheet"][data-vite-dev-id="\${CSS.escape(id)}"]\`).forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
      } else {
        res.status(404).send('Production build not found.');
      }
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const reqUrl = new URL(req.url ?? '/', 'http://localhost');
    if (reqUrl.pathname !== '/ws') {
      socket.destroy();
      return;
    }
    const token = (reqUrl.searchParams.get('token') ?? '').trim();
    const verified = verifySessionToken(token);
    if (!verified) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      registerWsClient(verified.profileId, ws);
      ws.send(JSON.stringify({ type: 'ws:connected', payload: { userId: verified.profileId } }));
      ws.send(
        JSON.stringify({
          type: 'presence:snapshot',
          payload: {
            onlineUserIds: Array.from(wsClientsByUser.keys()),
            lastSeenByUser: Object.fromEntries(lastSeenByUser.entries()),
          },
        })
      );

      const heartbeat = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.ping();
        }
      }, 25_000);

      ws.on('message', (raw) => {
        try {
          const parsed = JSON.parse(String(raw)) as {
            type?: string;
            payload?: { conversationId?: string; isTyping?: boolean };
            targetUserIds?: string[];
          };
          if (parsed?.type === 'typing:update' && parsed.payload?.conversationId) {
            const targetIds = Array.isArray(parsed.targetUserIds)
              ? parsed.targetUserIds.map(String).filter(Boolean)
              : [];
            if (targetIds.length > 0) {
              broadcastWsEvent(
                'typing:update',
                {
                  conversationId: String(parsed.payload.conversationId),
                  userId: verified.profileId,
                  isTyping: Boolean(parsed.payload.isTyping),
                },
                targetIds,
                verified.profileId
              );
            }
          }
        } catch {
          // Ignore malformed WS client frames
        }
      });

      ws.on('close', () => {
        clearInterval(heartbeat);
        unregisterWsClient(verified.profileId, ws);
      });

      ws.on('error', () => {
        clearInterval(heartbeat);
        unregisterWsClient(verified.profileId, ws);
      });
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SkillSwap server listening on http://localhost:${PORT}`);
  });
}

startServer();
