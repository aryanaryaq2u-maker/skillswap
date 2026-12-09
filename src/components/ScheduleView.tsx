import { Calendar, Check, Clock, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Session, SessionFormat, Trade, UserProfile } from '../types/skillswap';
import { Avatar } from './Avatar';

interface ScheduleViewProps {
  activeUser: UserProfile;
  profiles: UserProfile[];
  trades: Trade[];
  sessions: Session[];
  initialTradeId?: string | null;
  onProposeSession: (payload: {
    tradeId: string;
    startAt: string;
    timezone: string;
    durationMinutes: 30 | 45 | 60;
    meetingMode: SessionFormat;
    notes: string;
  }) => void;
  onUpdateSessionStatus: (
    sessionId: string,
    status: Session['status'],
    newStartAt?: string
  ) => void;
}

export function ScheduleView({
  activeUser,
  profiles,
  trades,
  sessions,
  initialTradeId,
  onProposeSession,
  onUpdateSessionStatus,
}: ScheduleViewProps) {
  const activeTrades = useMemo(
    () =>
      trades.filter(
        (t) =>
          (t.requesterId === activeUser.id || t.recipientId === activeUser.id) &&
          t.status === 'accepted'
      ),
    [trades, activeUser.id]
  );

  const userSessions = useMemo(
    () =>
      sessions
        .filter((s) => s.participantIds.includes(activeUser.id))
        .sort((a, b) => a.startAt.localeCompare(b.startAt)),
    [sessions, activeUser.id]
  );

  const defaultNextSlot = useMemo(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  }, []);

  const [formOpen, setFormOpen] = useState(Boolean(initialTradeId));
  const [tradeId, setTradeId] = useState(initialTradeId || activeTrades[0]?.id || '');
  const [startAt, setStartAt] = useState(defaultNextSlot);
  const [durationMinutes, setDurationMinutes] = useState<30 | 45 | 60>(45);
  const [meetingMode, setMeetingMode] = useState<SessionFormat>('online');
  const [notes, setNotes] = useState('');
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(defaultNextSlot);

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const targetTradeId = tradeId || activeTrades[0]?.id;
    if (!targetTradeId) return;
    onProposeSession({
      tradeId: targetTradeId,
      startAt: new Date(startAt).toISOString(),
      timezone,
      durationMinutes,
      meetingMode,
      notes,
    });
    setFormOpen(false);
    setNotes('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Schedule</h1>
          <p className="text-sm text-slate-400">
            Propose and confirm 30–60 minute skill exchange sessions. Timezone: {timezone}
          </p>
        </div>

        {activeTrades.length > 0 && (
          <button
            type="button"
            onClick={() => setFormOpen((prev) => !prev)}
            className="inline-flex min-h-[40px] items-center gap-2 self-start rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-4 text-xs font-semibold text-white hover:from-violet-500 hover:to-indigo-500"
          >
            <Plus className="h-4 w-4" />
            <span>Propose Session</span>
          </button>
        )}
      </div>

      {formOpen && activeTrades.length > 0 && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-violet-500/30 bg-[#121833] p-5 space-y-4"
        >
          <h2 className="font-display text-sm font-semibold text-white">
            Propose New Exchange Session
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              aria-label="Select active exchange"
              value={tradeId || activeTrades[0]?.id}
              onChange={(e) => setTradeId(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2.5 text-xs text-white"
            >
              {activeTrades.map((t) => {
                const partnerId =
                  t.requesterId === activeUser.id ? t.recipientId : t.requesterId;
                const partner = profiles.find((p) => p.id === partnerId);
                return (
                  <option key={t.id} value={t.id}>
                    {partner?.displayName}: {t.requesterTeachSkill} ↔ {t.requesterLearnSkill}
                  </option>
                );
              })}
            </select>
            <input
              type="datetime-local"
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
              required
              aria-label="Session date and time"
              className="rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2.5 text-xs text-white"
            />
            <select
              aria-label="Session length"
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value) as 30 | 45 | 60)}
              className="rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2.5 text-xs text-white"
            >
              <option value={30}>30 minutes</option>
              <option value={45}>45 minutes</option>
              <option value={60}>60 minutes</option>
            </select>
            <select
              aria-label="Session mode"
              value={meetingMode}
              onChange={(e) => setMeetingMode(e.target.value as SessionFormat)}
              className="rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2.5 text-xs text-white"
            >
              <option value="online">Online</option>
              <option value="in-person">In-Person</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Session agenda (e.g., 20m demo + 25m practice)"
              className="flex-1 min-w-[220px] rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2.5 text-xs text-white placeholder:text-slate-500"
            />
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-3 py-2 text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-violet-600 px-5 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Send Session Proposal
            </button>
          </div>
        </form>
      )}

      {userSessions.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#121833] p-10 text-center space-y-2">
          <Calendar className="h-8 w-8 text-violet-400 mx-auto" />
          <p className="font-display text-base font-semibold text-white">
            No scheduled sessions yet
          </p>
          <p className="text-sm text-slate-400">
            Accept an exchange request or propose a session time from an active trade.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {userSessions.map((session) => {
            const partnerId = session.participantIds.find((id) => id !== activeUser.id);
            const partner = profiles.find((p) => p.id === partnerId);
            const trade = trades.find((t) => t.id === session.tradeId);
            const isProposer = session.proposedBy === activeUser.id;
            const dateStr = new Date(session.startAt).toLocaleString(undefined, {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            });

            return (
              <article
                key={session.id}
                className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-3"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3.5">
                    <Avatar
                      name={partner?.displayName ?? partner?.username ?? 'Partner'}
                      src={partner?.photoURL}
                      size="md"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-semibold text-white">
                          Session with {partner?.displayName ?? partner?.username ?? 'Partner'}
                        </h3>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs font-medium capitalize text-violet-300">
                          {session.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 tabular-nums mt-0.5">
                        <Clock className="inline h-3.5 w-3.5 mr-1 text-slate-400" />
                        {dateStr} ({session.durationMinutes} min · {session.meetingMode} ·{' '}
                        {session.timezone})
                      </p>
                    </div>
                  </div>

                  {trade && (
                    <p className="text-xs text-slate-400">
                      {trade.requesterTeachSkill} ↔ {trade.requesterLearnSkill}
                    </p>
                  )}
                </div>

                {session.notes && (
                  <p className="text-xs text-slate-300 border-t border-white/[0.06] pt-2.5">
                    Agenda: {session.notes}
                  </p>
                )}

                {rescheduleId === session.id && (
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <input
                      type="datetime-local"
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      aria-label="New suggested time"
                      className="rounded-lg border border-white/10 bg-[#090D1E] px-3 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSessionStatus(
                          session.id,
                          'proposed',
                          new Date(rescheduleDate).toISOString()
                        );
                        setRescheduleId(null);
                      }}
                      className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Send New Time
                    </button>
                    <button
                      type="button"
                      onClick={() => setRescheduleId(null)}
                      className="text-xs text-slate-400 hover:text-white px-2"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {session.status === 'proposed' && !isProposer && (
                    <button
                      type="button"
                      onClick={() => onUpdateSessionStatus(session.id, 'confirmed')}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Confirm Time</span>
                    </button>
                  )}

                  {(session.status === 'proposed' || session.status === 'confirmed') && (
                    <>
                      <button
                        type="button"
                        onClick={() => setRescheduleId(session.id)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
                      >
                        Suggest Another Time
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateSessionStatus(session.id, 'completed')}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-600/20 px-3.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-600/30"
                      >
                        Mark Completed
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateSessionStatus(session.id, 'cancelled')}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-600/15 px-3 text-xs font-medium text-rose-200 hover:bg-rose-600/25"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Cancel</span>
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
