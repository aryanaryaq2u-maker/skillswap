import { useCallback, useEffect, useMemo, useState } from 'react';
import { createBlankUserProfile } from '../data/seedData';
import {
  apiLoginWithUsername,
  apiLogoutSession,
  apiSignupWithUsername,
  setAuthBearerToken,
  syncWorkspaceAction,
  type AuthResponsePayload,
} from '../lib/supabaseService';
import type {
  ChallengeEntry,
  ChatMessage,
  CommunityChallenge,
  Conversation,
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
  buildDeterministicRoadmap,
  computeProfileCompletion,
  validateRoadmapJson,
} from '../utils/matching';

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

export function useSkillSwapState() {
  const [state, setState] = useState<WorkspaceState>(() => createEmptyWorkspace());
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [storageMode, setStorageMode] = useState<'supabase' | 'local-server'>('local-server');
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [authSchemaReady, setAuthSchemaReady] = useState(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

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

  useEffect(() => {
    let mounted = true;
    // Clear any stale legacy unauthenticated browser caches from previous versions
    try {
      localStorage.removeItem('skillswap_state_v1');
      localStorage.removeItem('skillswap_state_v2');
    } catch {
      // Ignore storage access errors
    }

    fetch('/api/health')
      .then((r) => r.json())
      .then((h: { supabaseConfigured?: boolean; authSchemaReady?: boolean }) => {
        if (!mounted) return;
        setSupabaseConfigured(Boolean(h.supabaseConfigured));
        setAuthSchemaReady(Boolean(h.authSchemaReady));
      })
      .catch(() => {
        // Keep clean defaults
      });

    return () => {
      mounted = false;
    };
  }, []);

  const hydrateFromAuthResponse = useCallback(
    (res: AuthResponsePayload) => {
      setAuthBearerToken(res.token);
      setAuthToken(res.token);
      setStorageMode(res.storageMode ?? 'local-server');
      if (res.storageMode === 'supabase') {
        setAuthSchemaReady(true);
      }

      const ws = res.workspace ?? {};
      const user = ws.activeUser ?? res.profile;
      const uid = user.id;

      setState((prev) => ({
        ...prev,
        activeUser: user,
        profiles: Array.isArray(ws.profiles) && ws.profiles.length > 0 ? ws.profiles : [user],
        trades: Array.isArray(ws.trades) ? ws.trades : [],
        conversations: Array.isArray(ws.conversations) ? ws.conversations : [],
        messages: Array.isArray(ws.messages) ? ws.messages : [],
        sessions: Array.isArray(ws.sessions) ? ws.sessions : [],
        reviews: Array.isArray(ws.reviews) ? ws.reviews : [],
        roadmaps: Array.isArray(ws.roadmaps) ? ws.roadmaps : [],
        challenges: Array.isArray(ws.challenges) ? ws.challenges : [],
        challengeEntries: Array.isArray(ws.challengeEntries) ? ws.challengeEntries : [],
        bookmarksByUser: Array.isArray(ws.bookmarks) ? { [uid]: ws.bookmarks } : {},
        blockedByUser: Array.isArray(ws.blockedIds) ? { [uid]: ws.blockedIds } : {},
        reports: Array.isArray(ws.reports) ? ws.reports : [],
      }));
    },
    []
  );

  const loginWithUsername = useCallback(
    async (username: string, password: string): Promise<{ error?: string }> => {
      const res = await apiLoginWithUsername({ username, password });
      if (res.error) return { error: res.error };
      hydrateFromAuthResponse(res);
      pushToast(`Welcome back, @${res.profile.username}`);
      if (res.needsSqlUpgrade) {
        pushToast(
          'Run the updated SQL script in Supabase SQL Editor to enable cross-device sync.',
          'info'
        );
      }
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
    }): Promise<{ error?: string }> => {
      const res = await apiSignupWithUsername(input);
      if (res.error) return { error: res.error };
      hydrateFromAuthResponse(res);
      pushToast(`Account @${res.profile.username} created!`);
      if (res.needsSqlUpgrade) {
        pushToast(
          'Run the updated SQL script in Supabase SQL Editor to persist across devices.',
          'info'
        );
      }
      return {};
    },
    [hydrateFromAuthResponse, pushToast]
  );

  const logout = useCallback(async () => {
    await apiLogoutSession();
    setAuthToken(null);
    setState(createEmptyWorkspace());
    pushToast('Signed out.', 'info');
  }, [pushToast]);

  const activeUser = state.activeUser ?? createBlankUserProfile({ username: '', displayName: '' });
  const isAuthenticated = Boolean(authToken && state.activeUser && state.activeUser.username);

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
      const complete = computeProfileCompletion(updated);
      const nextProfile: UserProfile = {
        ...updated,
        username: activeUser.username,
        profileComplete: complete,
        isDemo: false,
      };
      setState((prev) => ({
        ...prev,
        activeUser: nextProfile,
        profiles: prev.profiles.some((p) => p.id === nextProfile.id)
          ? prev.profiles.map((p) => (p.id === nextProfile.id ? nextProfile : p))
          : [nextProfile, ...prev.profiles],
      }));
      const res = await syncWorkspaceAction('saveProfile', nextProfile);
      if (res.error) {
        pushToast(`Saved in view (Sync notice: ${res.error})`, 'info');
      } else {
        pushToast('Profile saved and completion updated.');
      }
    },
    [activeUser.username, pushToast]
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
      const now = new Date().toISOString();
      const tradeId = crypto.randomUUID();
      const newTrade: Trade = {
        id: tradeId,
        requesterId: activeUser.id,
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
        participantIds: [activeUser.id, input.recipientId],
        lastMessage: `Proposed exchange: ${input.requesterTeachSkill} ↔ ${input.requesterLearnSkill}`,
        lastMessageAt: now,
      };

      const introMsg: ChatMessage = {
        id: crypto.randomUUID(),
        conversationId: convId,
        senderId: activeUser.id,
        text: `Exchange request sent: I teach ${input.requesterTeachSkill} in exchange for learning ${input.requesterLearnSkill}. Goal: ${input.goal}`,
        messageType: 'status_update',
        readBy: [activeUser.id],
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
      await syncWorkspaceAction('insertMessage', introMsg);
      pushToast('Skill exchange request sent.');
      return newTrade;
    },
    [activeUser.id, pushToast]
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
      const now = new Date().toISOString();
      let updatedTrade: Trade | null = null;
      let statusMsg: ChatMessage | null = null;
      let updatedConv: Conversation | null = null;

      setState((prev) => {
        const nextTrades = prev.trades.map((t) => {
          if (t.id !== tradeId) return t;
          updatedTrade = {
            ...t,
            status,
            sessionCount: counterTerms?.sessionCount ?? t.sessionCount,
            sessionMinutes: counterTerms?.sessionMinutes ?? t.sessionMinutes,
            goal: counterTerms?.goal ?? t.goal,
            notes: counterTerms?.notes ?? t.notes,
            updatedAt: now,
          };
          return updatedTrade;
        });

        let nextConvs = prev.conversations;
        let nextMsgs = prev.messages;
        const conv = prev.conversations.find((c) => c.tradeId === tradeId);
        if (conv && updatedTrade && prev.activeUser) {
          const labelMap: Record<Trade['status'], string> = {
            pending: 'Exchange marked pending.',
            countered: `Counter-offer sent (${updatedTrade.sessionCount}x ${updatedTrade.sessionMinutes}m).`,
            accepted: 'Exchange accepted! You can now schedule your first session.',
            declined: 'Exchange request was declined.',
            completed: 'Exchange marked as completed! Reviews are now unlocked.',
            cancelled: 'Exchange was cancelled.',
          };
          const text = labelMap[status];
          statusMsg = {
            id: crypto.randomUUID(),
            conversationId: conv.id,
            senderId: prev.activeUser.id,
            text,
            messageType: 'status_update',
            readBy: [prev.activeUser.id],
            createdAt: now,
          };
          updatedConv = { ...conv, lastMessage: text, lastMessageAt: now };
          nextConvs = prev.conversations.map((c) => (c.id === conv.id ? updatedConv! : c));
          nextMsgs = [...prev.messages, statusMsg];
        }

        let nextProfiles = prev.profiles;
        let nextActiveUser = prev.activeUser;
        if (status === 'completed' && updatedTrade) {
          const t = updatedTrade as Trade;
          nextProfiles = prev.profiles.map((p) =>
            p.id === t.requesterId || p.id === t.recipientId
              ? { ...p, completedSwaps: p.completedSwaps + 1 }
              : p
          );
          if (
            nextActiveUser &&
            (nextActiveUser.id === t.requesterId || nextActiveUser.id === t.recipientId)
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

      if (updatedTrade) await syncWorkspaceAction('saveTrade', updatedTrade);
      if (updatedConv) await syncWorkspaceAction('saveConversation', updatedConv);
      if (statusMsg) await syncWorkspaceAction('insertMessage', statusMsg);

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
    [pushToast]
  );

  const incrementTradeProgress = useCallback(
    async (tradeId: string) => {
      let updated: Trade | null = null;
      setState((prev) => ({
        ...prev,
        trades: prev.trades.map((t) => {
          if (t.id !== tradeId) return t;
          const nextCount = Math.min(t.sessionCount, t.completedSessions + 1);
          updated = { ...t, completedSessions: nextCount, updatedAt: new Date().toISOString() };
          return updated;
        }),
      }));
      if (updated) await syncWorkspaceAction('saveTrade', updated);
      pushToast('Session progress logged.');
    },
    [pushToast]
  );

  const sendMessage = useCallback(
    async (conversationId: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const now = new Date().toISOString();
      const msg: ChatMessage = {
        id: crypto.randomUUID(),
        conversationId,
        senderId: activeUser.id,
        text: trimmed,
        messageType: 'text',
        readBy: [activeUser.id],
        createdAt: now,
      };
      let updatedConv: Conversation | null = null;
      setState((prev) => ({
        ...prev,
        messages: [...prev.messages, msg],
        conversations: prev.conversations.map((c) => {
          if (c.id !== conversationId) return c;
          updatedConv = { ...c, lastMessage: trimmed, lastMessageAt: now };
          return updatedConv;
        }),
      }));
      await syncWorkspaceAction('insertMessage', msg);
      if (updatedConv) await syncWorkspaceAction('saveConversation', updatedConv);
    },
    [activeUser.id]
  );

  const proposeSession = useCallback(
    async (input: {
      tradeId: string;
      startAt: string;
      timezone: string;
      durationMinutes: 30 | 45 | 60;
      meetingMode: SessionFormat;
      notes: string;
    }) => {
      const trade = state.trades.find((t) => t.id === input.tradeId);
      if (!trade) return;
      const now = new Date().toISOString();
      const session: Session = {
        id: crypto.randomUUID(),
        tradeId: trade.id,
        participantIds: [trade.requesterId, trade.recipientId],
        proposedBy: activeUser.id,
        startAt: input.startAt,
        timezone: input.timezone,
        durationMinutes: input.durationMinutes,
        status: 'proposed',
        meetingMode: input.meetingMode,
        notes: input.notes,
        createdAt: now,
      };

      const conv = state.conversations.find((c) => c.tradeId === trade.id);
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
          senderId: activeUser.id,
          text: `Proposed session: ${readableDate} (${input.durationMinutes} min · ${input.meetingMode})${input.notes ? ` — ${input.notes}` : ''}`,
          messageType: 'session_proposal',
          sessionId: session.id,
          readBy: [activeUser.id],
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
          ? prev.conversations.map((c) => (c.id === updatedConv!.id ? updatedConv! : c))
          : prev.conversations,
      }));

      await syncWorkspaceAction('saveSession', session);
      if (proposalMsg) await syncWorkspaceAction('insertMessage', proposalMsg);
      if (updatedConv) await syncWorkspaceAction('saveConversation', updatedConv);
      pushToast('Session time proposed.');
    },
    [state.trades, state.conversations, activeUser.id, pushToast]
  );

  const updateSessionStatus = useCallback(
    async (sessionId: string, status: Session['status'], newStartAt?: string) => {
      let updated: Session | null = null;
      setState((prev) => {
        const nextSessions = prev.sessions.map((s) => {
          if (s.id !== sessionId) return s;
          updated = {
            ...s,
            status,
            startAt: newStartAt ?? s.startAt,
            proposedBy: newStartAt && prev.activeUser ? prev.activeUser.id : s.proposedBy,
          };
          return updated;
        });

        let nextTrades = prev.trades;
        if (status === 'completed' && updated) {
          const s = updated as Session;
          nextTrades = prev.trades.map((t) =>
            t.id === s.tradeId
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
      if (updated) await syncWorkspaceAction('saveSession', updated);
      pushToast(`Session ${status}.`);
    },
    [pushToast]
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
      const trade = state.trades.find((t) => t.id === input.tradeId);
      if (!trade || trade.status !== 'completed') {
        pushToast('Reviews can only be submitted after a completed trade.', 'error');
        return;
      }
      if (trade.requesterId !== activeUser.id && trade.recipientId !== activeUser.id) {
        pushToast('Only trade participants can leave a review.', 'error');
        return;
      }
      const already = state.reviews.some(
        (r) => r.tradeId === input.tradeId && r.reviewerId === activeUser.id
      );
      if (already) {
        pushToast('You have already reviewed this trade.', 'error');
        return;
      }

      const review: Review = {
        id: crypto.randomUUID(),
        tradeId: input.tradeId,
        reviewerId: activeUser.id,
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
                  ratingCount: p.ratingCount + 1,
                }
              : p
          ),
        };
      });

      await syncWorkspaceAction('insertReview', review);
      pushToast('Review submitted and partner rating updated.');
    },
    [state.trades, state.reviews, activeUser.id, pushToast]
  );

  const generateRoadmap = useCallback(
    async (params: {
      skillName: string;
      currentLevel: ProficiencyLevel;
      targetGoal: string;
      hoursPerWeek: number;
      tradeId?: string;
    }) => {
      const fallback = buildDeterministicRoadmap({
        userId: activeUser.id,
        tradeId: params.tradeId,
        skillName: params.skillName,
        currentLevel: params.currentLevel,
        targetGoal: params.targetGoal,
        hoursPerWeek: params.hoursPerWeek,
      });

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
    [activeUser.id, pushToast]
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
      const currentlySaved = activeBookmarks.includes(targetUserId);
      setState((prev) => {
        const current = prev.bookmarksByUser[activeUser.id] ?? [];
        const next = currentlySaved
          ? current.filter((id) => id !== targetUserId)
          : [...current, targetUserId];
        return {
          ...prev,
          bookmarksByUser: {
            ...prev.bookmarksByUser,
            [activeUser.id]: next,
          },
        };
      });
      await syncWorkspaceAction('toggleBookmark', {
        targetUserId,
        isBookmarked: !currentlySaved,
      });
      pushToast(currentlySaved ? 'Removed from bookmarks.' : 'Saved to bookmarks.', 'info');
    },
    [activeBookmarks, activeUser.id, pushToast]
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
      const entry: ChallengeEntry = {
        id: crypto.randomUUID(),
        challengeId,
        userId: activeUser.id,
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
            (e) => !(e.challengeId === challengeId && e.userId === activeUser.id)
          ),
        ],
      }));
      await syncWorkspaceAction('upsertChallengeEntry', entry);
      pushToast('Challenge entry recorded and badge unlocked!');
    },
    [activeUser.id, pushToast]
  );

  const toggleBlockUser = useCallback(
    async (targetUserId: string) => {
      const isBlocked = activeBlockedIds.includes(targetUserId);
      setState((prev) => {
        const current = prev.blockedByUser[activeUser.id] ?? [];
        const next = isBlocked
          ? current.filter((id) => id !== targetUserId)
          : [...current, targetUserId];
        return {
          ...prev,
          blockedByUser: { ...prev.blockedByUser, [activeUser.id]: next },
        };
      });
      await syncWorkspaceAction('toggleBlock', { targetUserId });
      pushToast(isBlocked ? 'User unblocked.' : 'User blocked from your Discover feed.', 'info');
    },
    [activeBlockedIds, activeUser.id, pushToast]
  );

  const submitSafetyReport = useCallback(
    async (reportedUserId: string, reason: string, details: string) => {
      const report: SafetyReport = {
        id: crypto.randomUUID(),
        reporterId: activeUser.id,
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
    [activeUser.id, pushToast]
  );

  const updateNotificationPrefs = useCallback(
    (prefs: WorkspaceState['notificationPrefs']) => {
      setState((prev) => ({ ...prev, notificationPrefs: prefs }));
      pushToast('Notification preferences updated.');
    },
    [pushToast]
  );

  return {
    isAuthenticated,
    storageMode,
    supabaseConfigured,
    authSchemaReady,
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
    notificationPrefs: state.notificationPrefs,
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
