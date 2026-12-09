import { ArrowLeftRight, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { SessionFormat, UserProfile } from '../types/skillswap';
import { Avatar } from './Avatar';

interface ExchangeBuilderModalProps {
  activeUser: UserProfile;
  candidates: UserProfile[];
  initialPartner?: UserProfile | null;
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

export function ExchangeBuilderModal({
  activeUser,
  candidates,
  initialPartner,
  onClose,
  onSubmit,
}: ExchangeBuilderModalProps) {
  const availablePartners = candidates.filter((c) => c.id !== activeUser.id);
  const [partnerId, setPartnerId] = useState<string>(
    initialPartner?.id ?? availablePartners[0]?.id ?? ''
  );

  const selectedPartner =
    availablePartners.find((p) => p.id === partnerId) ?? availablePartners[0];

  const myTeachOptions = activeUser.teachingSkills.map((s) => s.name);
  const partnerTeachOptions = selectedPartner?.teachingSkills.map((s) => s.name) ?? [];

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
    }
  }, [partnerId, selectedPartner, activeUser.learningSkills]);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Propose skill exchange"
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-white/10 bg-[#10162F] p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Propose Skill Exchange
            </h2>
            <p className="text-xs text-slate-400">
              Agree on clear reciprocal terms and small finishable sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exchange builder"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {availablePartners.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#121833] p-6 text-center space-y-3">
            <p className="font-display text-sm font-semibold text-white">
              No exchange partners available yet
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Your workspace is starting from 0. Once another member creates an account and adds skills, you can propose a reciprocal trade here.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[38px] items-center justify-center rounded-full bg-violet-600 px-5 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Got it
            </button>
          </div>
        ) : (
          <>
            {/* Partner Selector */}
            <div className="space-y-1.5">
              <label htmlFor="exchange-partner" className="block text-xs font-medium text-slate-300">
                Exchange Partner
              </label>
              <div className="flex items-center gap-3">
                {selectedPartner && (
                  <Avatar name={selectedPartner.displayName || selectedPartner.username || 'Partner'} src={selectedPartner.photoURL} size="sm" />
                )}
                <select
                  id="exchange-partner"
                  value={partnerId}
                  onChange={(e) => setPartnerId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  {availablePartners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.displayName || p.username || 'Partner'} — Teaches{' '}
                      {p.teachingSkills.length > 0
                        ? p.teachingSkills.map((s) => s.name).join(', ')
                        : 'Open to mentoring'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Two-way Skill Picker */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="i-can-teach" className="block text-xs font-medium text-slate-300">
                  I can teach
                </label>
                <select
                  id="i-can-teach"
                  value={teachSkill}
                  onChange={(e) => setTeachSkill(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  {myTeachOptions.length > 0 ? (
                    myTeachOptions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))
                  ) : (
                    <option value="General Mentoring">General Mentoring</option>
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="i-want-to-learn" className="block text-xs font-medium text-slate-300">
                  I want to learn
                </label>
                <select
                  id="i-want-to-learn"
                  value={learnSkill}
                  onChange={(e) => setLearnSkill(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  {partnerTeachOptions.length > 0 ? (
                    partnerTeachOptions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))
                  ) : (
                    <option value="Custom Topic">Custom Topic</option>
                  )}
                </select>
              </div>
            </div>

            {/* Concrete Goal */}
            <div className="space-y-1.5">
              <label htmlFor="exchange-goal" className="block text-xs font-medium text-slate-300">
                Concrete Exchange Goal
              </label>
              <input
                id="exchange-goal"
                type="text"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="e.g., Complete 2 guided sessions toward a shared project goal"
                className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            {/* Sessions, Duration, Format */}
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="session-count" className="block text-xs font-medium text-slate-300">
                  Sessions
                </label>
                <select
                  id="session-count"
                  value={sessionCount}
                  onChange={(e) => setSessionCount(Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-sm text-white tabular-nums"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'session' : 'sessions'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="session-minutes" className="block text-xs font-medium text-slate-300">
                  Duration
                </label>
                <select
                  id="session-minutes"
                  value={sessionMinutes}
                  onChange={(e) => setSessionMinutes(Number(e.target.value) as 30 | 45 | 60)}
                  className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-sm text-white tabular-nums"
                >
                  <option value={30}>30 min</option>
                  <option value={45}>45 min</option>
                  <option value={60}>60 min</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="session-format" className="block text-xs font-medium text-slate-300">
                  Format
                </label>
                <select
                  id="session-format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as SessionFormat)}
                  className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-sm text-white"
                >
                  <option value="online">Online</option>
                  <option value="in-person">In-Person</option>
                </select>
              </div>
            </div>

            {/* Two-Way Summary */}
            <div className="rounded-2xl border border-violet-500/30 bg-violet-600/10 p-4 space-y-1">
              <p className="text-[11px] font-semibold text-violet-300">Two-Way Exchange Summary</p>
              <p className="text-sm font-medium text-white">
                “I teach <span className="text-violet-300">{teachSkill}</span> in exchange for learning{' '}
                <span className="text-emerald-300">{learnSkill}</span>”
              </p>
              <p className="text-xs text-slate-300 tabular-nums">
                {sessionCount} × {sessionMinutes}-minute {format} sessions with{' '}
                {selectedPartner?.displayName ?? selectedPartner?.username ?? 'Partner'} · Zero cash payment
              </p>
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-rose-400">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-full px-4 text-sm font-medium text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-6 text-sm font-semibold text-white hover:from-violet-500 hover:to-indigo-500"
              >
                <ArrowLeftRight className="h-4 w-4" />
                <span>Send Exchange Request</span>
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
