import { useCallback, useEffect, useMemo, useState } from 'react';
import { createBlankUserProfile } from '../data/seedData';
import {
  fetchSupabaseProfiles,
  getSupabaseClient,
  insertSupabaseChallenge,
  insertSupabaseChallengeEntry,
  insertSupabaseMessage,
  insertSupabaseReport,
  insertSupabaseReview,
  isSupabaseClientConfigured,
  saveSupabaseConversation,
  saveSupabaseRoadmap,
  saveSupabaseSession,
  saveSupabaseTrade,
  setSupabaseSchemaReady,
  toggleSupabaseBookmark,
  upsertSupabaseProfile,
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

const STORAGE_KEY = 'skillswap_state_v2';

interface PersistedState {
  activeUser: UserProfile;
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

function createInitialState(): PersistedState {
  return {
    activeUser: createBlankUserProfile(),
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

function loadPersistedState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const initial = createInitialState();
    return {
      ...initial,
      ...parsed,
      activeUser: parsed.activeUser?.id ? parsed.activeUser : initial.activeUser,
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      trades: Array.isArray(parsed.trades) ? parsed.trades : [],
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
      roadmaps: Array.isArray(parsed.roadmaps) ? parsed.roadmaps : [],
      challenges: Array.isArray(parsed.challenges) ? parsed.challenges : [],
      challengeEntries: Array.isArray(parsed.challengeEntries) ? parsed.challengeEntries : [],
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
    };
  } catch {
    return createInitialState();
  }
}

export interface ToastNotice {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export function useSkillSwapState() {
  const [state, setState] = useState<PersistedState>(() => loadPersistedState());
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [supabaseConnected, setSupabaseConnected] = useState<boolean>(isSupabaseClientConfigured);
  const [authUserEmail, setAuthUserEmail] = useState<string | null>(null);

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
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in private windows
    }
  }, [state]);

  useEffect(() => {
    let mounted = true;
    async function syncSupabase() {
      if (!isSupabaseClientConfigured) return;
      const sb = getSupabaseClient();
      if (!sb) return;
      try {
        const healthRes = await fetch('/api/health');
        const health = (await healthRes.json()) as { schemaReady?: boolean };
        setSupabaseSchemaReady(Boolean(health.schemaReady));
        if (!health.schemaReady) {
          if (mounted) setSupabaseConnected(false);
          return;
        }
        if (mounted) setSupabaseConnected(true);
        const { data: sessionData } = await sb.auth.getSession();
        const sessionUser = sessionData.session?.user;
        if (mounted && sessionUser?.email) {
          setAuthUserEmail(sessionUser.email);
        }
        const remoteProfiles = await fetchSupabaseProfiles();
        if (mounted && remoteProfiles) {
          const ownProfile = sessionUser
            ? remoteProfiles.find(
                (p) => p.authUserId === sessionUser.id || p.email === sessionUser.email
              )
            : undefined;
          setState((prev) => ({
            ...prev,
            profiles: remoteProfiles,
            activeUser: ownProfile ?? prev.activeUser,
          }));
        }
      } catch {
        // Keep clean local fallback
      }
    }
    syncSupabase();
    return () => {
      mounted = false;
    };
  }, []);

  const activeUser = state.activeUser;

  const activeBookmarks = useMemo(
    () => state.bookmarksByUser[activeUser.id] ?? [],
    [state.bookmarksByUser, activeUser.id]
  );

  const activeBlockedIds = useMemo(
    () => state.blockedByUser[activeUser.id] ?? [],
    [state.blockedByUser, activeUser.id]
  );

  const updateProfile = useCallback(
    async (updated: UserProfile) => {
      const complete = computeProfileCompletion(updated);
      const nextProfile: UserProfile = { ...updated, profileComplete: complete, isDemo: false };
      setState((prev) => ({
        ...prev,
        activeUser: nextProfile,
        profiles: prev.profiles.some((p) => p.id === nextProfile.id)
          ? prev.profiles.map((p) => (p.id === nextProfile.id ? nextProfile : p))
          : prev.profiles,
      }));
      const res = await upsertSupabaseProfile(nextProfile);
      if (res.error) {
        pushToast(`Saved locally (Supabase sync note: ${res.error})`, 'info');
      } else {
        pushToast('Profile saved and completion updated.');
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
      const now = new Date().toISOString();
      const tradeId = crypto.randomUUID ? crypto.randomUUID() : `trade-${Date.now()}`;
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

      const convId = crypto.randomUUID ? crypto.randomUUID() : `conv-${Date.now()}`;
      const newConv: Conversation = {
        id: convId,
        tradeId,
        participantIds: [activeUser.id, input.recipientId],
        lastMessage: `Proposed exchange: ${input.requesterTeachSkill} ↔ ${input.requesterLearnSkill}`,
        lastMessageAt: now,
      };

      const introMsg: ChatMessage = {
        id: crypto.randomUUID ? crypto.randomUUID() : `msg-${Date.now()}`,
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

      await saveSupabaseTrade(newTrade);
      await saveSupabaseConversation(newConv);
      await insertSupabaseMessage(introMsg);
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
        if (conv && updatedTrade) {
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
            id: crypto.randomUUID ? crypto.randomUUID() : `msg-${Date.now()}`,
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
          if (nextActiveUser.id === t.requesterId || nextActiveUser.id === t.recipientId) {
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

      if (updatedTrade) await saveSupabaseTrade(updatedTrade);
      if (updatedConv) await saveSupabaseConversation(updatedConv);
      if (statusMsg) await insertSupabaseMessage(statusMsg);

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
      if (updated) await saveSupabaseTrade(updated);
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
        id: crypto.randomUUID ? crypto.randomUUID() : `msg-${Date.now()}`,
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
      await insertSupabaseMessage(msg);
      if (updatedConv) await saveSupabaseConversation(updatedConv);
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
        id: crypto.randomUUID ? crypto.randomUUID() : `session-${Date.now()}`,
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
          id: crypto.randomUUID ? crypto.randomUUID() : `msg-${Date.now() + 1}`,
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

      await saveSupabaseSession(session);
      if (proposalMsg) await insertSupabaseMessage(proposalMsg);
      if (updatedConv) await saveSupabaseConversation(updatedConv);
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
            proposedBy: newStartAt ? prev.activeUser.id : s.proposedBy,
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
      if (updated) await saveSupabaseSession(updated);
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
        id: crypto.randomUUID ? crypto.randomUUID() : `rev-${Date.now()}`,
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

      await insertSupabaseReview(review);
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
      await saveSupabaseRoadmap(result);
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
    await saveSupabaseRoadmap(updated);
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
      await toggleSupabaseBookmark(activeUser.id, targetUserId, !currentlySaved);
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
        id: crypto.randomUUID ? crypto.randomUUID() : `ch-${Date.now()}`,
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
      await insertSupabaseChallenge(challenge);
      pushToast('Community challenge created.');
    },
    [pushToast]
  );

  const submitChallengeEntry = useCallback(
    async (challengeId: string, submissionText: string, proofNotes: string) => {
      const entry: ChallengeEntry = {
        id: crypto.randomUUID ? crypto.randomUUID() : `ce-${Date.now()}`,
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
      await insertSupabaseChallengeEntry(entry);
      pushToast('Challenge entry recorded and badge unlocked!');
    },
    [activeUser.id, pushToast]
  );

  const toggleBlockUser = useCallback(
    (targetUserId: string) => {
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
      pushToast(isBlocked ? 'User unblocked.' : 'User blocked from your Discover feed.', 'info');
    },
    [activeBlockedIds, activeUser.id, pushToast]
  );

  const submitSafetyReport = useCallback(
    async (reportedUserId: string, reason: string, details: string) => {
      const report: SafetyReport = {
        id: crypto.randomUUID ? crypto.randomUUID() : `rep-${Date.now()}`,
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
      await insertSupabaseReport(report);
      pushToast('Safety report submitted for review.');
    },
    [activeUser.id, pushToast]
  );

  const updateNotificationPrefs = useCallback(
    (prefs: PersistedState['notificationPrefs']) => {
      setState((prev) => ({ ...prev, notificationPrefs: prefs }));
      pushToast('Notification preferences updated.');
    },
    [pushToast]
  );

  const resetWorkspace = useCallback(() => {
    const fresh = createInitialState();
    setState(fresh);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem('skillswap_state_v1');
    pushToast('Workspace cleared and reset to 0.', 'info');
  }, [pushToast]);

  const signInWithSupabase = useCallback(
    async (email: string, password: string, displayName?: string, isSignUp?: boolean) => {
      const sb = getSupabaseClient();
      if (!sb) {
        pushToast('Configure Supabase URL & Anon Key first to use live Auth.', 'info');
        return { error: 'Supabase not configured' };
      }
      if (isSignUp) {
        const { data, error } = await sb.auth.signUp({ email, password });
        if (error) return { error: error.message };
        if (data.user) {
          setAuthUserEmail(data.user.email ?? email);
          const newProfile = createBlankUserProfile({
            id: crypto.randomUUID ? crypto.randomUUID() : `user-${Date.now()}`,
            authUserId: data.user.id,
            displayName: displayName?.trim() || 'John Doe',
            email,
            emailVerified: Boolean(data.user.email_confirmed_at),
            profileComplete: 25,
          });
          await upsertSupabaseProfile(newProfile);
          setState((prev) => ({
            ...prev,
            profiles: [newProfile, ...prev.profiles.filter((p) => p.id !== newProfile.id)],
            activeUser: newProfile,
          }));
          pushToast('Account created! Add your skills to get started.');
        }
        return {};
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) return { error: error.message };
        if (data.user) {
          setAuthUserEmail(data.user.email ?? email);
          const matched = state.profiles.find(
            (p) => p.authUserId === data.user?.id || p.email === data.user?.email
          );
          if (matched) {
            setState((prev) => ({ ...prev, activeUser: matched }));
          }
          pushToast(`Signed in as ${data.user.email}`);
        }
        return {};
      }
    },
    [state.profiles, pushToast]
  );

  const signOutSupabase = useCallback(async () => {
    const sb = getSupabaseClient();
    if (sb) {
      await sb.auth.signOut();
    }
    setAuthUserEmail(null);
    setState((prev) => ({ ...prev, activeUser: createBlankUserProfile() }));
    pushToast('Signed out.', 'info');
  }, [pushToast]);

  return {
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
    supabaseConnected,
    authUserEmail,
    dismissToast,
    pushToast,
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
    resetWorkspace,
    signInWithSupabase,
    signOutSupabase,
  };
}
