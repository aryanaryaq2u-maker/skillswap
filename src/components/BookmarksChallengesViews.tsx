import { Award, Bookmark, CheckCircle2, Plus, Trophy } from 'lucide-react';
import { useState } from 'react';
import type {
  ChallengeEntry,
  CommunityChallenge,
  UserProfile,
} from '../types/skillswap';
import { computeMatchScore } from '../utils/matching';
import type { PresenceStatusInfo } from '../utils/presence';
import { Avatar } from './Avatar';

interface BookmarksViewProps {
  activeUser: UserProfile;
  profiles: UserProfile[];
  bookmarkedIds: string[];
  getPresence: (profileId: string, lastSeenAt?: string) => PresenceStatusInfo;
  onToggleBookmark: (id: string) => void;
  onOpenProfile: (profile: UserProfile) => void;
  onQuickTrade: (profile: UserProfile) => void;
  onBrowseDiscover: () => void;
}

export function BookmarksView({
  activeUser,
  profiles,
  bookmarkedIds,
  getPresence,
  onToggleBookmark,
  onOpenProfile,
  onQuickTrade,
  onBrowseDiscover,
}: BookmarksViewProps) {
  const saved = profiles.filter((p) => bookmarkedIds.includes(p.id));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Bookmarks</h1>
        <p className="text-sm text-slate-400">
          Saved exchange partners you plan to connect with soon.
        </p>
      </div>

      {saved.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#121833] p-10 text-center space-y-3">
          <Bookmark className="h-8 w-8 text-violet-400 mx-auto" />
          <p className="font-display text-base font-semibold text-white">
            No saved partners yet
          </p>
          <p className="text-sm text-slate-400">
            Tap the bookmark icon on any Discover card to keep track of great skill matches.
          </p>
          <button
            type="button"
            onClick={onBrowseDiscover}
            className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-violet-600 px-5 text-xs font-semibold text-white"
          >
            Explore Discover
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {saved.map((p) => {
            const presence = getPresence(p.id, p.lastSeenAt);
            const match = computeMatchScore(activeUser, p);
            return (
              <article
                key={p.id}
                className="rounded-2xl border border-white/[0.08] bg-[#121833] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={p.displayName || p.username || 'Partner'}
                      src={p.photoURL}
                      size="md"
                      presenceState={presence.state}
                      presenceLabel={presence.label}
                    />
                    <div className="min-w-0">
                      <h2 className="font-display text-sm font-semibold text-white truncate">
                        {p.displayName || p.username || 'Partner'}
                      </h2>
                      <p className="text-xs text-violet-300 truncate">
                        Teaches {p.teachingSkills.map((s) => s.name).join(', ') || 'General skills'}
                      </p>
                      <p className={`text-[11px] font-medium ${presence.textClass}`}>
                        {presence.label}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="text-[11px] font-bold text-violet-300 tabular-nums">
                      {match.score}% match
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleBookmark(p.id)}
                      aria-label={`Remove ${p.displayName || p.username || 'Partner'} from bookmarks`}
                      className="text-xs text-slate-400 hover:text-rose-300"
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-400 line-clamp-2">
                  {p.bio || 'No bio added yet.'}
                </p>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(p)}
                    className="min-h-[34px] rounded-lg px-3 text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
                  >
                    View Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickTrade(p)}
                    className="min-h-[34px] rounded-lg bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-500"
                  >
                    Request Trade
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface ChallengesViewProps {
  activeUser: UserProfile;
  challenges: CommunityChallenge[];
  entries: ChallengeEntry[];
  onCreateChallenge: (input: {
    title: string;
    description: string;
    skillTags: string[];
    badgeName: string;
  }) => void;
  onSubmitEntry: (challengeId: string, submissionText: string, proofNotes: string) => void;
}

export function ChallengesView({
  activeUser,
  challenges,
  entries,
  onCreateChallenge,
  onSubmitEntry,
}: ChallengesViewProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [submissionText, setSubmissionText] = useState('');
  const [proofNotes, setProofNotes] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tagsDraft, setTagsDraft] = useState('');
  const [badgeName, setBadgeName] = useState('');

  const userEntries = entries.filter((e) => e.userId === activeUser.id);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    onCreateChallenge({
      title,
      description,
      skillTags: tagsDraft
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      badgeName,
    });
    setTitle('');
    setDescription('');
    setTagsDraft('');
    setBadgeName('');
    setCreateOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Community Challenges</h1>
          <p className="text-sm text-slate-400">
            Create or join weekly teaching challenges, post takeaway notes, and earn community badges.
          </p>
        </div>
        <div className="flex items-center gap-3 self-start sm:self-auto">
          <div className="text-xs font-medium text-violet-300 tabular-nums">
            <Award className="inline h-4 w-4 mr-1" />
            {userEntries.length} badge{userEntries.length === 1 ? '' : 's'} earned
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen((prev) => !prev)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-4 text-xs font-semibold text-white hover:from-violet-500 hover:to-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Challenge</span>
          </button>
        </div>
      </div>

      {createOpen && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-violet-500/30 bg-[#121833] p-5 space-y-3"
        >
          <h2 className="font-display text-sm font-semibold text-white">
            Create Community Challenge
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Challenge title..."
              className="rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2 text-xs text-white placeholder:text-slate-500"
            />
            <input
              type="text"
              value={tagsDraft}
              onChange={(e) => setTagsDraft(e.target.value)}
              placeholder="Skill tags (comma-separated)..."
              className="rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2 text-xs text-white placeholder:text-slate-500"
            />
            <input
              type="text"
              value={badgeName}
              onChange={(e) => setBadgeName(e.target.value)}
              placeholder="Badge name (e.g., Peer Mentor)"
              className="rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2 text-xs text-white placeholder:text-slate-500"
            />
          </div>
          <textarea
            required
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what participants should teach or share..."
            className="w-full rounded-xl border border-white/10 bg-[#090D1E] p-3 text-xs text-white placeholder:text-slate-500"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-violet-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Publish Challenge
            </button>
          </div>
        </form>
      )}

      {challenges.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#121833] p-10 text-center space-y-3">
          <Trophy className="h-8 w-8 text-violet-400 mx-auto" />
          <p className="font-display text-base font-semibold text-white">
            No challenges yet
          </p>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Start from 0 by publishing the first peer-learning challenge for the community.
          </p>
          {!createOpen && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-violet-600 px-5 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Create First Challenge
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {challenges.map((ch) => {
            const myEntry = userEntries.find((e) => e.challengeId === ch.id);
            return (
              <article
                key={ch.id}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-medium text-violet-300">
                      {ch.skillTags.join(' · ')}
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                      <Trophy className="h-3.5 w-3.5" />
                      {ch.badgeName}
                    </span>
                  </div>
                  <h2 className="font-display text-base font-semibold text-white">{ch.title}</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">{ch.description}</p>
                </div>

                {myEntry ? (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-1">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Badge Unlocked: {ch.badgeName}
                    </p>
                    <p className="text-xs text-slate-200">{myEntry.submissionText}</p>
                  </div>
                ) : openId === ch.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!submissionText.trim()) return;
                      onSubmitEntry(ch.id, submissionText, proofNotes);
                      setOpenId(null);
                      setSubmissionText('');
                      setProofNotes('');
                    }}
                    className="space-y-2.5 border-t border-white/[0.06] pt-3"
                  >
                    <textarea
                      required
                      rows={2}
                      value={submissionText}
                      onChange={(e) => setSubmissionText(e.target.value)}
                      placeholder="What did you teach or practice?"
                      className="w-full rounded-xl border border-white/10 bg-[#090D1E] p-2.5 text-xs text-white placeholder:text-slate-500"
                    />
                    <input
                      type="text"
                      value={proofNotes}
                      onChange={(e) => setProofNotes(e.target.value)}
                      placeholder="Optional session notes or link"
                      className="w-full rounded-xl border border-white/10 bg-[#090D1E] px-2.5 py-2 text-xs text-white placeholder:text-slate-500"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setOpenId(null)}
                        className="px-2.5 py-1.5 text-xs text-slate-400"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Submit & Earn Badge
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setOpenId(ch.id)}
                    className="w-full min-h-[38px] rounded-xl border border-violet-500/40 bg-violet-600/20 text-xs font-semibold text-violet-200 hover:bg-violet-600 hover:text-white transition-colors"
                  >
                    Join & Post Proof
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
