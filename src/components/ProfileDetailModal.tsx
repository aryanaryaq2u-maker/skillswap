import {
  ArrowLeftRight,
  Bookmark,
  CheckCircle2,
  Flag,
  Globe,
  MapPin,
  ShieldAlert,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { MatchExplanation, Review, UserProfile } from '../types/skillswap';
import { computeMatchScore, validateAiMatchJson } from '../utils/matching';
import type { PresenceStatusInfo } from '../utils/presence';
import { Avatar } from './Avatar';

interface ProfileDetailModalProps {
  profile: UserProfile;
  activeUser: UserProfile;
  presence: PresenceStatusInfo;
  reviews: Review[];
  allProfiles: UserProfile[];
  isBookmarked: boolean;
  isBlocked: boolean;
  onClose: () => void;
  onToggleBookmark: () => void;
  onRequestExchange: () => void;
  onToggleBlock: () => void;
  onSubmitReport: (reason: string, details: string) => void;
}

export function ProfileDetailModal({
  profile,
  activeUser,
  presence,
  reviews,
  allProfiles,
  isBookmarked,
  isBlocked,
  onClose,
  onToggleBookmark,
  onRequestExchange,
  onToggleBlock,
  onSubmitReport,
}: ProfileDetailModalProps) {
  const deterministicMatch = computeMatchScore(activeUser, profile);
  const [matchAnalysis, setMatchAnalysis] = useState<MatchExplanation>(deterministicMatch);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Inappropriate behavior');
  const [reportDetails, setReportDetails] = useState('');

  const profileReviews = reviews.filter((r) => r.revieweeId === profile.id);

  const handleAiExplain = async () => {
    setAiLoading(true);
    setAiNote(null);
    try {
      const resp = await fetch('/api/ai/match-explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentUser: activeUser, candidate: profile }),
      });
      if (!resp.ok) {
        throw new Error('AI service unavailable');
      }
      const json = (await resp.json()) as { data?: unknown; fallback?: boolean };
      if (!json.data || json.fallback) {
        throw new Error('AI service unavailable');
      }
      const validated = validateAiMatchJson(json.data, deterministicMatch);
      setMatchAnalysis(validated);
      setAiNote('Explained using Gemini AI');
    } catch {
      setMatchAnalysis(deterministicMatch);
      setAiNote('Using deterministic rule match (AI key/quota unavailable)');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${profile.displayName} profile details`}
    >
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/10 bg-[#10162F] p-6 shadow-2xl space-y-6">
        {/* Top Row */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar
              name={profile.displayName}
              src={profile.photoURL}
              size="lg"
              presenceState={presence.state}
              presenceLabel={presence.label}
            />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-bold text-white">
                  {profile.displayName || profile.username}
                </h2>
                {profile.username && (
                  <span className="inline-flex items-center gap-1 text-xs text-violet-300 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    @{profile.username}
                  </span>
                )}
                <span
                  data-testid="modal-presence-badge"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${presence.badgeClass}`}
                >
                  <span className={`h-2 w-2 rounded-full ${presence.dotClass}`} />
                  <span>{presence.label}</span>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  {profile.ratingAvg > 0 ? profile.ratingAvg.toFixed(1) : 'New'} ({profile.ratingCount} reviews)
                </span>
                <span aria-hidden="true">·</span>
                <span>{profile.completedSwaps} completed swaps</span>
                {profile.locationVisibility !== 'hidden' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {profile.locationLabel}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleBookmark}
              aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark profile'}
              className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                isBookmarked
                  ? 'border-violet-500/50 bg-violet-600/25 text-violet-200'
                  : 'border-white/10 bg-white/[0.04] text-slate-300 hover:text-white'
              }`}
            >
              <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile details"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Bio */}
        <p className="text-sm text-slate-200 leading-relaxed">
          {profile.bio || 'No bio added yet.'}
        </p>

        {/* Profile Match Rating & Compatibility Explanation Box */}
        <div className="rounded-2xl border border-violet-500/25 bg-[#151D3D] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-violet-300">
                Profile Match Rating · {matchAnalysis.score}% (
                {matchAnalysis.matchStrength === 'strong'
                  ? 'Strong match'
                  : matchAnalysis.matchStrength === 'possible'
                  ? 'Good fit'
                  : 'Exploratory'}
                )
              </p>
              {aiNote && <p className="text-[11px] text-slate-400 mt-0.5">{aiNote}</p>}
            </div>
            <button
              type="button"
              onClick={handleAiExplain}
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/35 bg-violet-600/20 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-600/35 disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{aiLoading ? 'Analyzing...' : 'Explain match with AI'}</span>
            </button>
          </div>

          <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className={`h-full rounded-full bg-gradient-to-r transition-all ${
                matchAnalysis.score >= 70
                  ? 'from-emerald-500 to-teal-400'
                  : matchAnalysis.score >= 35
                  ? 'from-violet-500 to-indigo-400'
                  : 'from-slate-500 to-slate-400'
              }`}
              style={{ width: `${Math.max(6, matchAnalysis.score)}%` }}
            />
          </div>

          <ul className="space-y-1.5 text-xs text-slate-200">
            {matchAnalysis.reasons.map((reason, i) => (
              <li key={i} className="leading-relaxed">
                • {reason}
              </li>
            ))}
          </ul>

          {matchAnalysis.questionsToConfirm.length > 0 && (
            <div className="pt-2 border-t border-white/[0.07]">
              <p className="text-[11px] font-medium text-slate-400 mb-1">Confirm before booking:</p>
              <p className="text-xs text-slate-300">
                {matchAnalysis.questionsToConfirm.join(' · ')}
              </p>
            </div>
          )}
        </div>

        {/* Skills Offered vs Wanted */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#121833] p-4 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-400">Can Teach</h3>
            <ul className="space-y-2">
              {profile.teachingSkills.map((s) => (
                <li
                  key={s.name}
                  className="flex items-center justify-between text-sm text-white"
                >
                  <span className="font-medium">{s.name}</span>
                  <span className="text-xs text-violet-300">{s.level}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#121833] p-4 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-400">Wants to Learn</h3>
            <ul className="space-y-2">
              {profile.learningSkills.map((s) => (
                <li
                  key={s.name}
                  className="flex items-center justify-between text-sm text-white"
                >
                  <span className="font-medium">{s.name}</span>
                  <span className="text-xs text-slate-400">{s.level}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Style, Languages, Availability */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs border-t border-white/[0.08] pt-4">
          <div>
            <p className="text-slate-400 mb-1">Preferred Style</p>
            <p className="text-slate-200 leading-relaxed">{profile.preferredStyle}</p>
          </div>
          <div>
            <p className="text-slate-400 mb-1">Languages & Format</p>
            <p className="text-slate-200 inline-flex items-center gap-1">
              <Globe className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              {profile.languages.join(', ')} · {profile.sessionFormats.join(' / ')}
            </p>
          </div>
          <div>
            <p className="text-slate-400 mb-1">Weekly Availability</p>
            <p className="text-slate-200 leading-relaxed">
              {profile.availability.length > 0 ? profile.availability.join(', ') : 'Flexible'}
            </p>
          </div>
        </div>

        {/* Reviews */}
        <div className="space-y-3 border-t border-white/[0.08] pt-4">
          <h3 className="font-display text-sm font-semibold text-white">
            Peer Reviews ({profileReviews.length})
          </h3>
          {profileReviews.length === 0 ? (
            <p className="text-xs text-slate-400">
              No reviews yet — reviews unlock after completing a reciprocal exchange.
            </p>
          ) : (
            <div className="space-y-2.5">
              {profileReviews.map((rev) => {
                const reviewer = allProfiles.find((p) => p.id === rev.reviewerId);
                return (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-white/[0.07] bg-[#121833] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-white">
                        {reviewer?.displayName ?? reviewer?.username ?? 'Skill Partner'}
                      </span>
                      <span className="text-amber-300 tabular-nums">
                        ★ {rev.rating}.0 · Clarity {rev.clarity}/5 · Reliability {rev.reliability}/5
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{rev.comment}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Report form */}
        {reportOpen && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-4 space-y-3">
            <p className="text-xs font-semibold text-rose-200">Report {profile.displayName}</p>
            <select
              aria-label="Report reason"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#090D1E] px-3 py-2 text-xs text-white"
            >
              <option>Inappropriate behavior</option>
              <option>Commercial spam or solicitation</option>
              <option>No-show or misleading skills</option>
            </select>
            <textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              rows={2}
              placeholder="Optional context for safety review..."
              className="w-full rounded-lg border border-white/10 bg-[#090D1E] p-2.5 text-xs text-white placeholder:text-slate-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-3 py-1.5 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onSubmitReport(reportReason, reportDetails);
                  setReportOpen(false);
                  setReportDetails('');
                }}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Submit Report
              </button>
            </div>
          </div>
        )}

        {/* Footer CTAs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setReportOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-rose-300"
            >
              <Flag className="h-3.5 w-3.5" />
              <span>Report</span>
            </button>
            <button
              type="button"
              onClick={onToggleBlock}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-amber-300"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>{isBlocked ? 'Unblock user' : 'Block user'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onRequestExchange}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-6 text-sm font-semibold text-white shadow-md shadow-violet-950/50 hover:from-violet-500 hover:to-indigo-500"
          >
            <ArrowLeftRight className="h-4 w-4" />
            <span>Request skill exchange</span>
          </button>
        </div>
      </div>
    </div>
  );
}
