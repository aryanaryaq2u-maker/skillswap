import { ArrowLeft, ArrowLeftRight, Calendar, Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  ChatMessage,
  Conversation,
  SessionFormat,
  Trade,
  UserProfile,
} from '../types/skillswap';
import { Avatar } from './Avatar';

interface MessagesViewProps {
  activeUser: UserProfile;
  profiles: UserProfile[];
  trades: Trade[];
  conversations: Conversation[];
  messages: ChatMessage[];
  initialTradeId?: string | null;
  onSendMessage: (conversationId: string, text: string) => void;
  onProposeSession: (payload: {
    tradeId: string;
    startAt: string;
    timezone: string;
    durationMinutes: 30 | 45 | 60;
    meetingMode: SessionFormat;
    notes: string;
  }) => void;
}

export function MessagesView({
  activeUser,
  profiles,
  trades,
  conversations,
  messages,
  initialTradeId,
  onSendMessage,
  onProposeSession,
}: MessagesViewProps) {
  const userConversations = useMemo(
    () =>
      conversations
        .filter((c) => c.participantIds.includes(activeUser.id))
        .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)),
    [conversations, activeUser.id]
  );

  const [selectedConvId, setSelectedConvId] = useState<string | null>(() => {
    if (initialTradeId) {
      const match = userConversations.find((c) => c.tradeId === initialTradeId);
      if (match) return match.id;
    }
    return userConversations[0]?.id ?? null;
  });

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

  useEffect(() => {
    if (initialTradeId) {
      const match = userConversations.find((c) => c.tradeId === initialTradeId);
      if (match) {
        setSelectedConvId(match.id);
        setMobileShowThread(true);
      }
    }
  }, [initialTradeId, userConversations]);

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

  const threadMessages = activeConv
    ? messages
        .filter((m) => m.conversationId === activeConv.id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    : [];

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !draft.trim()) return;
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

  if (userConversations.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-2xl font-bold text-white">Messages</h1>
        <div className="rounded-2xl border border-white/[0.08] bg-[#121833] p-10 text-center space-y-2">
          <p className="font-display text-base font-semibold text-white">
            No conversations yet
          </p>
          <p className="text-sm text-slate-400">
            Chat unlocks automatically whenever you send or receive a skill exchange request.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-white">Messages</h1>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[560px]">
        {/* Conversation List */}
        <div
          className={`lg:col-span-4 rounded-2xl border border-white/[0.08] bg-[#121833] p-3 space-y-1.5 ${
            mobileShowThread ? 'hidden lg:block' : 'block'
          }`}
        >
          {userConversations.map((conv) => {
            const partnerId = conv.participantIds.find((id) => id !== activeUser.id);
            const partner = profiles.find((p) => p.id === partnerId);
            const trade = trades.find((t) => t.id === conv.tradeId);
            const isSelected = activeConv?.id === conv.id;

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => {
                  setSelectedConvId(conv.id);
                  setMobileShowThread(true);
                }}
                className={`flex w-full items-start gap-3 rounded-xl p-3 text-left transition-colors ${
                  isSelected
                    ? 'bg-violet-600/20 border border-violet-500/40'
                    : 'hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Avatar
                  name={partner?.displayName ?? partner?.username ?? 'Partner'}
                  src={partner?.photoURL}
                  size="sm"
                  availableNow={partner?.availableNow}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white truncate">
                      {partner?.displayName ?? partner?.username ?? 'Partner'}
                    </p>
                    <span className="text-[11px] capitalize text-violet-300 shrink-0">
                      {trade?.status ?? 'active'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 truncate mt-0.5">{conv.lastMessage}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Thread */}
        <div
          className={`lg:col-span-8 flex flex-col rounded-2xl border border-white/[0.08] bg-[#121833] overflow-hidden ${
            mobileShowThread ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {activeConv && activeTrade && (
            <>
              {/* Pinned Exchange Context Header */}
              <div className="border-b border-white/[0.08] bg-[#151D3D] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    aria-label="Back to conversations"
                    className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <Avatar
                    name={activePartner?.displayName ?? activePartner?.username ?? 'Partner'}
                    src={activePartner?.photoURL}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {activePartner?.displayName ?? activePartner?.username ?? 'Partner'}
                    </p>
                    <p className="text-xs text-violet-300 truncate">
                      <ArrowLeftRight className="inline h-3 w-3 mr-1" />
                      {activeTrade.requesterTeachSkill} ↔ {activeTrade.requesterLearnSkill} ·{' '}
                      {activeTrade.sessionCount}×{activeTrade.sessionMinutes}m
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setProposeOpen((prev) => !prev)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-600/20 px-3 text-xs font-semibold text-violet-200 hover:bg-violet-600/35"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Propose Session</span>
                </button>
              </div>

              {/* Inline Session Proposal Form */}
              {proposeOpen && (
                <form
                  onSubmit={handlePropose}
                  className="border-b border-white/[0.08] bg-[#0D132B] p-4 space-y-3"
                >
                  <p className="text-xs font-semibold text-white">Propose Next Session Time</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="datetime-local"
                      value={startAt}
                      onChange={(e) => setStartAt(e.target.value)}
                      required
                      aria-label="Proposed date and time"
                      className="rounded-lg border border-white/10 bg-[#090D1E] px-2.5 py-2 text-xs text-white"
                    />
                    <select
                      value={durationMinutes}
                      onChange={(e) =>
                        setDurationMinutes(Number(e.target.value) as 30 | 45 | 60)
                      }
                      aria-label="Session duration"
                      className="rounded-lg border border-white/10 bg-[#090D1E] px-2.5 py-2 text-xs text-white"
                    >
                      <option value={30}>30 minutes</option>
                      <option value={45}>45 minutes</option>
                      <option value={60}>60 minutes</option>
                    </select>
                    <select
                      value={meetingMode}
                      onChange={(e) => setMeetingMode(e.target.value as SessionFormat)}
                      aria-label="Meeting format"
                      className="rounded-lg border border-white/10 bg-[#090D1E] px-2.5 py-2 text-xs text-white"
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
                      className="flex-1 min-w-[200px] rounded-lg border border-white/10 bg-[#090D1E] px-3 py-2 text-xs text-white placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => setProposeOpen(false)}
                      className="px-3 py-2 text-xs text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                    >
                      Send Proposal
                    </button>
                  </div>
                </form>
              )}

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[380px]">
                {threadMessages.map((msg) => {
                  const isMine = msg.senderId === activeUser.id;
                  if (msg.messageType === 'status_update') {
                    return (
                      <div key={msg.id} className="text-center py-1">
                        <span className="inline-block rounded-lg bg-white/[0.04] px-3 py-1 text-[11px] text-slate-300">
                          {msg.text}
                        </span>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          msg.messageType === 'session_proposal'
                            ? 'border border-violet-500/40 bg-violet-600/20 text-violet-100'
                            : isMine
                            ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                            : 'bg-[#192145] text-slate-100'
                        }`}
                      >
                        <p>{msg.text}</p>
                        <p className="mt-1 text-[10px] opacity-70 tabular-nums">
                          {new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSend}
                className="border-t border-white/[0.08] p-3 flex items-center gap-2 bg-[#0E142C]"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Message ${activePartner?.displayName ?? activePartner?.username ?? 'Partner'}...`}
                  aria-label="Chat message"
                  className="flex-1 min-h-[42px] rounded-xl border border-white/10 bg-[#090D1E] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white hover:bg-violet-500 transition-colors"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
