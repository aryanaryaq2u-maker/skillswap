import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createBlankUserProfile } from '../data/seedData';
import {
  connectRealtime,
  disconnectRealtime,
  emitRealtimeBroadcast,
  emitTypingStatus,
  type RealtimeMessageEnvelope,
} from '../lib/realtimeClient';
import {
  apiLoginWithUsername,
  apiLogoutSession,
  apiRefreshWorkspace,
  apiRestoreSession,
  apiSignupWithUsername,
  hasStoredSession,
  setAuthBearerToken,
  syncWorkspaceAction,
  type AuthResponsePayload,
} from '../lib/supabaseService';
import type {
  ActivityNotification,
  ChallengeEntry,
  ChatMessage,
  CommunityChallenge,
  Conversation,
  NotificationKind,
  ProficiencyLevel,
  Review,
  Roadmap,
  SafetyReport,
  Session,
  SessionFormat,
  Trade,
  UserProfile,
} from '../types/skillswap';
import {
  markConversationMessagesRead,
  markMatchingNotificationsRead,
  upsertById,
} from '../utils/activityHelpers';
import {
  pruneExpiredTyping,
  setTypingUser,
  type TypingExpiryMap,
} from '../utils/typing';
import {
  buildDeterministicRoadmap,
  computeProfileCompletion,
  validateRoadmapJson,
} from '../utils/matching';
import { resolvePresenceStatus, type PresenceStatusInfo } from '../utils/presence';
import { dedupeLanguages } from '../utils/profileFields';

interface WorkspaceState {
  activeUser: UserProfile | null;
  profiles: UserProfile[];
  trades: Trade[];
  conversations: Conversation[];
  messages: ChatMessage[];
  sessions: Session[];
  reviews: Review[];
  roadmaps: Roadmap[];
  challenges: CommunityChallenge[];
  bookmarksByUser: Record<string, string[]>;
  challengeEntries: ChallengeEntry[];
  blockedByUser: Record<string, string[]>;
  reports: SafetyReport[];
  notifications: ActivityNotification[];
  notificationPrefs: {
    tradeRequests: boolean;
    sessionReminders: boolean;
    messages: boolean;
  };
}

function createEmptyWorkspace(): WorkspaceState {
  return {
    activeUser: null,
    profiles: [],
    trades: [],
    conversations: [],
    messages: [],
    sessions: [],
    reviews: [],
    roadmaps: [],
    challenges: [],
    bookmarksByUser: {},
    challengeEntries: [],
    blockedByUser: {},
    reports: [],
    notifications: [],
    notificationPrefs: {
      tradeRequests: true,
      sessionReminders: true,
      messages: true,
    },
  };
}

export interface ToastNotice {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

const READ_CURSORS_KEY = 'skillswap_read_cursors_v1';

function readLocalReadCursors(userId: string): Record<string, string> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(READ_CURSORS_KEY);
    if (!raw) return {};
    const all = JSON.parse(raw) as Record<string, Record<string, string>>;
    return all[userId] ?? {};
  } catch {
    return {};
  }
}

function saveLocalReadCursor(userId: string, conversationId: string, iso: string) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const raw = window.localStorage.getItem(READ_CURSORS_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, Record<string, string>>) : {};
    all[userId] = { ...(all[userId] ?? {}), [conversationId]: iso };
    window.localStorage.setItem(READ_CURSORS_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage access errors
  }
}

export function useSkillSwapState() {
  const [state, setState] = useState<WorkspaceState>(() => createEmptyWorkspace());
  const stateRef = useRef<WorkspaceState>(state);
  stateRef.current = state;

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(() => hasStoredSession());
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Record<string, boolean>>({});
  const [lastSeenByUser, setLastSeenByUser] = useState<Record<string, string>>({});
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [presenceNowMs, setPresenceNowMs] = useState(() => Date.now());
  const [typingByConversation, setTypingByConversation] = useState<TypingExpiryMap>({});

  useEffect(() => {
    const timer = setInterval(() => setPresenceNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (Object.keys(typingByConversation).length === 0) return;
    const timer = setInterval(() => {
      setTypingByConversation((prev) => pruneExpiredTyping(prev, Date.now()));
    }, 1000);
    return () => clearInterval(timer);
  }, [typingByConversation]);

  const pushToast = useCallback(
    (message: string, type: ToastNotice['type'] = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const hydrateFromAuthResponse = useCallback((res: AuthResponsePayload) => {
    setAuthBearerToken(res.token);
    setAuthToken(res.token);

    const ws = res.workspace ?? {};
    const user = ws.activeUser ?? res.profile;
    const uid = user.id;
    const cursors = readLocalReadCursors(uid);
    const hydratedMessages = (Array.isArray(ws.messages) ? ws.messages : []).map((m) => {
      const cursorIso = cursors[m.conversationId];
      if (
        cursorIso &&
        m.senderId !== uid &&
        !m.readBy.includes(uid) &&
        m.createdAt <= cursorIso
      ) {
        return { ...m, readBy: [...m.readBy, uid] };
      }
      return m;
    });

    setState((prev) => ({
      ...prev,
      activeUser: user,
      profiles: Array.isArray(ws.profiles) && ws.profiles.length > 0 ? ws.profiles : [user],
      trades: Array.isArray(ws.trades) ? ws.trades : [],
      conversations: Array.isArray(ws.conversations) ? ws.conversations : [],
      messages: hydratedMessages,
      sessions: Array.isArray(ws.sessions) ? ws.sessions : [],
      reviews: Array.isArray(ws.reviews) ? ws.reviews : [],
      roadmaps: Array.isArray(ws.roadmaps) ? ws.roadmaps : [],
      challenges: Array.isArray(ws.challenges) ? ws.challenges : [],
      challengeEntries: Array.isArray(ws.challengeEntries) ? ws.challengeEntries : [],
      bookmarksByUser: Array.isArray(ws.bookmarks) ? { [uid]: ws.bookmarks } : {},
      blockedByUser: Array.isArray(ws.blockedIds) ? { [uid]: ws.blockedIds } : {},
      reports: Array.isArray(ws.reports) ? ws.reports : [],
      notifications: Array.isArray(ws.notifications) ? ws.notifications : [],
    }));
    if (Array.isArray(ws.profiles)) {
      const initialLastSeen: Record<string, string> = {};
      for (const p of ws.profiles) {
        if (p.lastSeenAt) initialLastSeen[p.id] = p.lastSeenAt;
      }
      setLastSeenByUser((prev) => ({ ...prev, ...initialLastSeen }));
    }
  }, []);

  useEffect(() => {
    let active = true;
    try {
      localStorage.removeItem('skillswap_state_v1');
      localStorage.removeItem('skillswap_state_v2');
    } catch {
      // Ignore storage access errors
    }

    if (!hasStoredSession()) {
      setIsRestoringSession(false);
      return;
    }

    apiRestoreSession()
      .then((res) => {
        if (!active || !res) return;
        hydrateFromAuthResponse(res);
      })
      .finally(() => {
        if (active) setIsRestoringSession(false);
      });

    return () => {
      active = false;
    };
  }, [hydrateFromAuthResponse]);

  const activeUserId = state.activeUser?.id ?? '';
  const activeUsername = state.activeUser?.username ?? '';
  const isAuthenticated = Boolean(authToken && state.activeUser && activeUsername);

  const handleRealtimeEvent = useCallback(
    (event: RealtimeMessageEnvelope) => {
      const uid = stateRef.current.activeUser?.id;
      if (!uid) return;
      const payload = event.payload as Record<string, unknown> | undefined;
      if (!payload) return;

      switch (event.type) {
        case 'profile:updated': {
          const prof = payload as unknown as UserProfile;
          if (!prof.id) return;
          setState((prev) => ({
            ...prev,
            profiles: upsertById(prev.profiles, prof, false),
            activeUser: prev.activeUser?.id === prof.id ? prof : prev.activeUser,
          }));
          break;
        }
        case 'trade:updated': {
          const trade = payload as unknown as Trade;
          if (!trade.id || (trade.requesterId !== uid && trade.recipientId !== uid)) return;
          const isNew = !stateRef.current.trades.some((t) => t.id === trade.id);
          setState((prev) => ({
            ...prev,
            trades: upsertById(prev.trades, trade, true),
          }));
          if (stateRef.current.notificationPrefs.tradeRequests) {
            if (isNew && trade.recipientId === uid) {
              pushToast('New skill exchange request received!', 'info');
            } else if (trade.status === 'accepted') {
              pushToast('Your skill exchange request was accepted!', 'success');
            } else if (trade.status === 'countered') {
              pushToast('Partner sent a counter-offer on your exchange.', 'info');
            } else if (trade.status === 'declined') {
              pushToast('An exchange request was declined.', 'info');
            } else if (trade.status === 'completed') {
              pushToast('Skill exchange marked completed! Reviews unlocked.', 'success');
            }
          }
          break;
        }
        case 'conversation:updated': {
          const conv = payload as unknown as Conversation;
          if (!conv.id || !conv.participantIds?.includes(uid)) return;
          setState((prev) => ({
            ...prev,
            conversations: upsertById(prev.conversations, conv, true).sort((a, b) =>
              b.lastMessageAt.localeCompare(a.lastMessageAt)
            ),
          }));
          break;
        }
        case 'message:created': {
          const msg = payload as unknown as ChatMessage;
          if (!msg.id || !msg.conversationId) return;
          const conv = stateRef.current.conversations.find((c) => c.id === msg.conversationId);
          if (conv && !conv.participantIds.includes(uid)) return;
          const alreadyExists = stateRef.current.messages.some((m) => m.id === msg.id);
          if (alreadyExists) return;
          setState((prev) => ({
            ...prev,
            messages: upsertById(prev.messages, msg, false),
            conversations: prev.conversations
              .map((c) =>
                c.id === msg.conversationId
                  ? { ...c, lastMessage: msg.text, lastMessageAt: msg.createdAt }
                  : c
              )
              .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)),
          }));
          setTypingByConversation((prev) =>
            setTypingUser(prev, msg.conversationId, msg.senderId, false)
          );
          if (msg.senderId !== uid && stateRef.current.notificationPrefs.messages) {
            const sender = stateRef.current.profiles.find((p) => p.id === msg.senderId);
            pushToast(
              `New message from ${sender?.displayName || sender?.username || 'partner'}`,
              'info'
            );
          }
          break;
        }
        case 'messages:read': {
          const convId = String(payload.conversationId ?? '');
          const readerId = String(payload.readerId ?? '');
          if (!convId || !readerId) return;
          setState((prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.conversationId === convId && m.senderId !== readerId && !m.readBy.includes(readerId)
                ? { ...m, readBy: [...m.readBy, readerId] }
                : m
            ),
          }));
          break;
        }
        case 'session:updated': {
          const session = payload as unknown as Session;
          if (!session.id || !session.participantIds?.includes(uid)) return;
          setState((prev) => ({
            ...prev,
            sessions: upsertById(prev.sessions, session, true),
          }));
          if (stateRef.current.notificationPrefs.sessionReminders) {
            pushToast(`Session updated: ${session.status}.`, 'info');
          }
          break;
        }
        case 'review:created': {
          const review = payload as unknown as Review;
          if (!review.id) return;
          setState((prev) => {
            const nextReviews = upsertById(prev.reviews, review, true);
            const forUser = nextReviews.filter((r) => r.revieweeId === review.revieweeId);
            const avg =
              forUser.reduce((sum, r) => sum + r.rating, 0) / Math.max(1, forUser.length);
            return {
              ...prev,
              reviews: nextReviews,
              profiles: prev.profiles.map((p) =>
                p.id === review.revieweeId
                  ? { ...p, ratingAvg: Number(avg.toFixed(1)), ratingCount: forUser.length }
                  : p
              ),
              activeUser:
                prev.activeUser?.id === review.revieweeId
                  ? {
                      ...prev.activeUser,
                      ratingAvg: Number(avg.toFixed(1)),
                      ratingCount: forUser.length,
                    }
                  : prev.activeUser,
            };
          });
          break;
        }
        case 'notification:new': {
          const notif = payload as unknown as ActivityNotification;
          if (!notif.id || notif.userId !== uid) return;
          setState((prev) => ({
            ...prev,
            notifications: upsertById(prev.notifications, notif, true).slice(0, 60),
          }));
          break;
        }
        case 'presence:snapshot': {
          const ids = Array.isArray(payload.onlineUserIds)
            ? payload.onlineUserIds.map(String)
            : [];
          const nextOnline: Record<string, boolean> = {};
          for (const id of ids) {
            nextOnline[id] = true;
          }
          setOnlineUserIds(nextOnline);
          if (payload.lastSeenByUser && typeof payload.lastSeenByUser === 'object') {
            setLastSeenByUser((prev) => ({
              ...prev,
              ...(payload.lastSeenByUser as Record<string, string>),
            }));
          }
          break;
        }
        case 'presence:update': {
          const targetId = String(payload.userId ?? '');
          if (!targetId) return;
          const isOnline = Boolean(payload.isOnline);
          const seenAt =
            typeof payload.lastSeenAt === 'string' && payload.lastSeenAt
              ? payload.lastSeenAt
              : new Date().toISOString();
          setOnlineUserIds((prev) => {
            if (isOnline) return { ...prev, [targetId]: true };
            const copy = { ...prev };
            delete copy[targetId];
            return copy;
          });
          setLastSeenByUser((prev) => ({ ...prev, [targetId]: seenAt }));
          break;
        }
        case 'typing:update': {
          const convId = String(payload.conversationId ?? '');
          const sender = String(payload.userId ?? event.senderId ?? '');
          const isTyping = Boolean(payload.isTyping);
          if (!convId || !sender || sender === uid) return;
          setTypingByConversation((prev) =>
            setTypingUser(prev, convId, sender, isTyping, Date.now())
          );
          break;
        }
        default:
          break;
      }
    },
    [pushToast]
  );

  useEffect(() => {
    if (!isAuthenticated || !authToken || !activeUserId) {
      setRealtimeConnected(false);
      setOnlineUserIds({});
      setTypingByConversation({});
      disconnectRealtime();
      return;
    }

    const cleanup = connectRealtime({
      userId: activeUserId,
      token: authToken,
      onEvent: handleRealtimeEvent,
      onConnectionChange: (connected) => {
        setRealtimeConnected(connected);
        setOnlineUserIds((prev) => {
          if (connected) return { ...prev, [activeUserId]: true };
          const copy = { ...prev };
          delete copy[activeUserId];
          return copy;
        });
        if (!connected) {
          setLastSeenByUser((prev) => ({ ...prev, [activeUserId]: new Date().toISOString() }));
        }
      },
      onReconnected: async () => {
        const refreshed = await apiRefreshWorkspace();
        if (refreshed) {
          hydrateFromAuthResponse(refreshed);
        }
      },
    });

    return () => {
      cleanup();
    };
  }, [isAuthenticated, authToken, activeUserId, handleRealtimeEvent, hydrateFromAuthResponse]);

  const dispatchPartnerNotification = useCallback(
    async (input: {
      targetUserId: string;
      type: NotificationKind;
      title: string;
      body: string;
      entityId?: string;
    }) => {
      const actorId = stateRef.current.activeUser?.id;
      if (!actorId || !input.targetUserId || input.targetUserId === actorId) return;
      const notif: ActivityNotification = {
        id: crypto.randomUUID(),
        userId: input.targetUserId,
        actorId,
        type: input.type,
        title: input.title,
        body: input.body,
        entityId: input.entityId,
        read: false,
        createdAt: new Date().toISOString(),
      };
      await syncWorkspaceAction('insertNotification', notif);
      await emitRealtimeBroadcast({
        type: 'notification:new',
        payload: notif,
        targetUserIds: [input.targetUserId],
        senderId: actorId,
      });
    },
    []
  );

  const loginWithUsername = useCallback(
    async (username: string, password: string): Promise<{ error?: string }> => {
      const res = await apiLoginWithUsername({ username, password });
      if (res.error) return { error: res.error };
      hydrateFromAuthResponse(res);
      pushToast(`Welcome back, @${res.profile.username}`);
      return {};
    },
    [hydrateFromAuthResponse, pushToast]
  );

  const signupWithUsername = useCallback(
    async (input: {
      username: string;
      password: string;
      confirmPassword: string;
      displayName?: string;
      securityQuestion?: string;
      securityAnswer?: string;
    }): Promise<{ error?: string }> => {
      const res = await apiSignupWithUsername(input);
      if (res.error) return { error: res.error };
      hydrateFromAuthResponse(res);
      pushToast(`Account @${res.profile.username} created!`);
      return {};
    },
    [hydrateFromAuthResponse, pushToast]
  );

  const logout = useCallback(async () => {
    disconnectRealtime();
    await apiLogoutSession();
    setAuthToken(null);
    setState(createEmptyWorkspace());
    pushToast('Signed out.', 'info');
  }, [pushToast]);

  const activeUser = state.activeUser ?? createBlankUserProfile({ username: '', displayName: '' });

  const activeBookmarks = useMemo(
    () => (state.activeUser ? state.bookmarksByUser[state.activeUser.id] ?? [] : []),
    [state.bookmarksByUser, state.activeUser]
  );

  const activeBlockedIds = useMemo(
    () => (state.activeUser ? state.blockedByUser[state.activeUser.id] ?? [] : []),
    [state.blockedByUser, state.activeUser]
  );

  const updateProfile = useCallback(
    async (updated: UserProfile) => {
      const current = stateRef.current.activeUser;
      if (!current) return;
      const cleanedLanguages = dedupeLanguages(updated.languages);
      const normalizedProfile: UserProfile = {
        ...updated,
        languages: cleanedLanguages,
      };
      const complete = computeProfileCompletion(normalizedProfile);
      const nextProfile: UserProfile = {
        ...normalizedProfile,
        id: current.id,
        username: current.username,
        profileComplete: complete,
        isDemo: false,
      };
      setState((prev) => ({
        ...prev,
        activeUser: nextProfile,
        profiles: upsertById(prev.profiles, nextProfile, true),
      }));
      const res = await syncWorkspaceAction('saveProfile', nextProfile);
      await emitRealtimeBroadcast({
        type: 'profile:updated',
        payload: nextProfile,
        targetUserIds: 'all',
        senderId: current.id,
      });
      if (res.error) {
        pushToast(`Saved in view (Sync notice: ${res.error})`, 'info');
      } else {
        pushToast('Profile saved and updated.');
      }
    },
    [pushToast]
  );

  const createExchangeRequest = useCallback(
    async (input: {
      recipientId: string;
      requesterTeachSkill: string;
      requesterLearnSkill: string;
      goal: string;
      sessionCount: number;
      sessionMinutes: 30 | 45 | 60;
      format: SessionFormat;
    }) => {
      const currentUser = stateRef.current.activeUser;
      if (!currentUser) return null;
      const now = new Date().toISOString();
      const tradeId = crypto.randomUUID();
      const newTrade: Trade = {
        id: tradeId,
        requesterId: currentUser.id,
        recipientId: input.recipientId,
        requesterTeachSkill: input.requesterTeachSkill,
        requesterLearnSkill: input.requesterLearnSkill,
        recipientTeachSkill: input.requesterLearnSkill,
        recipientLearnSkill: input.requesterTeachSkill,
        goal: input.goal,
        sessionCount: input.sessionCount,
        sessionMinutes: input.sessionMinutes,
        format: input.format,
        status: 'pending',
        completedSessions: 0,
        notes: '',
        createdAt: now,
        updatedAt: now,
      };

      const convId = crypto.randomUUID();
      const newConv: Conversation = {
        id: convId,
        tradeId,
        participantIds: [currentUser.id, input.recipientId],
        lastMessage: `Proposed exchange: ${input.requesterTeachSkill} ↔ ${input.requesterLearnSkill}`,
        lastMessageAt: now,
      };

      const introMsg: ChatMessage = {
        id: crypto.randomUUID(),
        conversationId: convId,
        senderId: currentUser.id,
        text: `Exchange request sent: I teach ${input.requesterTeachSkill} in exchange for learning ${input.requesterLearnSkill}. Goal: ${input.goal}`,
        messageType: 'status_update',
        readBy: [currentUser.id],
        createdAt: now,
      };

      setState((prev) => ({
        ...prev,
        trades: [newTrade, ...prev.trades],
        conversations: [newConv, ...prev.conversations],
        messages: [...prev.messages, introMsg],
      }));

      await syncWorkspaceAction('saveTrade', newTrade);
      await syncWorkspaceAction('saveConversation', newConv);
      await syncWorkspaceAction('insertMessage', {
        ...introMsg,
        recipientIds: [currentUser.id, input.recipientId],
      });

      const senderLabel = currentUser.displayName || currentUser.username || 'A partner';
      await emitRealtimeBroadcast({
        type: 'trade:updated',
        payload: newTrade,
        targetUserIds: [input.recipientId],
        senderId: currentUser.id,
      });
      await emitRealtimeBroadcast({
        type: 'conversation:updated',
        payload: newConv,
        targetUserIds: [input.recipientId],
        senderId: currentUser.id,
      });
      await emitRealtimeBroadcast({
        type: 'message:created',
        payload: introMsg,
        targetUserIds: [input.recipientId],
        senderId: currentUser.id,
      });
      await dispatchPartnerNotification({
        targetUserId: input.recipientId,
        type: 'trade_request',
        title: `New trade request from ${senderLabel}`,
        body: `${input.requesterTeachSkill} ↔ ${input.requesterLearnSkill} (${input.sessionCount}× ${input.sessionMinutes}m)`,
        entityId: tradeId,
      });

      pushToast('Skill exchange request sent.');
      return newTrade;
    },
    [dispatchPartnerNotification, pushToast]
  );

  const updateTradeStatus = useCallback(
    async (
      tradeId: string,
      status: Trade['status'],
      counterTerms?: {
        sessionCount?: number;
        sessionMinutes?: 30 | 45 | 60;
        goal?: string;
        notes?: string;
      }
    ) => {
      const snapshot = stateRef.current;
      const currentUser = snapshot.activeUser;
      const existingTrade = snapshot.trades.find((t) => t.id === tradeId);
      if (!existingTrade || !currentUser) return;

      const now = new Date().toISOString();
      const updatedTrade: Trade = {
        ...existingTrade,
        status,
        sessionCount: counterTerms?.sessionCount ?? existingTrade.sessionCount,
        sessionMinutes: counterTerms?.sessionMinutes ?? existingTrade.sessionMinutes,
        goal: counterTerms?.goal ?? existingTrade.goal,
        notes: counterTerms?.notes ?? existingTrade.notes,
        updatedAt: now,
      };

      const conv = snapshot.conversations.find((c) => c.tradeId === tradeId);
      const labelMap: Record<Trade['status'], string> = {
        pending: 'Exchange marked pending.',
        countered: `Counter-offer sent (${updatedTrade.sessionCount}x ${updatedTrade.sessionMinutes}m).`,
        accepted: 'Exchange accepted! You can now schedule your first session.',
        declined: 'Exchange request was declined.',
        completed: 'Exchange marked as completed! Reviews are now unlocked.',
        cancelled: 'Exchange was cancelled.',
      };
      const statusText = labelMap[status];

      const statusMsg: ChatMessage | null = conv
        ? {
            id: crypto.randomUUID(),
            conversationId: conv.id,
            senderId: currentUser.id,
            text: statusText,
            messageType: 'status_update',
            readBy: [currentUser.id],
            createdAt: now,
          }
        : null;

      const updatedConv: Conversation | null = conv
        ? { ...conv, lastMessage: statusText, lastMessageAt: now }
        : null;

      setState((prev) => {
        const nextTrades = prev.trades.map((t) => (t.id === tradeId ? updatedTrade : t));
        const nextConvs = updatedConv
          ? prev.conversations.map((c) => (c.id === updatedConv.id ? updatedConv : c))
          : prev.conversations;
        const nextMsgs = statusMsg ? [...prev.messages, statusMsg] : prev.messages;

        let nextProfiles = prev.profiles;
        let nextActiveUser = prev.activeUser;
        if (status === 'completed' && existingTrade.status !== 'completed') {
          nextProfiles = prev.profiles.map((p) =>
            p.id === updatedTrade.requesterId || p.id === updatedTrade.recipientId
              ? { ...p, completedSwaps: p.completedSwaps + 1 }
              : p
          );
          if (
            nextActiveUser &&
            (nextActiveUser.id === updatedTrade.requesterId ||
              nextActiveUser.id === updatedTrade.recipientId)
          ) {
            nextActiveUser = {
              ...nextActiveUser,
              completedSwaps: nextActiveUser.completedSwaps + 1,
            };
          }
        }

        return {
          ...prev,
          activeUser: nextActiveUser,
          trades: nextTrades,
          conversations: nextConvs,
          messages: nextMsgs,
          profiles: nextProfiles,
        };
      });

      const tradeSyncRes = await syncWorkspaceAction('saveTrade', updatedTrade);
      if (tradeSyncRes.error) {
        pushToast(`Trade status sync issue: ${tradeSyncRes.error}`, 'error');
      }
      if (updatedConv) await syncWorkspaceAction('saveConversation', updatedConv);
      if (statusMsg) {
        await syncWorkspaceAction('insertMessage', {
          ...statusMsg,
          recipientIds: [updatedTrade.requesterId, updatedTrade.recipientId],
        });
      }

      const partnerId =
        updatedTrade.requesterId === currentUser.id
          ? updatedTrade.recipientId
          : updatedTrade.requesterId;
      const actorName = currentUser.displayName || currentUser.username || 'Partner';

      await emitRealtimeBroadcast({
        type: 'trade:updated',
        payload: updatedTrade,
        targetUserIds: [partnerId],
        senderId: currentUser.id,
      });
      if (updatedConv) {
        await emitRealtimeBroadcast({
          type: 'conversation:updated',
          payload: updatedConv,
          targetUserIds: [partnerId],
          senderId: currentUser.id,
        });
      }
      if (statusMsg) {
        await emitRealtimeBroadcast({
          type: 'message:created',
          payload: statusMsg,
          targetUserIds: [partnerId],
          senderId: currentUser.id,
        });
      }

      const notifTypeMap: Record<Trade['status'], NotificationKind> = {
        pending: 'trade_request',
        accepted: 'trade_accepted',
        countered: 'trade_countered',
        declined: 'trade_declined',
        completed: 'trade_completed',
        cancelled: 'trade_cancelled',
      };
      await dispatchPartnerNotification({
        targetUserId: partnerId,
        type: notifTypeMap[status],
        title: `${actorName} ${status === 'countered' ? 'sent a counter-offer' : `${status} your trade`}`,
        body: `${updatedTrade.requesterTeachSkill} ↔ ${updatedTrade.requesterLearnSkill}`,
        entityId: tradeId,
      });

      const toastLabels: Record<Trade['status'], string> = {
        pending: 'Trade updated.',
        countered: 'Counter-offer sent.',
        accepted: 'Exchange accepted! Chat & scheduling ready.',
        declined: 'Exchange request declined.',
        completed: 'Trade completed! You can now submit a review.',
        cancelled: 'Trade cancelled.',
      };
      pushToast(toastLabels[status]);
    },
    [dispatchPartnerNotification, pushToast]
  );

  const incrementTradeProgress = useCallback(
    async (tradeId: string) => {
      const existing = stateRef.current.trades.find((t) => t.id === tradeId);
      const currentUser = stateRef.current.activeUser;
      if (!existing || !currentUser) return;
      const nextCount = Math.min(existing.sessionCount, existing.completedSessions + 1);
      const updated: Trade = {
        ...existing,
        completedSessions: nextCount,
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        trades: prev.trades.map((t) => (t.id === tradeId ? updated : t)),
      }));
      await syncWorkspaceAction('saveTrade', updated);
      const partnerId =
        updated.requesterId === currentUser.id ? updated.recipientId : updated.requesterId;
      await emitRealtimeBroadcast({
        type: 'trade:updated',
        payload: updated,
        targetUserIds: [partnerId],
        senderId: currentUser.id,
      });
      pushToast('Session progress logged.');
    },
    [pushToast]
  );

  const sendMessage = useCallback(
    async (conversationId: string, text: string) => {
      const trimmed = text.trim();
      const snapshot = stateRef.current;
      const currentUser = snapshot.activeUser;
      if (!trimmed || !currentUser) return;

      const now = new Date().toISOString();
      const conv = snapshot.conversations.find((c) => c.id === conversationId);
      const msg: ChatMessage = {
        id: crypto.randomUUID(),
        conversationId,
        senderId: currentUser.id,
        text: trimmed,
        messageType: 'text',
        readBy: [currentUser.id],
        createdAt: now,
      };
      const updatedConv: Conversation | null = conv
        ? { ...conv, lastMessage: trimmed, lastMessageAt: now }
        : null;

      setState((prev) => ({
        ...prev,
        messages: [...prev.messages, msg],
        conversations: updatedConv
          ? prev.conversations
              .map((c) => (c.id === conversationId ? updatedConv : c))
              .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))
          : prev.conversations,
      }));

      const participantIds = conv?.participantIds ?? [];
      await syncWorkspaceAction('insertMessage', { ...msg, recipientIds: participantIds });
      if (updatedConv) await syncWorkspaceAction('saveConversation', updatedConv);

      const targets = participantIds.filter((id) => id !== currentUser.id);
      if (targets.length > 0) {
        await emitRealtimeBroadcast({
          type: 'message:created',
          payload: msg,
          targetUserIds: targets,
          senderId: currentUser.id,
        });
        if (updatedConv) {
          await emitRealtimeBroadcast({
            type: 'conversation:updated',
            payload: updatedConv,
            targetUserIds: targets,
            senderId: currentUser.id,
          });
        }
        const senderLabel = currentUser.displayName || currentUser.username || 'Partner';
        for (const targetId of targets) {
          await dispatchPartnerNotification({
            targetUserId: targetId,
            type: 'message',
            title: `New message from ${senderLabel}`,
            body: trimmed.slice(0, 90),
            entityId: conversationId,
          });
        }
        emitTypingStatus({
          conversationId,
          userId: currentUser.id,
          targetUserIds: targets,
          isTyping: false,
        });
      }
    },
    [dispatchPartnerNotification]
  );

  const sendTypingIndicator = useCallback((conversationId: string, isTyping: boolean) => {
    const snapshot = stateRef.current;
    const currentUser = snapshot.activeUser;
    if (!currentUser || !conversationId) return;
    const conv = snapshot.conversations.find((c) => c.id === conversationId);
    const targets = (conv?.participantIds ?? []).filter((id) => id !== currentUser.id);
    if (targets.length === 0) return;
    emitTypingStatus({
      conversationId,
      userId: currentUser.id,
      targetUserIds: targets,
      isTyping,
    });
  }, []);

  const markConversationRead = useCallback(async (conversationId: string) => {
    const snapshot = stateRef.current;
    const currentUser = snapshot.activeUser;
    if (!currentUser || !conversationId) return;

    const { messages: nextMessages, markedCount } = markConversationMessagesRead(
      snapshot.messages,
      conversationId,
      currentUser.id
    );
    const hasUnreadNotifs = snapshot.notifications.some(
      (n) =>
        n.userId === currentUser.id &&
        !n.read &&
        n.type === 'message' &&
        n.entityId === conversationId
    );
    if (markedCount === 0 && !hasUnreadNotifs) return;

    const convMessages = snapshot.messages.filter((m) => m.conversationId === conversationId);
    const latestIso =
      convMessages.length > 0
        ? convMessages[convMessages.length - 1].createdAt
        : new Date().toISOString();
    saveLocalReadCursor(currentUser.id, conversationId, latestIso);

    setState((prev) => ({
      ...prev,
      messages: markConversationMessagesRead(prev.messages, conversationId, currentUser.id).messages,
      notifications: markMatchingNotificationsRead(prev.notifications, currentUser.id, {
        conversationId,
      }),
    }));

    const conv = snapshot.conversations.find((c) => c.id === conversationId);
    const participantIds = conv?.participantIds ?? [];
    await syncWorkspaceAction('markConversationRead', {
      conversationId,
      participantIds,
    });

    const targets = participantIds.filter((id) => id !== currentUser.id);
    if (targets.length > 0) {
      await emitRealtimeBroadcast({
        type: 'messages:read',
        payload: { conversationId, readerId: currentUser.id },
        targetUserIds: targets,
        senderId: currentUser.id,
      });
    }
  }, []);

  const markNotificationRead = useCallback(async (notificationId: string) => {
    const uid = stateRef.current.activeUser?.id;
    if (!uid) return;
    setState((prev) => ({
      ...prev,
      notifications: markMatchingNotificationsRead(prev.notifications, uid, { notificationId }),
    }));
    await syncWorkspaceAction('markNotificationsRead', { notificationId });
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const uid = stateRef.current.activeUser?.id;
    if (!uid) return;
    const hasUnread = stateRef.current.notifications.some((n) => n.userId === uid && !n.read);
    if (!hasUnread) return;
    setState((prev) => ({
      ...prev,
      notifications: markMatchingNotificationsRead(prev.notifications, uid, {}),
    }));
    await syncWorkspaceAction('markNotificationsRead', {});
  }, []);

  const proposeSession = useCallback(
    async (input: {
      tradeId: string;
      startAt: string;
      timezone: string;
      durationMinutes: 30 | 45 | 60;
      meetingMode: SessionFormat;
      notes: string;
    }) => {
      const snapshot = stateRef.current;
      const currentUser = snapshot.activeUser;
      const trade = snapshot.trades.find((t) => t.id === input.tradeId);
      if (!trade || !currentUser) return;

      const now = new Date().toISOString();
      const session: Session = {
        id: crypto.randomUUID(),
        tradeId: trade.id,
        participantIds: [trade.requesterId, trade.recipientId],
        proposedBy: currentUser.id,
        startAt: input.startAt,
        timezone: input.timezone,
        durationMinutes: input.durationMinutes,
        status: 'proposed',
        meetingMode: input.meetingMode,
        notes: input.notes,
        createdAt: now,
      };

      const conv = snapshot.conversations.find((c) => c.tradeId === trade.id);
      let proposalMsg: ChatMessage | null = null;
      let updatedConv: Conversation | null = null;

      if (conv) {
        const readableDate = new Date(input.startAt).toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        });
        proposalMsg = {
          id: crypto.randomUUID(),
          conversationId: conv.id,
          senderId: currentUser.id,
          text: `Proposed session: ${readableDate} (${input.durationMinutes} min · ${input.meetingMode})${input.notes ? ` — ${input.notes}` : ''}`,
          messageType: 'session_proposal',
          sessionId: session.id,
          readBy: [currentUser.id],
          createdAt: now,
        };
        updatedConv = {
          ...conv,
          lastMessage: proposalMsg.text,
          lastMessageAt: now,
        };
      }

      setState((prev) => ({
        ...prev,
        sessions: [session, ...prev.sessions],
        messages: proposalMsg ? [...prev.messages, proposalMsg] : prev.messages,
        conversations: updatedConv
          ? prev.conversations.map((c) => (c.id === updatedConv.id ? updatedConv : c))
          : prev.conversations,
      }));

      await syncWorkspaceAction('saveSession', session);
      if (proposalMsg) {
        await syncWorkspaceAction('insertMessage', {
          ...proposalMsg,
          recipientIds: [trade.requesterId, trade.recipientId],
        });
      }
      if (updatedConv) await syncWorkspaceAction('saveConversation', updatedConv);

      const partnerId =
        trade.requesterId === currentUser.id ? trade.recipientId : trade.requesterId;
      const actorName = currentUser.displayName || currentUser.username || 'Partner';
      await emitRealtimeBroadcast({
        type: 'session:updated',
        payload: session,
        targetUserIds: [partnerId],
        senderId: currentUser.id,
      });
      if (proposalMsg) {
        await emitRealtimeBroadcast({
          type: 'message:created',
          payload: proposalMsg,
          targetUserIds: [partnerId],
          senderId: currentUser.id,
        });
      }
      if (updatedConv) {
        await emitRealtimeBroadcast({
          type: 'conversation:updated',
          payload: updatedConv,
          targetUserIds: [partnerId],
          senderId: currentUser.id,
        });
      }
      await dispatchPartnerNotification({
        targetUserId: partnerId,
        type: 'session_proposed',
        title: `${actorName} proposed a session`,
        body: `${input.durationMinutes} min (${input.meetingMode})`,
        entityId: trade.id,
      });

      pushToast('Session time proposed.');
    },
    [dispatchPartnerNotification, pushToast]
  );

  const updateSessionStatus = useCallback(
    async (sessionId: string, status: Session['status'], newStartAt?: string) => {
      const snapshot = stateRef.current;
      const currentUser = snapshot.activeUser;
      const existing = snapshot.sessions.find((s) => s.id === sessionId);
      if (!existing || !currentUser) return;

      const updated: Session = {
        ...existing,
        status,
        startAt: newStartAt ?? existing.startAt,
        proposedBy: newStartAt ? currentUser.id : existing.proposedBy,
      };

      setState((prev) => {
        const nextSessions = prev.sessions.map((s) => (s.id === sessionId ? updated : s));
        let nextTrades = prev.trades;
        if (status === 'completed' && existing.status !== 'completed') {
          nextTrades = prev.trades.map((t) =>
            t.id === updated.tradeId
              ? {
                  ...t,
                  completedSessions: Math.min(t.sessionCount, t.completedSessions + 1),
                  updatedAt: new Date().toISOString(),
                }
              : t
          );
        }
        return { ...prev, sessions: nextSessions, trades: nextTrades };
      });

      await syncWorkspaceAction('saveSession', updated);
      const targets = updated.participantIds.filter((id) => id !== currentUser.id);
      if (targets.length > 0) {
        await emitRealtimeBroadcast({
          type: 'session:updated',
          payload: updated,
          targetUserIds: targets,
          senderId: currentUser.id,
        });
        const actorName = currentUser.displayName || currentUser.username || 'Partner';
        const kindMap: Record<Session['status'], NotificationKind> = {
          proposed: 'session_proposed',
          confirmed: 'session_confirmed',
          completed: 'session_completed',
          cancelled: 'session_cancelled',
        };
        for (const targetId of targets) {
          await dispatchPartnerNotification({
            targetUserId: targetId,
            type: kindMap[status],
            title: `${actorName} marked session ${status}`,
            body: `${updated.durationMinutes} min (${updated.meetingMode})`,
            entityId: updated.tradeId,
          });
        }
      }
      pushToast(`Session ${status}.`);
    },
    [dispatchPartnerNotification, pushToast]
  );

  const submitReview = useCallback(
    async (input: {
      tradeId: string;
      revieweeId: string;
      rating: number;
      clarity: number;
      reliability: number;
      comment: string;
      goalsAchieved: boolean;
    }) => {
      const snapshot = stateRef.current;
      const currentUser = snapshot.activeUser;
      if (!currentUser) return;
      const trade = snapshot.trades.find((t) => t.id === input.tradeId);
      if (!trade || trade.status !== 'completed') {
        pushToast('Reviews can only be submitted after a completed trade.', 'error');
        return;
      }
      if (trade.requesterId !== currentUser.id && trade.recipientId !== currentUser.id) {
        pushToast('Only trade participants can leave a review.', 'error');
        return;
      }
      const already = snapshot.reviews.some(
        (r) => r.tradeId === input.tradeId && r.reviewerId === currentUser.id
      );
      if (already) {
        pushToast('You have already reviewed this trade.', 'error');
        return;
      }

      const review: Review = {
        id: crypto.randomUUID(),
        tradeId: input.tradeId,
        reviewerId: currentUser.id,
        revieweeId: input.revieweeId,
        rating: input.rating,
        clarity: input.clarity,
        reliability: input.reliability,
        comment: input.comment.trim(),
        goalsAchieved: input.goalsAchieved,
        createdAt: new Date().toISOString(),
      };

      setState((prev) => {
        const nextReviews = [review, ...prev.reviews];
        const revieweeReviews = nextReviews.filter((r) => r.revieweeId === input.revieweeId);
        const avg =
          revieweeReviews.reduce((sum, r) => sum + r.rating, 0) / revieweeReviews.length;
        return {
          ...prev,
          reviews: nextReviews,
          profiles: prev.profiles.map((p) =>
            p.id === input.revieweeId
              ? {
                  ...p,
                  ratingAvg: Number(avg.toFixed(1)),
                  ratingCount: revieweeReviews.length,
                }
              : p
          ),
        };
      });

      await syncWorkspaceAction('insertReview', review);
      await emitRealtimeBroadcast({
        type: 'review:created',
        payload: review,
        targetUserIds: 'all',
        senderId: currentUser.id,
      });
      await dispatchPartnerNotification({
        targetUserId: input.revieweeId,
        type: 'review',
        title: `${currentUser.displayName || currentUser.username} left a ${input.rating}★ review`,
        body: review.comment.slice(0, 90),
        entityId: input.tradeId,
      });
      pushToast('Review submitted and partner rating updated.');
    },
    [dispatchPartnerNotification, pushToast]
  );

  const generateRoadmap = useCallback(
    async (params: {
      skillName: string;
      currentLevel: ProficiencyLevel;
      targetGoal: string;
      hoursPerWeek: number;
      tradeId?: string;
    }) => {
      const uid = stateRef.current.activeUser?.id ?? '';
      const fallback = buildDeterministicRoadmap({
        userId: uid,
        tradeId: params.tradeId,
        skillName: params.skillName,
        currentLevel: params.currentLevel,
        targetGoal: params.targetGoal,
        hoursPerWeek: params.hoursPerWeek,
      });
      if (!uid) return fallback;

      let result: Roadmap = fallback;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      try {
        const resp = await fetch('/api/ai/roadmap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            skill: params.skillName,
            level: params.currentLevel,
            goal: params.targetGoal,
            hours: params.hoursPerWeek,
          }),
        });
        if (resp.ok) {
          const json = (await resp.json()) as { data?: unknown };
          result = validateRoadmapJson(json.data, fallback);
        }
      } catch {
        result = fallback;
      } finally {
        clearTimeout(timeoutId);
      }

      setState((prev) => ({
        ...prev,
        roadmaps: [result, ...prev.roadmaps],
      }));
      await syncWorkspaceAction('saveRoadmap', result);
      pushToast(
        result.source === 'ai'
          ? 'AI learning roadmap generated.'
          : 'Created structured fallback roadmap (AI unavailable).',
        result.source === 'ai' ? 'success' : 'info'
      );
      return result;
    },
    [pushToast]
  );

  const updateRoadmap = useCallback(async (roadmap: Roadmap) => {
    const updated = { ...roadmap, updatedAt: new Date().toISOString() };
    setState((prev) => ({
      ...prev,
      roadmaps: prev.roadmaps.map((r) => (r.id === updated.id ? updated : r)),
    }));
    await syncWorkspaceAction('saveRoadmap', updated);
  }, []);

  const toggleBookmark = useCallback(
    async (targetUserId: string) => {
      const uid = stateRef.current.activeUser?.id;
      if (!uid) return;
      const current = stateRef.current.bookmarksByUser[uid] ?? [];
      const currentlySaved = current.includes(targetUserId);
      const next = currentlySaved
        ? current.filter((id) => id !== targetUserId)
        : [...current, targetUserId];
      setState((prev) => ({
        ...prev,
        bookmarksByUser: {
          ...prev.bookmarksByUser,
          [uid]: next,
        },
      }));
      await syncWorkspaceAction('toggleBookmark', {
        targetUserId,
        isBookmarked: !currentlySaved,
      });
      pushToast(currentlySaved ? 'Removed from bookmarks.' : 'Saved to bookmarks.', 'info');
    },
    [pushToast]
  );

  const createChallenge = useCallback(
    async (input: {
      title: string;
      description: string;
      skillTags: string[];
      badgeName: string;
    }) => {
      const now = new Date();
      const end = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const challenge: CommunityChallenge = {
        id: crypto.randomUUID(),
        title: input.title.trim(),
        description: input.description.trim(),
        skillTags: input.skillTags.length > 0 ? input.skillTags : ['General'],
        startAt: now.toISOString(),
        endAt: end.toISOString(),
        badgeName: input.badgeName.trim() || 'Skill Builder',
        active: true,
      };
      setState((prev) => ({
        ...prev,
        challenges: [challenge, ...prev.challenges],
      }));
      await syncWorkspaceAction('insertChallenge', challenge);
      pushToast('Community challenge created.');
    },
    [pushToast]
  );

  const submitChallengeEntry = useCallback(
    async (challengeId: string, submissionText: string, proofNotes: string) => {
      const uid = stateRef.current.activeUser?.id;
      if (!uid) return;
      const entry: ChallengeEntry = {
        id: crypto.randomUUID(),
        challengeId,
        userId: uid,
        submissionText: submissionText.trim(),
        proofNotes: proofNotes.trim(),
        status: 'verified',
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        challengeEntries: [
          entry,
          ...prev.challengeEntries.filter(
            (e) => !(e.challengeId === challengeId && e.userId === uid)
          ),
        ],
      }));
      await syncWorkspaceAction('upsertChallengeEntry', entry);
      pushToast('Challenge entry recorded and badge unlocked!');
    },
    [pushToast]
  );

  const toggleBlockUser = useCallback(
    async (targetUserId: string) => {
      const uid = stateRef.current.activeUser?.id;
      if (!uid) return;
      const current = stateRef.current.blockedByUser[uid] ?? [];
      const isBlocked = current.includes(targetUserId);
      const next = isBlocked
        ? current.filter((id) => id !== targetUserId)
        : [...current, targetUserId];
      setState((prev) => ({
        ...prev,
        blockedByUser: { ...prev.blockedByUser, [uid]: next },
      }));
      await syncWorkspaceAction('toggleBlock', { targetUserId });
      pushToast(isBlocked ? 'User unblocked.' : 'User blocked from your Discover feed.', 'info');
    },
    [pushToast]
  );

  const submitSafetyReport = useCallback(
    async (reportedUserId: string, reason: string, details: string) => {
      const uid = stateRef.current.activeUser?.id;
      if (!uid) return;
      const report: SafetyReport = {
        id: crypto.randomUUID(),
        reporterId: uid,
        reportedUserId,
        reason,
        details: details.trim(),
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        reports: [report, ...prev.reports],
      }));
      await syncWorkspaceAction('insertReport', report);
      pushToast('Safety report submitted for review.');
    },
    [pushToast]
  );

  const updateNotificationPrefs = useCallback(
    (prefs: WorkspaceState['notificationPrefs']) => {
      setState((prev) => ({ ...prev, notificationPrefs: prefs }));
      pushToast('Notification preferences updated.');
    },
    [pushToast]
  );

  const unreadNotificationsCount = useMemo(
    () => state.notifications.filter((n) => n.userId === activeUserId && !n.read).length,
    [state.notifications, activeUserId]
  );

  const getPresence = useCallback(
    (profileId: string, profileLastSeenAt?: string): PresenceStatusInfo => {
      const isOnline =
        profileId === activeUserId
          ? Boolean(onlineUserIds[profileId] || realtimeConnected)
          : Boolean(onlineUserIds[profileId]);
      const lastSeenAt = lastSeenByUser[profileId] ?? profileLastSeenAt;
      return resolvePresenceStatus({
        isOnline,
        lastSeenAt,
        nowMs: presenceNowMs,
      });
    },
    [activeUserId, onlineUserIds, realtimeConnected, lastSeenByUser, presenceNowMs]
  );

  return {
    isAuthenticated,
    isRestoringSession,
    profiles: state.profiles,
    activeUser,
    trades: state.trades,
    conversations: state.conversations,
    messages: state.messages,
    sessions: state.sessions,
    reviews: state.reviews,
    roadmaps: state.roadmaps,
    challenges: state.challenges,
    challengeEntries: state.challengeEntries,
    activeBookmarks,
    activeBlockedIds,
    reports: state.reports,
    notifications: state.notifications,
    unreadNotificationsCount,
    notificationPrefs: state.notificationPrefs,
    getPresence,
    typingByConversation,
    toasts,
    dismissToast,
    pushToast,
    loginWithUsername,
    signupWithUsername,
    logout,
    updateProfile,
    createExchangeRequest,
    updateTradeStatus,
    incrementTradeProgress,
    sendMessage,
    sendTypingIndicator,
    markConversationRead,
    markNotificationRead,
    markAllNotificationsRead,
    proposeSession,
    updateSessionStatus,
    submitReview,
    generateRoadmap,
    updateRoadmap,
    toggleBookmark,
    createChallenge,
    submitChallengeEntry,
    toggleBlockUser,
    submitSafetyReport,
    updateNotificationPrefs,
  };
}
