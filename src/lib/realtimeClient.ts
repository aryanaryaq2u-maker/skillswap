import type { RealtimeChannel } from '@supabase/supabase-js';
import { getDirectSupabaseClient } from './supabaseService';

export type RealtimeEventType =
  | 'trade:updated'
  | 'conversation:updated'
  | 'message:created'
  | 'messages:read'
  | 'session:updated'
  | 'profile:updated'
  | 'review:created'
  | 'notification:new';

export interface RealtimeMessageEnvelope {
  type: RealtimeEventType | 'ws:connected';
  payload: unknown;
  targetUserIds?: string[] | 'all';
  senderId?: string;
}

interface RealtimeCallbacks {
  userId: string;
  token: string;
  onEvent: (event: RealtimeMessageEnvelope) => void;
  onReconnected?: () => void;
}

let activeWs: WebSocket | null = null;
let activeChannel: RealtimeChannel | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let wsDisabledByHost = false;
let currentSessionKey = '';

export function disconnectRealtime() {
  currentSessionKey = '';
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (activeWs) {
    try {
      activeWs.onclose = null;
      activeWs.close();
    } catch {
      // Ignore close errors
    }
    activeWs = null;
  }
  if (activeChannel) {
    const sb = getDirectSupabaseClient();
    if (sb) {
      sb.removeChannel(activeChannel).catch(() => {});
    }
    activeChannel = null;
  }
}

export function connectRealtime({
  userId,
  token,
  onEvent,
  onReconnected,
}: RealtimeCallbacks): () => void {
  const sessionKey = `${userId}:${token.slice(0, 12)}`;
  if (currentSessionKey === sessionKey && (activeWs || activeChannel)) {
    return disconnectRealtime;
  }

  disconnectRealtime();
  currentSessionKey = sessionKey;
  wsDisabledByHost = false;

  let disposed = false;
  let retryAttempt = 0;
  let hasOpenedOnce = false;

  const shouldDeliverToUser = (env: RealtimeMessageEnvelope) => {
    if (env.senderId && env.senderId === userId) return false;
    if (!env.targetUserIds || env.targetUserIds === 'all') return true;
    return env.targetUserIds.includes(userId);
  };

  // 1. Primary Express /ws WebSocket transport
  const openWebSocket = () => {
    if (disposed || wsDisabledByHost || typeof window === 'undefined') return;
    // Direct supabase-only sessions use non-HMAC random hex tokens that /ws cannot verify via SESSION_SECRET;
    // only connect /ws when using an HMAC server session token (contains ".")
    if (!token.includes('.')) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
    try {
      const ws = new WebSocket(wsUrl);
      activeWs = ws;

      ws.onopen = () => {
        const reconnecting = hasOpenedOnce;
        hasOpenedOnce = true;
        retryAttempt = 0;
        if (reconnecting && onReconnected) {
          onReconnected();
        }
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(String(evt.data)) as RealtimeMessageEnvelope;
          if (parsed && parsed.type && parsed.type !== 'ws:connected') {
            onEvent(parsed);
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };

      ws.onclose = (evt) => {
        if (disposed) return;
        activeWs = null;
        if (evt.code === 1008 || evt.code === 4001) {
          wsDisabledByHost = true;
          return;
        }
        // If initial handshake never succeeded on static host after 2 attempts, stop retrying /ws and rely on Supabase Realtime
        if (!hasOpenedOnce && retryAttempt >= 2) {
          wsDisabledByHost = true;
          return;
        }
        const delayMs = Math.min(30_000, 1000 * 2 ** retryAttempt);
        retryAttempt += 1;
        reconnectTimer = setTimeout(openWebSocket, delayMs);
      };

      ws.onerror = () => {
        // Error handled by onclose
      };
    } catch {
      wsDisabledByHost = true;
    }
  };

  openWebSocket();

  // 2. Supabase Realtime WebSocket Broadcast Channel (works on both Node server & static deployments)
  const sb = getDirectSupabaseClient();
  if (sb) {
    const channel = sb.channel('skillswap-live', {
      config: {
        broadcast: { self: false },
      },
    });
    channel
      .on('broadcast', { event: 'skillswap_event' }, ({ payload }) => {
        const env = payload as RealtimeMessageEnvelope | undefined;
        if (!env || !env.type) return;
        if (shouldDeliverToUser(env)) {
          onEvent(env);
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && hasOpenedOnce && onReconnected) {
          onReconnected();
        }
      });
    activeChannel = channel;
  }

  return () => {
    disposed = true;
    disconnectRealtime();
  };
}

export async function emitRealtimeBroadcast(envelope: RealtimeMessageEnvelope): Promise<void> {
  if (!activeChannel) return;
  try {
    await activeChannel.send({
      type: 'broadcast',
      event: 'skillswap_event',
      payload: envelope,
    });
  } catch {
    // Non-fatal; database persistence & local /ws still handle delivery
  }
}
