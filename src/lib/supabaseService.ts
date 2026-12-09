import type {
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
  };
  storageMode?: 'supabase' | 'local-server';
  error?: string;
}

let inMemoryBearerToken: string | null = null;

export function setAuthBearerToken(token: string | null) {
  inMemoryBearerToken = token;
}

export function getAuthBearerToken(): string | null {
  return inMemoryBearerToken;
}

export async function apiSignupWithUsername(input: {
  username: string;
  password: string;
  confirmPassword: string;
  displayName?: string;
}): Promise<AuthResponsePayload> {
  try {
    const resp = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const json = (await resp.json().catch(() => ({}))) as Partial<AuthResponsePayload> & {
      error?: string;
    };
    if (!resp.ok || !json.token || !json.profile) {
      return {
        token: '',
        profile: {} as UserProfile,
        error:
          json.error ||
          (resp.status === 404
            ? 'Authentication service unavailable (404). Please refresh or restart the server.'
            : `Could not create account (${resp.status}).`),
      };
    }
    return json as AuthResponsePayload;
  } catch {
    return {
      token: '',
      profile: {} as UserProfile,
      error: 'Unable to reach the server. Please check your connection and try again.',
    };
  }
}

export async function apiLoginWithUsername(input: {
  username: string;
  password: string;
}): Promise<AuthResponsePayload> {
  try {
    const resp = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const json = (await resp.json().catch(() => ({}))) as Partial<AuthResponsePayload> & {
      error?: string;
    };
    if (!resp.ok || !json.token || !json.profile) {
      return {
        token: '',
        profile: {} as UserProfile,
        error:
          json.error ||
          (resp.status === 404
            ? 'Authentication service unavailable (404). Please refresh or restart the server.'
            : 'Invalid username or password.'),
      };
    }
    return json as AuthResponsePayload;
  } catch {
    return {
      token: '',
      profile: {} as UserProfile,
      error: 'Unable to reach the server. Please check your connection and try again.',
    };
  }
}

export async function apiLogoutSession(): Promise<void> {
  const token = inMemoryBearerToken;
  inMemoryBearerToken = null;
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

export async function syncWorkspaceAction(
  action: string,
  payload: unknown
): Promise<{ error?: string }> {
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
    if (!resp.ok) {
      const err = (await resp.json().catch(() => ({}))) as { error?: string };
      return { error: err.error || 'Sync failed' };
    }
    return {};
  } catch {
    return { error: 'Network sync error' };
  }
}
