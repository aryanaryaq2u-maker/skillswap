import {
  ArrowLeft,
  ArrowLeftRight,
  Calendar,
  Check,
  CheckCheck,
  MessageSquare,
  Search,
  Send,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ChatMessage,
  Conversation,
  SessionFormat,
  Trade,
  UserProfile,
} from '../types/skillswap';
import { countUnreadForConversation } from '../utils/activityHelpers';
import type { PresenceStatusInfo } from '../utils/presence';
import { isPartnerTypingInConversation, type TypingExpiryMap } from '../utils/typing';
import { Avatar } from './Avatar';

interface MessagesViewProps {
  activeUser: UserProfile;
  profiles: UserProfile[];
  trades: Trade[];
  conversations: Conversation[];
  messages: ChatMessage[];
  typingByConversation: TypingExpiryMap;
  initialTradeId?: string | null;
  getPresence: (profileId: string, lastSeenAt?: string) => PresenceStatusInfo;
  onBack?: () => void;
  onSendMessage: (conversationId: string, text: string) => void;
  onTypingChange: (conversationId: string, isTyping: boolean) => void;
  onMarkConversationRead: (conversationId: string) => void;
  onProposeSession: (payload: {
    tradeId: string;
    startAt: string;
    timezone: string;
    durationMinutes: 30 | 45 | 60;
    meetingMode: SessionFormat;
    notes: string;
  }) => void;
}

function formatDayLabel(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((today - target) / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatShortRelativeTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function MessagesView({
  activeUser,
  profiles,
  trades,
  conversations,
  messages,
  typingByConversation,
  initialTradeId,
  getPresence,
  onBack,
  onSendMessage,
  onTypingChange,
  onMarkConversationRead,
  onProposeSession,
}: MessagesViewProps) {
  const userConversations = useMemo(
    () =>
      conversations
        .filter((c) => c.participantIds.includes(activeUser.id))
        .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)),
    [conversations, activeUser.id]
  );

  const [convSearch, setConvSearch] = useState('');
  const [selectedConvId, setSelectedConvId] = useState<string | null>(() => {
    if (initialTradeId) {
      const match = userConversations.find((c) => c.tradeId === initialTradeId);
      if (match) return match.id;
    }
    return userConversations[0]?.id ?? null;
  });

  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktopViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const defaultNextSlot = useMemo(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  }, []);

  const [mobileShowThread, setMobileShowThread] = useState(Boolean(initialTradeId));
  const [draft, setDraft] = useState('');
  const [proposeOpen, setProposeOpen] = useState(false);
  const [startAt, setStartAt] = useState(defaultNextSlot);
  const [durationMinutes, setDurationMinutes] = useState<30 | 45 | 60>(45);
  const [meetingMode, setMeetingMode] = useState<SessionFormat>('online');
  const [sessionNotes, setSessionNotes] = useState('');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const lastTypingSentAtRef = useRef<number>(0);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (initialTradeId) {
      const match = userConversations.find((c) => c.tradeId === initialTradeId);
      if (match) {
        setSelectedConvId(match.id);
        setMobileShowThread(true);
      }
    }
  }, [initialTradeId, userConversations]);

  const filteredConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    if (!q) return userConversations;
    return userConversations.filter((conv) => {
      const partnerId = conv.participantIds.find((id) => id !== activeUser.id);
      const partner = profiles.find((p) => p.id === partnerId);
      const trade = trades.find((t) => t.id === conv.tradeId);
      const haystack = [
        partner?.displayName,
        partner?.username,
        conv.lastMessage,
        trade?.requesterTeachSkill,
        trade?.requesterLearnSkill,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [userConversations, convSearch, activeUser.id, profiles, trades]);

  const activeConv =
    userConversations.find((c) => c.id === selectedConvId) ?? userConversations[0] ?? null;

  const activeTrade = activeConv
    ? trades.find((t) => t.id === activeConv.tradeId)
    : undefined;

  const activePartner = activeConv
    ? profiles.find(
        (p) => p.id === activeConv.participantIds.find((id) => id !== activeUser.id)
      )
    : undefined;

  const activePartnerIsTyping = activeConv
    ? isPartnerTypingInConversation(typingByConversation, activeConv.id, activePartner?.id)
    : false;

  const threadMessages = useMemo(
    () =>
      activeConv
        ? messages
            .filter((m) => m.conversationId === activeConv.id)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        : [],
    [activeConv, messages]
  );

  // Automatically clear unread badges when the thread is actively viewed
  const isThreadVisible = Boolean(activeConv && (isDesktopViewport || mobileShowThread));
  useEffect(() => {
    if (!isThreadVisible || !activeConv) return;
    const unread = countUnreadForConversation(messages, activeConv.id, activeUser.id);
    if (unread > 0) {
      onMarkConversationRead(activeConv.id);
    }
  }, [isThreadVisible, activeConv, messages, activeUser.id, onMarkConversationRead]);

  // Smooth auto-scroll to newest message or typing bubble
  useEffect(() => {
    if (isThreadVisible) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [isThreadVisible, activeConv?.id, threadMessages.length, activePartnerIsTyping]);

  // Disable browser pull-to-refresh while inside Messages
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    const prevHtmlOverscroll = htmlEl.style.overscrollBehaviorY;
    const prevBodyOverscroll = bodyEl.style.overscrollBehaviorY;
    htmlEl.style.overscrollBehaviorY = 'none';
    bodyEl.style.overscrollBehaviorY = 'none';
    return () => {
      htmlEl.style.overscrollBehaviorY = prevHtmlOverscroll;
      bodyEl.style.overscrollBehaviorY = prevBodyOverscroll;
    };
  }, []);

  // Clear typing timer on conversation switch / unmount
  useEffect(() => {
    return () => {
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      if (activeConv?.id) {
        onTypingChange(activeConv.id, false);
      }
    };
  }, [activeConv?.id, onTypingChange]);

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (!activeConv) return;

    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }

    if (!val.trim()) {
      lastTypingSentAtRef.current = 0;
      onTypingChange(activeConv.id, false);
      return;
    }

    const now = Date.now();
    if (now - lastTypingSentAtRef.current > 1400) {
      lastTypingSentAtRef.current = now;
      onTypingChange(activeConv.id, true);
    }

    typingStopTimerRef.current = setTimeout(() => {
      lastTypingSentAtRef.current = 0;
      onTypingChange(activeConv.id, false);
    }, 2500);
  };

  const handleSelectConversation = (convId: string) => {
    setSelectedConvId(convId);
    setMobileShowThread(true);
    onMarkConversationRead(convId);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !draft.trim()) return;
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    lastTypingSentAtRef.current = 0;
    onTypingChange(activeConv.id, false);
    onSendMessage(activeConv.id, draft);
    setDraft('');
  };

  const handlePropose = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrade) return;
    onProposeSession({
      tradeId: activeTrade.id,
      startAt: new Date(startAt).toISOString(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      durationMinutes,
      meetingMode,
      notes: sessionNotes,
    });
    setProposeOpen(false);
    setSessionNotes('');
  };

  const activePartnerPresence = activePartner
    ? getPresence(activePartner.id, activePartner.lastSeenAt)
    : getPresence('');

  if (userConversations.length === 0) {
    return (
      <div
        data-testid="messages-fullscreen-shell"
        className="fixed inset-0 z-40 flex flex-col overscroll-none bg-slate-50 dark:bg-[#090D1E] md:static md:inset-auto md:z-auto md:bg-transparent md:space-y-4"
      >
        <div className="flex items-center gap-3 border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0B1024] px-4 py-3 md:border-b-0 md:bg-transparent md:px-0 md:py-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              data-testid="chat-back-btn"
              className="md:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/[0.04] text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-white/[0.08]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <h1 className="font-display text-xl md:text-2xl font-bold text-slate-900 dark:text-white">
            Messages
          </h1>
        </div>
        <div className="flex-1 flex items-center justify-center p-4 md:block md:p-0">
          <div className="w-full rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#121833] p-8 md:p-10 text-center space-y-3 shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 dark:bg-violet-600/20 text-violet-700 dark:text-violet-300">
              <MessageSquare className="h-5 w-5" />
            </div>
            <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
              No conversations yet
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Chat unlocks automatically whenever you send or receive a skill exchange request.
            </p>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="md:hidden inline-flex min-h-[40px] items-center gap-2 rounded-full bg-violet-600 px-5 text-xs font-semibold text-white hover:bg-violet-500"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to App
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="messages-fullscreen-shell"
      className="fixed inset-0 z-40 flex flex-col overscroll-none bg-slate-50 dark:bg-[#090D1E] md:static md:inset-auto md:z-auto md:bg-transparent md:space-y-4"
    >
      <div
        className={`items-center justify-between border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0B1024] px-4 py-3 md:border-b-0 md:bg-transparent md:px-0 md:py-0 ${
          mobileShowThread ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              data-testid="chat-back-btn"
              className="md:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/[0.04] text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-white/[0.08]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <h1 className="font-display text-xl md:text-2xl font-bold text-slate-900 dark:text-white">
            Messages
          </h1>
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {userConversations.length}{' '}
          {userConversations.length === 1 ? 'conversation' : 'conversations'}
        </span>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 md:gap-4 md:h-[calc(100dvh-7.5rem)] md:min-h-[480px]">
        {/* Conversation List */}
        <section
          aria-label="Conversations"
          className={`h-full min-h-0 lg:col-span-4 flex flex-col bg-white dark:bg-[#121833] md:rounded-2xl md:border md:border-slate-200 dark:md:border-white/[0.08] overflow-hidden shadow-xs ${
            mobileShowThread ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="p-3 border-b border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-[#141C3A]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={convSearch}
                onChange={(e) => setConvSearch(e.target.value)}
                placeholder="Search chats or skills..."
                aria-label="Search conversations"
                className="w-full min-h-[40px] rounded-full border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090D1E] pl-9 pr-8 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
              {convSearch && (
                <button
                  type="button"
                  onClick={() => setConvSearch('')}
                  aria-label="Clear chat search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-none p-2.5 space-y-1.5">
            {filteredConversations.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No conversations match "{convSearch}".
              </p>
            ) : (
              filteredConversations.map((conv) => {
                const partnerId = conv.participantIds.find((id) => id !== activeUser.id);
                const partner = profiles.find((p) => p.id === partnerId);
                const partnerPresence = partner
                  ? getPresence(partner.id, partner.lastSeenAt)
                  : getPresence(partnerId ?? '');
                const trade = trades.find((t) => t.id === conv.tradeId);
                const isSelected = activeConv?.id === conv.id;
                const unreadCount = countUnreadForConversation(
                  messages,
                  conv.id,
                  activeUser.id
                );
                const convPartnerTyping = isPartnerTypingInConversation(
                  typingByConversation,
                  conv.id,
                  partnerId
                );

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => handleSelectConversation(conv.id)}
                    className={`flex w-full items-start gap-3 rounded-2xl p-3 text-left transition-colors ${
                      isSelected
                        ? 'bg-violet-50 border border-violet-300 dark:bg-violet-600/20 dark:border-violet-500/45 shadow-xs'
                        : unreadCount > 0
                        ? 'bg-slate-50 border border-violet-200 hover:bg-slate-100 dark:bg-white/[0.04] dark:border-violet-500/25 dark:hover:bg-white/[0.06]'
                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.04] border border-transparent'
                    }`}
                  >
                    <Avatar
                      name={partner?.displayName ?? partner?.username ?? 'Partner'}
                      src={partner?.photoURL}
                      size="sm"
                      presenceState={partnerPresence.state}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {partner?.displayName ?? partner?.username ?? 'Partner'}
                        </p>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                          {formatShortRelativeTime(conv.lastMessageAt)}
                        </span>
                      </div>

                      {trade && (
                        <p className="text-[11px] font-medium text-violet-700 dark:text-violet-300/90 truncate mt-0.5">
                          {trade.requesterTeachSkill} ↔ {trade.requesterLearnSkill} ·{' '}
                          <span className="capitalize">{trade.status}</span>
                        </p>
                      )}

                      <div className="mt-1 flex items-center justify-between gap-2">
                        {convPartnerTyping ? (
                          <p className="text-xs font-semibold text-violet-600 dark:text-violet-300 truncate">
                            Typing...
                          </p>
                        ) : (
                          <p
                            className={`text-xs truncate ${
                              unreadCount > 0
                                ? 'font-semibold text-slate-900 dark:text-slate-100'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {conv.lastMessage}
                          </p>
                        )}
                        {unreadCount > 0 && (
                          <span
                            data-testid="conv-unread-badge"
                            className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-violet-600 px-1.5 text-[10px] font-bold text-white tabular-nums"
                          >
                            {unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Active Thread */}
        <section
          aria-label="Active chat thread"
          className={`h-full min-h-0 lg:col-span-8 flex flex-col bg-white dark:bg-[#121833] md:rounded-2xl md:border md:border-slate-200 dark:md:border-white/[0.08] overflow-hidden shadow-xs ${
            mobileShowThread ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {activeConv && activeTrade ? (
            <>
              {/* Pinned Instagram-Style Exchange Context Header */}
              <div className="border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#151D3D] px-3.5 py-3 sm:px-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    aria-label="Back to conversations"
                    data-testid="thread-back-btn"
                    className="lg:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/[0.03] text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/[0.08]"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <Avatar
                    name={activePartner?.displayName ?? activePartner?.username ?? 'Partner'}
                    src={activePartner?.photoURL}
                    size="sm"
                    presenceState={activePartnerPresence.state}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {activePartner?.displayName ?? activePartner?.username ?? 'Partner'}
                      </p>
                      {activePartnerIsTyping ? (
                        <span
                          data-testid="chat-header-typing"
                          className="text-[11px] font-semibold text-violet-600 dark:text-violet-300"
                        >
                          typing...
                        </span>
                      ) : (
                        <span className="hidden sm:inline-block rounded-md bg-slate-100 dark:bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium capitalize text-slate-700 dark:text-slate-300">
                          {activeTrade.status}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] sm:text-xs font-medium text-violet-700 dark:text-violet-300 truncate">
                      <ArrowLeftRight className="inline h-3 w-3 mr-1" />
                      {activeTrade.requesterTeachSkill} ↔ {activeTrade.requesterLearnSkill} ·{' '}
                      {activeTrade.sessionCount}×{activeTrade.sessionMinutes}m
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setProposeOpen((prev) => !prev)}
                  aria-label="Propose session"
                  title="Propose session"
                  data-testid="chat-schedule-icon-btn"
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    proposeOpen
                      ? 'border-violet-600 bg-violet-600 text-white'
                      : 'border-slate-200 dark:border-violet-500/40 bg-slate-100 dark:bg-violet-600/20 text-violet-700 dark:text-violet-200 hover:bg-violet-100 dark:hover:bg-violet-600/35'
                  }`}
                >
                  <Calendar className="h-4.5 w-4.5" />
                </button>
              </div>

              {/* Inline Session Proposal Form */}
              {proposeOpen && (
                <form
                  onSubmit={handlePropose}
                  className="border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0D132B] p-3.5 sm:p-4 space-y-3"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Propose Next Session Time
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="datetime-local"
                      value={startAt}
                      onChange={(e) => setStartAt(e.target.value)}
                      required
                      aria-label="Proposed date and time"
                      className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090D1E] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <select
                      value={durationMinutes}
                      onChange={(e) =>
                        setDurationMinutes(Number(e.target.value) as 30 | 45 | 60)
                      }
                      aria-label="Session duration"
                      className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090D1E] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value={30}>30 minutes</option>
                      <option value={45}>45 minutes</option>
                      <option value={60}>60 minutes</option>
                    </select>
                    <select
                      value={meetingMode}
                      onChange={(e) => setMeetingMode(e.target.value as SessionFormat)}
                      aria-label="Meeting format"
                      className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090D1E] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="online">Online</option>
                      <option value="in-person">In-Person</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={sessionNotes}
                      onChange={(e) => setSessionNotes(e.target.value)}
                      placeholder="Topic focus for this session..."
                      className="flex-1 min-w-[180px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090D1E] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => setProposeOpen(false)}
                      className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                    >
                      Send Proposal
                    </button>
                  </div>
                </form>
              )}

              {/* Scrollable Message Feed */}
              <div className="flex-1 overflow-y-auto overscroll-none px-3.5 py-4 sm:px-5 space-y-3 bg-slate-50/90 dark:bg-[#0D132B]/40">
                {threadMessages.map((msg, idx) => {
                  const isMine = msg.senderId === activeUser.id;
                  const prevMsg = idx > 0 ? threadMessages[idx - 1] : null;
                  const showDayDivider =
                    !prevMsg ||
                    formatDayLabel(prevMsg.createdAt) !== formatDayLabel(msg.createdAt);
                  const partnerHasRead =
                    activePartner && msg.readBy.includes(activePartner.id);

                  return (
                    <div key={msg.id} className="space-y-2">
                      {showDayDivider && (
                        <div className="flex items-center justify-center py-1">
                          <span className="rounded-full border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-[#141C3A] px-3 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400 shadow-2xs">
                            {formatDayLabel(msg.createdAt)}
                          </span>
                        </div>
                      )}

                      {msg.messageType === 'status_update' ? (
                        <div className="text-center py-1">
                          <span className="inline-block rounded-xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-white/[0.04] px-3 py-1.5 text-[11px] text-slate-600 dark:text-slate-300 shadow-2xs">
                            {msg.text}
                          </span>
                        </div>
                      ) : (
                        <div
                          className={`flex items-end gap-2 ${
                            isMine ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          {!isMine && (
                            <Avatar
                              name={
                                activePartner?.displayName ?? activePartner?.username ?? 'Partner'
                              }
                              src={activePartner?.photoURL}
                              size="xs"
                            />
                          )}
                          <div
                            className={`flex flex-col max-w-[82%] sm:max-w-[72%] ${
                              isMine ? 'items-end' : 'items-start'
                            }`}
                          >
                            <div
                              data-testid={isMine ? 'sent-message-bubble' : 'received-message-bubble'}
                              className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                                msg.messageType === 'session_proposal'
                                  ? 'border border-violet-300 bg-violet-50 text-violet-950 dark:border-violet-500/40 dark:bg-violet-600/20 dark:text-violet-100'
                                  : isMine
                                  ? 'chat-bubble-mine rounded-br-md bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                                  : 'rounded-bl-md border border-slate-200 bg-white text-slate-900 dark:border-white/[0.07] dark:bg-[#192145] dark:text-slate-100'
                              }`}
                            >
                              <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                            </div>
                            <div
                              className={`mt-1 flex items-center gap-1 px-1 text-[10px] tabular-nums ${
                                isMine
                                  ? 'justify-end text-slate-500 dark:text-slate-400'
                                  : 'justify-start text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              <span>
                                {new Date(msg.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                              {isMine &&
                                (partnerHasRead ? (
                                  <CheckCheck
                                    data-testid="blue-read-tick"
                                    aria-label="Seen by partner"
                                    className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]"
                                  />
                                ) : (
                                  <Check
                                    data-testid="sent-single-tick"
                                    aria-label="Sent"
                                    className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500"
                                  />
                                ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Instagram-style animated 3-dot Typing Indicator Bubble */}
                {activePartnerIsTyping && (
                  <div
                    data-testid="typing-indicator-bubble"
                    className="flex items-end gap-2 justify-start pt-1"
                  >
                    <Avatar
                      name={activePartner?.displayName ?? activePartner?.username ?? 'Partner'}
                      src={activePartner?.photoURL}
                      size="xs"
                    />
                    <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3 shadow-xs dark:border-white/[0.07] dark:bg-[#192145]">
                      <span className="typing-dot h-2 w-2 rounded-full bg-slate-400 dark:bg-slate-300" />
                      <span className="typing-dot typing-dot-2 h-2 w-2 rounded-full bg-slate-400 dark:bg-slate-300" />
                      <span className="typing-dot typing-dot-3 h-2 w-2 rounded-full bg-slate-400 dark:bg-slate-300" />
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Sticky Instagram-Style Composer */}
              <form
                onSubmit={handleSend}
                className="border-t border-slate-200 dark:border-white/[0.08] p-3 sm:px-4 flex items-center gap-2.5 bg-white dark:bg-[#0E142C]"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  onBlur={() => {
                    if (activeConv) {
                      lastTypingSentAtRef.current = 0;
                      onTypingChange(activeConv.id, false);
                    }
                  }}
                  placeholder={`Message ${
                    activePartner?.displayName ?? activePartner?.username ?? 'Partner'
                  }...`}
                  aria-label="Chat message"
                  data-testid="chat-message-input"
                  className="flex-1 min-h-[44px] rounded-full border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#090D1E] px-4 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:border-violet-500 focus:bg-white dark:focus:bg-[#090D1E] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  aria-label="Send message"
                  data-testid="chat-send-btn"
                  className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm hover:from-violet-500 hover:to-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Select a conversation to view messages.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
