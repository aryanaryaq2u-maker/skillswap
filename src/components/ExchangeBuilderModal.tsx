import { ArrowLeftRight, Calendar, Check, Clock, Sparkles, Users, Video, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { SessionFormat, UserProfile } from '../types/skillswap';
import { computeMatchScore } from '../utils/matching';
import type { PresenceStatusInfo } from '../utils/presence';
import { Avatar } from './Avatar';

interface ExchangeBuilderModalProps {
  activeUser: UserProfile;
  candidates: UserProfile[];
  initialPartner?: UserProfile | null;
  getPresence?: (profileId: string, lastSeenAt?: string) => PresenceStatusInfo;
  onClose: () => void;
  onSubmit: (payload: {
    recipientId: string;
    requesterTeachSkill: string;
    requesterLearnSkill: string;
    goal: string;
    sessionCount: number;
    sessionMinutes: 30 | 45 | 60;
    format: SessionFormat;
  }) => void;
}

const GOAL_STARTERS = [
  '2 guided hands-on practice sessions',
  'Build a small starter project together',
  'Portfolio review & practical feedback',
];

export function ExchangeBuilderModal({
  activeUser,
  candidates,
  initialPartner,
  getPresence,
  onClose,
  onSubmit,
}: ExchangeBuilderModalProps) {
  const availablePartners = candidates.filter((c) => c.id !== activeUser.id);
  const [partnerId, setPartnerId] = useState<string>(
    initialPartner?.id ?? availablePartners[0]?.id ?? ''
  );

  const selectedPartner =
    availablePartners.find((p) => p.id === partnerId) ?? availablePartners[0];

  const myTeachOptions = useMemo(
    () =>
      activeUser.teachingSkills.length > 0
        ? activeUser.teachingSkills.map((s) => s.name)
        : ['General Mentoring'],
    [activeUser.teachingSkills]
  );

  const partnerTeachOptions = useMemo(
    () =>
      selectedPartner && selectedPartner.teachingSkills.length > 0
        ? selectedPartner.teachingSkills.map((s) => s.name)
        : ['Custom Topic'],
    [selectedPartner]
  );

  const [teachSkill, setTeachSkill] = useState<string>(myTeachOptions[0] ?? 'General Mentoring');
  const [learnSkill, setLearnSkill] = useState<string>(
    partnerTeachOptions[0] ?? 'Custom Topic'
  );
  const [goal, setGoal] = useState('');
  const [sessionCount, setSessionCount] = useState(2);
  const [sessionMinutes, setSessionMinutes] = useState<30 | 45 | 60>(45);
  const [format, setFormat] = useState<SessionFormat>('online');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedPartner && selectedPartner.teachingSkills.length > 0) {
      const firstShared = selectedPartner.teachingSkills.find((ts) =>
        activeUser.learningSkills.some(
          (ls) => ls.name.toLowerCase() === ts.name.toLowerCase()
        )
      );
      setLearnSkill(firstShared?.name ?? selectedPartner.teachingSkills[0].name);
    } else {
      setLearnSkill('Custom Topic');
    }
  }, [partnerId, selectedPartner, activeUser.learningSkills]);

  const partnerMatch = useMemo(
    () => (selectedPartner ? computeMatchScore(activeUser, selectedPartner) : null),
    [activeUser, selectedPartner]
  );

  const partnerPresence =
    selectedPartner && getPresence
      ? getPresence(selectedPartner.id, selectedPartner.lastSeenAt)
      : undefined;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPartner) {
      setError('Please wait until another partner joins to propose a trade.');
      return;
    }
    if (!teachSkill.trim() || !learnSkill.trim()) {
      setError('Both offered and requested skills are required.');
      return;
    }
    if (goal.trim().length < 6) {
      setError('Please add a concrete learning goal (at least 6 characters).');
      return;
    }
    setError(null);
    onSubmit({
      recipientId: selectedPartner.id,
      requesterTeachSkill: teachSkill.trim(),
      requesterLearnSkill: learnSkill.trim(),
      goal: goal.trim(),
      sessionCount,
      sessionMinutes,
      format,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Propose skill exchange"
    >
      <form
        onSubmit={handleSubmit}
        data-testid="exchange-builder-modal"
        className="max-h-[92dvh] w-full sm:max-w-xl flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10162F] shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-[#141C3A] px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm">
              <ArrowLeftRight className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                Propose Skill Exchange
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Set reciprocal skills, session plan, and shared goal.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exchange builder"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {availablePartners.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#121833] p-6 text-center space-y-3">
              <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                No exchange partners available yet
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Your workspace is starting from 0. Once another member creates an account and adds skills, you can propose a reciprocal trade here.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-violet-600 px-5 text-xs font-semibold text-white hover:bg-violet-500"
              >
                Got it
              </button>
            </div>
          ) : (
            <>
              {/* Partner Card + Selector */}
              <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0D132B] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="exchange-partner"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Exchange Partner
                  </label>
                  {partnerMatch && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 dark:text-violet-300 tabular-nums">
                      <Sparkles className="h-3 w-3" />
                      {partnerMatch.score}% Match Rating
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {selectedPartner && (
                    <Avatar
                      name={selectedPartner.displayName || selectedPartner.username || 'Partner'}
                      src={selectedPartner.photoURL}
                      size="md"
                      presenceState={partnerPresence?.state}
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <select
                      id="exchange-partner"
                      value={partnerId}
                      onChange={(e) => setPartnerId(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090D1E] px-3 text-sm font-medium text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
                    >
                      {availablePartners.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.displayName || p.username || 'Partner'} (@{p.username || 'member'})
                        </option>
                      ))}
                    </select>
                    {selectedPartner && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate px-0.5">
                        Teaches:{' '}
                        {selectedPartner.teachingSkills.length > 0
                          ? selectedPartner.teachingSkills.map((s) => s.name).join(', ')
                          : 'Open to mentoring'}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Instagram-Solid Two-Way Skill Swap Cards */}
              <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Left: You Teach */}
                <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#121833] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="i-can-teach"
                      className="text-xs font-semibold text-violet-700 dark:text-violet-300"
                    >
                      You Teach
                    </label>
                    <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      Offered
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {myTeachOptions.slice(0, 4).map((skill) => {
                      const active = teachSkill === skill;
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => setTeachSkill(skill)}
                          className={`inline-flex min-h-[30px] items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-all ${
                            active
                              ? 'border-violet-600 bg-violet-600 text-white shadow-xs'
                              : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#090D1E] text-slate-700 dark:text-slate-300 hover:border-violet-400'
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                          <span>{skill}</span>
                        </button>
                      );
                    })}
                  </div>

                  <input
                    id="i-can-teach"
                    type="text"
                    value={teachSkill}
                    onChange={(e) => setTeachSkill(e.target.value)}
                    placeholder="Or type custom skill..."
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090D1E] px-3 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
                  />
                </div>

                {/* Right: You Learn */}
                <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#121833] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="i-want-to-learn"
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      You Learn
                    </label>
                    <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      Requested
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {partnerTeachOptions.slice(0, 4).map((skill) => {
                      const active = learnSkill === skill;
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => setLearnSkill(skill)}
                          className={`inline-flex min-h-[30px] items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-all ${
                            active
                              ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                              : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#090D1E] text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                          <span>{skill}</span>
                        </button>
                      );
                    })}
                  </div>

                  <input
                    id="i-want-to-learn"
                    type="text"
                    value={learnSkill}
                    onChange={(e) => setLearnSkill(e.target.value)}
                    placeholder="Or type topic to learn..."
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090D1E] px-3 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Concrete Goal with Quick Starters */}
              <div className="space-y-2">
                <label
                  htmlFor="exchange-goal"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Concrete Exchange Goal
                </label>
                <input
                  id="exchange-goal"
                  type="text"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="e.g., Complete 2 guided sessions toward a shared project goal"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090D1E] px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-violet-500 focus:bg-white dark:focus:bg-[#090D1E] focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {GOAL_STARTERS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => setGoal(starter)}
                      className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-violet-400 hover:text-violet-700 dark:hover:text-violet-200 transition-colors"
                    >
                      + {starter}
                    </button>
                  ))}
                </div>
              </div>

              {/* Solid Segmented Controls: Sessions, Duration, Format */}
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <Calendar className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                    Number of Sessions
                  </span>
                  <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Number of sessions">
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setSessionCount(n)}
                        className={`min-h-[40px] rounded-xl border text-xs font-semibold tabular-nums transition-all ${
                          sessionCount === n
                            ? 'border-violet-600 bg-violet-600 text-white shadow-xs'
                            : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090D1E] text-slate-700 dark:text-slate-300 hover:border-violet-400'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <Clock className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                      Session Length
                    </span>
                    <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Session duration">
                      {([30, 45, 60] as const).map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setSessionMinutes(mins)}
                          className={`min-h-[40px] rounded-xl border text-xs font-semibold tabular-nums transition-all ${
                            sessionMinutes === mins
                              ? 'border-violet-600 bg-violet-600 text-white shadow-xs'
                              : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090D1E] text-slate-700 dark:text-slate-300 hover:border-violet-400'
                          }`}
                        >
                          {mins} min
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <Video className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                      Format
                    </span>
                    <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Session format">
                      <button
                        type="button"
                        onClick={() => setFormat('online')}
                        className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-all ${
                          format === 'online'
                            ? 'border-violet-600 bg-violet-600 text-white shadow-xs'
                            : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090D1E] text-slate-700 dark:text-slate-300 hover:border-violet-400'
                        }`}
                      >
                        <Video className="h-3.5 w-3.5" />
                        <span>Video</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormat('in-person')}
                        className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-all ${
                          format === 'in-person'
                            ? 'border-violet-600 bg-violet-600 text-white shadow-xs'
                            : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090D1E] text-slate-700 dark:text-slate-300 hover:border-violet-400'
                        }`}
                      >
                        <Users className="h-3.5 w-3.5" />
                        <span>In-Person</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Solid Two-Way Exchange Summary */}
              <div className="rounded-2xl border border-violet-200 dark:border-violet-500/30 bg-violet-50/90 dark:bg-violet-600/15 p-4 space-y-1.5">
                <p className="text-[11px] font-bold tracking-wide text-violet-700 dark:text-violet-300">
                  Exchange Summary
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                  You teach{' '}
                  <span className="text-violet-700 dark:text-violet-300">{teachSkill}</span> in
                  exchange for learning{' '}
                  <span className="text-emerald-700 dark:text-emerald-300">{learnSkill}</span>
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  {sessionCount} × {sessionMinutes}-minute{' '}
                  {format === 'online' ? 'video' : 'in-person'} sessions with{' '}
                  {selectedPartner?.displayName || selectedPartner?.username || 'Partner'} · Zero
                  cash payment
                </p>
              </div>

              {error && (
                <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {error}
                </p>
              )}
            </>
          )}
        </div>

        {availablePartners.length > 0 && (
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#0F152D] px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-full px-4 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="exchange-submit-btn"
              className="inline-flex min-h-[44px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-6 text-sm font-semibold text-white shadow-sm hover:from-violet-500 hover:to-indigo-500 transition-all"
            >
              <ArrowLeftRight className="h-4 w-4" />
              <span>Send Exchange Request</span>
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
