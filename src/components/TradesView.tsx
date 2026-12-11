import {
  ArrowLeftRight,
  Calendar,
  Check,
  CheckCircle2,
  MessageSquare,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Review, Trade, UserProfile } from '../types/skillswap';
import type { PresenceStatusInfo } from '../utils/presence';
import { Avatar } from './Avatar';

interface TradesViewProps {
  activeUser: UserProfile;
  profiles: UserProfile[];
  trades: Trade[];
  reviews: Review[];
  getPresence: (profileId: string, lastSeenAt?: string) => PresenceStatusInfo;
  onUpdateStatus: (
    tradeId: string,
    status: Trade['status'],
    counterTerms?: {
      sessionCount?: number;
      sessionMinutes?: 30 | 45 | 60;
      goal?: string;
    }
  ) => void;
  onIncrementProgress: (tradeId: string) => void;
  onOpenChat: (tradeId: string) => void;
  onOpenSchedule: (tradeId: string) => void;
  onSubmitReview: (payload: {
    tradeId: string;
    revieweeId: string;
    rating: number;
    clarity: number;
    reliability: number;
    comment: string;
    goalsAchieved: boolean;
  }) => void;
  onBrowseDiscover: () => void;
}

type TradeTab = 'incoming' | 'sent' | 'active' | 'completed';

export function TradesView({
  activeUser,
  profiles,
  trades,
  reviews,
  getPresence,
  onUpdateStatus,
  onIncrementProgress,
  onOpenChat,
  onOpenSchedule,
  onSubmitReview,
  onBrowseDiscover,
}: TradesViewProps) {
  const [tab, setTab] = useState<TradeTab>('incoming');
  const [counteringId, setCounteringId] = useState<string | null>(null);
  const [counterSessions, setCounterSessions] = useState(2);
  const [counterMinutes, setCounterMinutes] = useState<30 | 45 | 60>(45);
  const [counterGoal, setCounterGoal] = useState('');

  const [reviewingTrade, setReviewingTrade] = useState<Trade | null>(null);
  const [rating, setRating] = useState(5);
  const [clarity, setClarity] = useState(5);
  const [reliability, setReliability] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [goalsAchieved, setGoalsAchieved] = useState(true);

  const grouped = useMemo(() => {
    const incoming = trades.filter(
      (t) =>
        (t.recipientId === activeUser.id && t.status === 'pending') ||
        (t.requesterId === activeUser.id && t.status === 'countered')
    );
    const sent = trades.filter(
      (t) =>
        (t.requesterId === activeUser.id && t.status === 'pending') ||
        (t.recipientId === activeUser.id && t.status === 'countered')
    );
    const active = trades.filter(
      (t) =>
        (t.requesterId === activeUser.id || t.recipientId === activeUser.id) &&
        t.status === 'accepted'
    );
    const completed = trades.filter(
      (t) =>
        (t.requesterId === activeUser.id || t.recipientId === activeUser.id) &&
        (t.status === 'completed' || t.status === 'declined' || t.status === 'cancelled')
    );
    return { incoming, sent, active, completed };
  }, [trades, activeUser.id]);

  const currentList = grouped[tab];

  const startCounter = (trade: Trade) => {
    setCounteringId(trade.id);
    setCounterSessions(trade.sessionCount);
    setCounterMinutes(trade.sessionMinutes);
    setCounterGoal(trade.goal);
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingTrade || !reviewComment.trim()) return;
    const partnerId =
      reviewingTrade.requesterId === activeUser.id
        ? reviewingTrade.recipientId
        : reviewingTrade.requesterId;
    onSubmitReview({
      tradeId: reviewingTrade.id,
      revieweeId: partnerId,
      rating,
      clarity,
      reliability,
      comment: reviewComment,
      goalsAchieved,
    });
    setReviewingTrade(null);
    setReviewComment('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">My Trades</h1>
          <p className="text-sm text-slate-400">
            Track incoming requests, active skill swaps, and completed reviews.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Trade status tabs"
          className="flex w-full max-w-full sm:w-auto sm:inline-flex rounded-xl border border-white/10 bg-[#111734] p-1 gap-0.5 sm:gap-1"
        >
          {(
            [
              { id: 'incoming', label: 'Incoming', count: grouped.incoming.length },
              { id: 'sent', label: 'Sent', count: grouped.sent.length },
              { id: 'active', label: 'Active', count: grouped.active.length },
              { id: 'completed', label: 'Completed', count: grouped.completed.length },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`flex-auto sm:flex-none min-h-[38px] flex items-center justify-center gap-0.5 sm:gap-1 rounded-lg px-2 sm:px-3 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                tab === item.id
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <span>{item.label}</span>
              <span className="shrink-0 opacity-85">({item.count})</span>
            </button>
          ))}
        </div>
      </div>

      {currentList.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#121833] p-10 text-center space-y-3">
          <p className="font-display text-base font-semibold text-white">
            No {tab} exchanges yet
          </p>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Browse compatible partners on Discover and send a clear reciprocal skill exchange proposal.
          </p>
          <button
            type="button"
            onClick={onBrowseDiscover}
            className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-violet-600 px-5 text-xs font-semibold text-white hover:bg-violet-500"
          >
            Browse Discover
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {currentList.map((trade) => {
            const isRequester = trade.requesterId === activeUser.id;
            const partnerId = isRequester ? trade.recipientId : trade.requesterId;
            const partner = profiles.find((p) => p.id === partnerId);
            const myTeach = isRequester ? trade.requesterTeachSkill : trade.recipientTeachSkill;
            const myLearn = isRequester ? trade.requesterLearnSkill : trade.recipientLearnSkill;
            const alreadyReviewed = reviews.some(
              (r) => r.tradeId === trade.id && r.reviewerId === activeUser.id
            );

            const partnerPresence = partner
              ? getPresence(partner.id, partner.lastSeenAt)
              : undefined;

            return (
              <article
                key={trade.id}
                className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-center gap-3.5">
                    <Avatar
                      name={partner?.displayName ?? partner?.username ?? 'Partner'}
                      src={partner?.photoURL}
                      size="md"
                      presenceState={partnerPresence?.state}
                      presenceLabel={partnerPresence?.label}
                    />
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-base font-semibold text-white">
                          {partner?.displayName ?? partner?.username ?? 'Partner'}
                        </h2>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs font-medium capitalize text-violet-300">
                          {trade.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">
                        You teach <span className="font-semibold text-white">{myTeach}</span>{' '}
                        <ArrowLeftRight className="inline h-3 w-3 mx-1 text-slate-400" /> You learn{' '}
                        <span className="font-semibold text-emerald-300">{myLearn}</span>
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-400 tabular-nums sm:text-right">
                    <p>
                      {trade.sessionCount} × {trade.sessionMinutes} min · {trade.format}
                    </p>
                    <p className="text-slate-300 font-medium mt-0.5">
                      Progress: {trade.completedSessions} / {trade.sessionCount} sessions
                    </p>
                  </div>
                </div>

                <p className="text-sm text-slate-200 leading-relaxed border-t border-white/[0.06] pt-3">
                  Goal: {trade.goal}
                </p>

                {/* Counter-offer inline editor */}
                {counteringId === trade.id && (
                  <div className="rounded-xl border border-violet-500/30 bg-[#0D132B] p-4 space-y-3">
                    <p className="text-xs font-semibold text-violet-300">Propose Counter-Offer</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <select
                        aria-label="Counter sessions count"
                        value={counterSessions}
                        onChange={(e) => setCounterSessions(Number(e.target.value))}
                        className="rounded-lg border border-white/10 bg-[#090D1E] px-3 py-2 text-xs text-white"
                      >
                        {[1, 2, 3, 4, 5, 6].map((n) => (
                          <option key={n} value={n}>
                            {n} sessions
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Counter session minutes"
                        value={counterMinutes}
                        onChange={(e) =>
                          setCounterMinutes(Number(e.target.value) as 30 | 45 | 60)
                        }
                        className="rounded-lg border border-white/10 bg-[#090D1E] px-3 py-2 text-xs text-white"
                      >
                        <option value={30}>30 min</option>
                        <option value={45}>45 min</option>
                        <option value={60}>60 min</option>
                      </select>
                      <input
                        type="text"
                        value={counterGoal}
                        onChange={(e) => setCounterGoal(e.target.value)}
                        aria-label="Updated goal"
                        className="rounded-lg border border-white/10 bg-[#090D1E] px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setCounteringId(null)}
                        className="px-3 py-1.5 text-xs text-slate-300 hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateStatus(trade.id, 'countered', {
                            sessionCount: counterSessions,
                            sessionMinutes: counterMinutes,
                            goal: counterGoal,
                          });
                          setCounteringId(null);
                        }}
                        className="rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
                      >
                        Send Counter-Offer
                      </button>
                    </div>
                  </div>
                )}

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {((trade.status === 'pending' && !isRequester) ||
                    (trade.status === 'countered' && isRequester)) && (
                    <>
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(trade.id, 'accepted')}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Accept</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startCounter(trade)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>Counter-offer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(trade.id, 'declined')}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-600/15 px-3.5 text-xs font-medium text-rose-200 hover:bg-rose-600/25"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Decline</span>
                      </button>
                    </>
                  )}

                  {trade.status === 'accepted' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenChat(trade.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>Open Chat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSchedule(trade.id)}
                        aria-label="Schedule session"
                        title="Schedule session"
                        className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors"
                      >
                        <Calendar className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onIncrementProgress(trade.id)}
                        disabled={trade.completedSessions >= trade.sessionCount}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Log Session Done</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(trade.id, 'completed')}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-50 dark:bg-emerald-600/20 px-3.5 text-xs font-semibold text-emerald-700 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-600/30"
                      >
                        <span>Mark Trade Complete</span>
                      </button>
                    </>
                  )}

                  {trade.status === 'pending' && isRequester && (
                    <button
                      type="button"
                      onClick={() => onOpenChat(trade.id)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>Open Chat</span>
                    </button>
                  )}

                  {trade.status === 'completed' && !alreadyReviewed && (
                    <button
                      type="button"
                      onClick={() => setReviewingTrade(trade)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-500/20 border border-amber-400/35 px-4 text-xs font-semibold text-amber-200 hover:bg-amber-500/30"
                    >
                      <Star className="h-3.5 w-3.5 fill-current" />
                      <span>Leave Review</span>
                    </button>
                  )}

                  {trade.status === 'completed' && alreadyReviewed && (
                    <span className="text-xs text-emerald-300 font-medium">
                      ✓ Review submitted
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Review Modal */}
      {reviewingTrade && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Submit exchange review"
        >
          <form
            onSubmit={handleReviewSubmit}
            className="w-full max-w-md rounded-3xl border border-white/10 bg-[#10162F] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">
                Rate & Reflect on Exchange
              </h2>
              <button
                type="button"
                onClick={() => setReviewingTrade(null)}
                aria-label="Close review form"
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="rev-overall" className="block text-xs text-slate-400 mb-1">
                  Helpful (1-5)
                </label>
                <select
                  id="rev-overall"
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#090D1E] px-2.5 py-2 text-xs text-white"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} ★
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="rev-clarity" className="block text-xs text-slate-400 mb-1">
                  Clarity (1-5)
                </label>
                <select
                  id="rev-clarity"
                  value={clarity}
                  onChange={(e) => setClarity(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#090D1E] px-2.5 py-2 text-xs text-white"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} / 5
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="rev-reliability" className="block text-xs text-slate-400 mb-1">
                  Reliable (1-5)
                </label>
                <select
                  id="rev-reliability"
                  value={reliability}
                  onChange={(e) => setReliability(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#090D1E] px-2.5 py-2 text-xs text-white"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} / 5
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={goalsAchieved}
                onChange={(e) => setGoalsAchieved(e.target.checked)}
                className="rounded border-white/20 bg-[#090D1E] text-violet-600"
              />
              <span>Agreed learning goals were achieved</span>
            </label>

            <div>
              <label htmlFor="rev-comment" className="block text-xs text-slate-400 mb-1">
                Short Review
              </label>
              <textarea
                id="rev-comment"
                required
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share what went well during your sessions..."
                className="w-full rounded-xl border border-white/10 bg-[#090D1E] p-3 text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewingTrade(null)}
                className="px-4 py-2 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-xs font-semibold text-white"
              >
                Submit Review
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
