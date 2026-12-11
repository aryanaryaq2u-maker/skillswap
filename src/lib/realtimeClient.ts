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
  | 'notification:new'
  | 'presence:snapshot'
  | 'presence:update'
  | 'typing:update';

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
  onConnectionChange?: (connected: boolean) => void;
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
    activeChannel.untrack().catch(() => {});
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
  onConnectionChange,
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
  let wsOpen = false;
  let channelOpen = false;

  const notifyConnection = () => {
    onConnectionChange?.(wsOpen || channelOpen);
  };

  const shouldDeliverToUser = (env: RealtimeMessageEnvelope) => {
    if (env.senderId && env.senderId === userId) return false;
    if (!env.targetUserIds || env.targetUserIds === 'all') return true;
    return env.targetUserIds.includes(userId);
  };

  // 1. Primary Express /ws WebSocket transport
  const openWebSocket = () => {
    if (disposed || wsDisabledByHost || typeof window === 'undefined') return;
    if (!token.includes('.')) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
    try {
      const ws = new WebSocket(wsUrl);
      activeWs = ws;

      ws.onopen = () => {
        const reconnecting = hasOpenedOnce;
        hasOpenedOnce = true;
        wsOpen = true;
        retryAttempt = 0;
        notifyConnection();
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
        wsOpen = false;
        notifyConnection();
        if (disposed) return;
        activeWs = null;
        if (evt.code === 1008 || evt.code === 4001) {
          wsDisabledByHost = true;
          return;
        }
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

  // 2. Supabase Realtime WebSocket Broadcast + Presence Channel
  const sb = getDirectSupabaseClient();
  if (sb) {
    const channel = sb.channel('skillswap-live', {
      config: {
        broadcast: { self: false },
        presence: { key: userId },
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
      .on('presence', { event: 'sync' }, () => {
        const stateMap = channel.presenceState<{ userId?: string; onlineAt?: string }>();
        const onlineUserIds = Object.keys(stateMap);
        onEvent({
          type: 'presence:snapshot',
          payload: { onlineUserIds },
        });
      })
      .on('presence', { event: 'join' }, ({ key }) => {
        if (!key) return;
        onEvent({
          type: 'presence:update',
          payload: { userId: key, isOnline: true, lastSeenAt: new Date().toISOString() },
        });
      })
      .on('presence', { event: 'leave' }, ({ key }) => {
        if (!key) return;
        onEvent({
          type: 'presence:update',
          payload: { userId: key, isOnline: false, lastSeenAt: new Date().toISOString() },
        });
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          channelOpen = true;
          notifyConnection();
          try {
            await channel.track({ userId, onlineAt: new Date().toISOString() });
          } catch {
            // Presence tracking optional
          }
          if (hasOpenedOnce && onReconnected) {
            onReconnected();
          }
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          channelOpen = false;
          notifyConnection();
        }
      });
    activeChannel = channel;
  }

  return () => {
    disposed = true;
    wsOpen = false;
    channelOpen = false;
    notifyConnection();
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

export function emitTypingStatus(input: {
  conversationId: string;
  userId: string;
  targetUserIds: string[];
  isTyping: boolean;
}): void {
  if (!input.conversationId || !input.userId || input.targetUserIds.length === 0) return;

  const payload = {
    conversationId: input.conversationId,
    userId: input.userId,
    isTyping: input.isTyping,
  };

  if (activeWs && activeWs.readyState === WebSocket.OPEN) {
    try {
      activeWs.send(
        JSON.stringify({
          type: 'typing:update',
          payload,
          targetUserIds: input.targetUserIds,
        })
      );
    } catch {
      // Ignore WS send error
    }
  }

  emitRealtimeBroadcast({
    type: 'typing:update',
    payload,
    targetUserIds: input.targetUserIds,
    senderId: input.userId,
  }).catch(() => {});
}
