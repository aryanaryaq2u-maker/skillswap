import {
  ArrowRight,
  Bell,
  Bookmark,
  Plus,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { EDITABLE_SKILL_CATEGORIES } from '../data/seedData';
import type {
  ActivityNotification,
  MatchExplanation,
  SkillCategory,
  UserProfile,
} from '../types/skillswap';
import {
  INITIAL_DISCOVER_SCROLL_STATE,
  computeDiscoverScrollState,
  type DiscoverScrollState,
} from '../utils/discoverScroll';
import { computeMatchScore, filterProfiles } from '../utils/matching';
import type { PresenceStatusInfo } from '../utils/presence';
import type { ResolvedTheme, ThemePreference } from '../utils/theme';
import { Avatar } from './Avatar';
import { ThemeToggleButton } from './ThemeToggleButton';

interface DiscoverViewProps {
  activeUser: UserProfile;
  profiles: UserProfile[];
  selectedCategory: SkillCategory;
  onSelectCategory: (cat: SkillCategory) => void;
  bookmarkedIds: string[];
  blockedIds: string[];
  getPresence: (profileId: string, lastSeenAt?: string) => PresenceStatusInfo;
  onToggleBookmark: (id: string) => void;
  onOpenProfile: (profile: UserProfile) => void;
  onQuickTrade: (profile?: UserProfile) => void;
  onOpenProfileEditor: () => void;
  onOpenSettings: () => void;
  notifications: ActivityNotification[];
  pendingNotificationsCount: number;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onOpenTrades: () => void;
  onOpenMessages: () => void;
  onOpenSchedule: () => void;
  resolvedTheme: ResolvedTheme;
  themePreference: ThemePreference;
  onToggleTheme: () => void;
}

export function DiscoverView({
  activeUser,
  profiles,
  selectedCategory,
  onSelectCategory,
  bookmarkedIds,
  blockedIds,
  getPresence,
  onToggleBookmark,
  onOpenProfile,
  onQuickTrade,
  onOpenProfileEditor,
  onOpenSettings,
  notifications,
  pendingNotificationsCount,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenTrades,
  onOpenMessages,
  onOpenSchedule,
  resolvedTheme,
  themePreference,
  onToggleTheme,
}: DiscoverViewProps) {
  const myPresence = getPresence(activeUser.id, activeUser.lastSeenAt);
  const [searchQuery, setSearchQuery] = useState('');
  const [availableNowOnly, setAvailableNowOnly] = useState(false);
  const [locationFilter, setLocationFilter] = useState<'all' | 'nearby' | 'remote'>('all');
  const [formatFilter, setFormatFilter] = useState<'all' | 'online' | 'in-person'>('all');
  const [strongMatchesOnly, setStrongMatchesOnly] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const scrollStateRef = useRef<DiscoverScrollState>(INITIAL_DISCOVER_SCROLL_STATE);
  const [scrollUi, setScrollUi] = useState<{
    heroHidden: boolean;
    searchHidden: boolean;
    isScrolled: boolean;
  }>({
    heroHidden: false,
    searchHidden: false,
    isScrolled: false,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleScroll = () => {
      const next = computeDiscoverScrollState(scrollStateRef.current, {
        scrollY: window.scrollY || window.pageYOffset || 0,
        now: Date.now(),
      });
      const prev = scrollStateRef.current;
      scrollStateRef.current = next;
      if (
        next.heroHidden !== prev.heroHidden ||
        next.searchHidden !== prev.searchHidden ||
        next.isScrolled !== prev.isScrolled
      ) {
        setScrollUi({
          heroHidden: next.heroHidden,
          searchHidden: next.searchHidden,
          isScrolled: next.isScrolled,
        });
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const rankedProfiles = useMemo(() => {
    const filtered = filterProfiles(profiles, {
      currentUserId: activeUser.id,
      searchQuery,
      category: selectedCategory,
      availableNowOnly,
      formatFilter,
      locationFilter,
      blockedUserIds: blockedIds,
    });

    const withMatches = filtered.map((candidate) => ({
      candidate,
      match: computeMatchScore(activeUser, candidate),
    }));

    const finalFiltered = strongMatchesOnly
      ? withMatches.filter((item) => item.match.matchStrength === 'strong')
      : withMatches;

    return finalFiltered.sort((a, b) => b.match.score - a.match.score);
  }, [
    profiles,
    activeUser,
    searchQuery,
    selectedCategory,
    availableNowOnly,
    formatFilter,
    locationFilter,
    blockedIds,
    strongMatchesOnly,
  ]);

  const resetFilters = () => {
    setSearchQuery('');
    onSelectCategory('All Skills');
    setAvailableNowOnly(false);
    setLocationFilter('all');
    setFormatFilter('all');
    setStrongMatchesOnly(false);
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedCategory !== 'All Skills' ||
    availableNowOnly ||
    locationFilter !== 'all' ||
    formatFilter !== 'all' ||
    strongMatchesOnly;

  return (
    <div className="relative space-y-6">
      {/* Subtle Hero Ambient Radial Glow (matching Blueprint §3) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 left-1/4 h-72 w-2/3 rounded-full bg-violet-700/15 blur-3xl"
      />

      {/* Scroll-Aware Sticky Search & Action Header Bar */}
      <div
        data-testid="discover-search-bar"
        className={`sticky top-14 md:top-2 z-20 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-2xl border transition-all duration-200 ${
          scrollUi.searchHidden
            ? '-translate-y-full opacity-0 pointer-events-none border-transparent bg-transparent'
            : scrollUi.isScrolled
            ? 'translate-y-0 opacity-100 border-white/10 bg-[#0B1024]/95 px-3 py-2.5 shadow-xl backdrop-blur-md'
            : 'translate-y-0 opacity-100 border-transparent bg-transparent'
        }`}
      >
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search skills, partners, or languages..."
            aria-label="Search skills, partners, or languages"
            className="w-full min-h-[44px] rounded-full border border-white/10 bg-[#121833]/90 pl-10 pr-9 text-sm text-white placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="hidden md:flex items-center gap-3 shrink-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Notifications"
              className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-[#121833] text-slate-300 hover:border-white/20 hover:text-white transition-colors"
            >
              <Bell className="h-4 w-4" />
              {pendingNotificationsCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] font-bold text-white tabular-nums">
                  {pendingNotificationsCount}
                </span>
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-white/10 bg-[#131A35] p-3.5 shadow-2xl z-30 space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-1">
                  <p className="text-xs font-semibold text-white">Notifications</p>
                  {notifications.some((n) => !n.read) && (
                    <button
                      type="button"
                      onClick={onMarkAllNotificationsRead}
                      className="text-[11px] font-medium text-violet-300 hover:text-violet-200"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <p className="px-1 py-2 text-xs text-slate-400 leading-relaxed">
                    {pendingNotificationsCount > 0
                      ? `You have ${pendingNotificationsCount} incoming or active item(s) waiting.`
                      : 'You are all caught up on requests, messages, and sessions.'}
                  </p>
                ) : (
                  <div className="max-h-64 overflow-y-auto space-y-1.5 pr-0.5">
                    {notifications.slice(0, 10).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          onMarkNotificationRead(n.id);
                          setNotifOpen(false);
                          if (n.type === 'message') onOpenMessages();
                          else if (n.type.startsWith('session_')) onOpenSchedule();
                          else onOpenTrades();
                        }}
                        className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                          n.read
                            ? 'border-white/[0.05] bg-white/[0.02] text-slate-400 hover:bg-white/[0.04]'
                            : 'border-violet-500/30 bg-violet-600/15 text-slate-100 hover:bg-violet-600/25'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-white truncate">{n.title}</p>
                          {!n.read && (
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-violet-400" />
                          )}
                        </div>
                        {n.body && (
                          <p className="mt-0.5 text-[11px] text-slate-300 line-clamp-2">
                            {n.body}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    onOpenTrades();
                  }}
                  className="w-full rounded-lg bg-violet-600/25 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-600/35"
                >
                  View My Trades
                </button>
              </div>
            )}
          </div>

          <ThemeToggleButton
            resolvedTheme={resolvedTheme}
            themePreference={themePreference}
            onToggle={onToggleTheme}
            size="sm"
            testId="desktop-theme-toggle-btn"
          />

          <button
            type="button"
            onClick={onOpenProfileEditor}
            aria-label="Edit your profile"
            className="rounded-full ring-1 ring-white/15 hover:ring-violet-400 transition-all"
          >
            <Avatar
              name={activeUser.displayName}
              src={activeUser.photoURL}
              size="sm"
              presenceState={myPresence.state}
              presenceLabel={myPresence.label}
            />
          </button>

          <button
            type="button"
            onClick={() => onQuickTrade()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-md shadow-violet-950/50 hover:from-violet-500 hover:to-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 whitespace-nowrap transition-all"
          >
            <Plus className="h-4 w-4" />
            <span>Trade a skill</span>
          </button>
        </div>
      </div>

      {/* Hero Heading & Current User Reciprocal Context (removed when scrolling to profile details) */}
      <div
        data-testid="discover-hero-section"
        aria-hidden={scrollUi.heroHidden}
        className={
          scrollUi.heroHidden
            ? 'hidden'
            : 'relative flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between pt-1'
        }
      >
        <div className="space-y-2 max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
            Trade skills.
            <br />
            <span className="hero-gradient-text bg-gradient-to-r from-violet-300 via-indigo-200 to-white bg-clip-text text-transparent">
              Grow together.
            </span>
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Your skill is your currency.{' '}
            {activeUser.teachingSkills.length > 0 && activeUser.learningSkills.length > 0 ? (
              <>
                Showing matches for{' '}
                <span className="text-slate-200 font-medium">
                  {activeUser.teachingSkills.map((s) => s.name).join(', ')}
                </span>{' '}
                ↔{' '}
                <span className="text-violet-300 font-medium">
                  {activeUser.learningSkills.map((s) => s.name).join(', ')}
                </span>
                .
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenProfileEditor}
                className="text-violet-300 underline underline-offset-4 hover:text-violet-200"
              >
                Add skills to teach and learn to unlock reciprocal matches
              </button>
            )}
          </p>
        </div>

        {/* Partner Match Count */}
        <div className="flex items-center gap-3 text-xs text-slate-400 tabular-nums">
          <span>
            {rankedProfiles.length} {rankedProfiles.length === 1 ? 'partner' : 'partners'} matched
          </span>
        </div>
      </div>

      {/* Interactive Filter Row */}
      <div className="relative flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            onSelectCategory('All Skills');
            setAvailableNowOnly(false);
            setStrongMatchesOnly(false);
          }}
          className={`min-h-[38px] rounded-full border px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
            selectedCategory === 'All Skills' && !availableNowOnly && !strongMatchesOnly
              ? 'border-violet-500/60 bg-violet-600/25 text-white'
              : 'border-white/10 bg-[#121833] text-slate-300 hover:border-white/20 hover:text-white'
          }`}
        >
          All Skills
        </button>

        <button
          type="button"
          onClick={() => setAvailableNowOnly((prev) => !prev)}
          className={`min-h-[38px] rounded-full border px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
            availableNowOnly
              ? 'border-violet-500/60 bg-violet-600/25 text-white'
              : 'border-white/10 bg-[#121833] text-slate-300 hover:border-white/20 hover:text-white'
          }`}
        >
          Available Now
        </button>

        <button
          type="button"
          onClick={() => setStrongMatchesOnly((prev) => !prev)}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
            strongMatchesOnly
              ? 'border-violet-500/60 bg-violet-600/25 text-white'
              : 'border-white/10 bg-[#121833] text-slate-300 hover:border-white/20 hover:text-white'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-violet-300" />
          <span>Reciprocal Matches</span>
        </button>

        <select
          aria-label="Filter by location"
          value={locationFilter}
          onChange={(e) => setLocationFilter(e.target.value as 'all' | 'nearby' | 'remote')}
          className="min-h-[38px] rounded-full border border-white/10 bg-[#121833] px-3.5 text-xs font-medium text-slate-200 focus:border-violet-500 focus:outline-none"
        >
          <option value="all">Location: Anywhere</option>
          <option value="nearby">Nearby (&le; 25 km)</option>
          <option value="remote">Online Sessions</option>
        </select>

        <select
          aria-label="Filter by session format"
          value={formatFilter}
          onChange={(e) => setFormatFilter(e.target.value as 'all' | 'online' | 'in-person')}
          className="min-h-[38px] rounded-full border border-white/10 bg-[#121833] px-3.5 text-xs font-medium text-slate-200 focus:border-violet-500 focus:outline-none"
        >
          <option value="all">Format: All</option>
          <option value="online">Online Only</option>
          <option value="in-person">In-Person</option>
        </select>

        {/* Mobile category selector */}
        <select
          aria-label="Filter by category"
          value={selectedCategory}
          onChange={(e) => onSelectCategory(e.target.value as SkillCategory)}
          className="md:hidden min-h-[38px] rounded-full border border-white/10 bg-[#121833] px-3.5 text-xs font-medium text-slate-200 focus:border-violet-500 focus:outline-none"
        >
          <option value="All Skills">Category: All</option>
          {EDITABLE_SKILL_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-[38px] px-3 text-xs font-medium text-violet-300 hover:text-violet-200"
          >
            Reset
          </button>
        )}
      </div>

      {/* Responsive Profile Grid */}
      {rankedProfiles.length === 0 ? (
        profiles.filter((p) => p.id !== activeUser.id && !blockedIds.includes(p.id)).length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#121833] p-10 text-center space-y-4">
            <p className="font-display text-base font-semibold text-white">
              No skill partners yet
            </p>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              You are starting cleanly from 0. Complete your profile with skills you teach and want to learn so other members can match with you here.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onOpenProfileEditor}
                className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-violet-600 px-5 text-xs font-semibold text-white hover:bg-violet-500"
              >
                Complete My Profile
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-white/15 bg-white/[0.05] px-5 text-xs font-semibold text-slate-200 hover:bg-white/[0.1]"
              >
                Account & Settings
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/[0.08] bg-[#121833] p-10 text-center space-y-3">
            <p className="font-display text-base font-semibold text-white">
              No matching skill partners found
            </p>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Try clearing your search or widening your location and availability filters to browse all community members.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-violet-600 px-5 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Reset all filters
            </button>
          </div>
        )
      ) : (
        <div
          data-testid="discover-grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4"
        >
          {rankedProfiles.map(({ candidate, match }) => (
            <ProfileCard
              key={candidate.id}
              profile={candidate}
              match={match}
              presence={getPresence(candidate.id, candidate.lastSeenAt)}
              bookmarked={bookmarkedIds.includes(candidate.id)}
              onToggleBookmark={() => onToggleBookmark(candidate.id)}
              onOpenProfile={() => onOpenProfile(candidate)}
              onQuickTrade={() => onQuickTrade(candidate)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface ProfileCardProps {
  profile: UserProfile;
  match: MatchExplanation;
  presence: PresenceStatusInfo;
  bookmarked: boolean;
  onToggleBookmark: () => void;
  onOpenProfile: () => void;
  onQuickTrade: () => void;
}

function ProfileCard({
  profile,
  match,
  presence,
  bookmarked,
  onToggleBookmark,
  onOpenProfile,
  onQuickTrade,
}: ProfileCardProps) {
  const primaryTeach = profile.teachingSkills[0]?.name ?? 'Open to mentoring';
  const primaryWant = profile.learningSkills[0]?.name ?? 'Open to learning';

  const matchBarColor =
    match.score >= 70
      ? 'from-emerald-500 to-teal-400'
      : match.score >= 35
      ? 'from-violet-500 to-indigo-400'
      : 'from-slate-500 to-slate-400';

  const matchBadgeText =
    match.score >= 70
      ? 'text-emerald-300'
      : match.score >= 35
      ? 'text-violet-300'
      : 'text-slate-300';

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#121833] p-4 transition-colors hover:border-violet-500/40">
      <div className="space-y-3.5">
        {/* Card Header: Avatar + Name + Presence + Bookmark */}
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex items-center gap-3 text-left min-w-0 group focus-visible:outline-none"
          >
            <Avatar
              name={profile.displayName || profile.username || 'Member'}
              src={profile.photoURL}
              size="md"
              presenceState={presence.state}
              presenceLabel={presence.label}
            />
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-white truncate group-hover:text-violet-300 transition-colors">
                {profile.displayName || profile.username || 'Member'}
              </h2>
              {(profile.username ||
                (profile.locationVisibility !== 'hidden' && profile.distanceKm !== undefined)) && (
                <p className="text-xs text-slate-400 truncate tabular-nums">
                  {profile.username ? `@${profile.username}` : ''}
                  {profile.username &&
                  profile.locationVisibility !== 'hidden' &&
                  profile.distanceKm !== undefined
                    ? ' · '
                    : ''}
                  {profile.locationVisibility !== 'hidden' && profile.distanceKm !== undefined
                    ? `${profile.distanceKm} km`
                    : ''}
                </p>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={onToggleBookmark}
            aria-label={
              bookmarked
                ? `Remove ${profile.displayName} from bookmarks`
                : `Bookmark ${profile.displayName}`
            }
            aria-pressed={bookmarked}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              bookmarked
                ? 'border-violet-500/50 bg-violet-600/20 text-violet-300'
                : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:text-white'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${bookmarked ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Clean Unboxed Skill Exchange Line (Zero-Pill Rule) */}
        <div className="space-y-1">
          <p className="text-xs font-semibold text-violet-300 truncate">
            Teaches {primaryTeach}
          </p>
          <p className="text-xs text-slate-300 flex items-center gap-1.5 truncate">
            <ArrowRight className="h-3 w-3 shrink-0 text-slate-500" />
            <span className="truncate">Wants {primaryWant}</span>
          </p>
        </div>

        {/* Bio Snippet */}
        <p className="text-xs text-slate-400 leading-relaxed line-clamp-2 min-h-[36px]">
          {profile.bio || 'No bio added yet.'}
        </p>

        {/* Profile Match Rating Meter */}
        <div
          data-testid="profile-match-rating"
          className="space-y-1.5 border-t border-white/[0.06] pt-2.5"
        >
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400 font-medium">Profile Match Rating</span>
            <span className={`font-semibold tabular-nums ${matchBadgeText}`}>
              {match.score}% ·{' '}
              {match.matchStrength === 'strong'
                ? 'Strong Match'
                : match.matchStrength === 'possible'
                ? 'Good Fit'
                : 'Explore'}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${matchBarColor} transition-all`}
              style={{ width: `${Math.max(6, match.score)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Footer: Rating + Action */}
      <div className="mt-4 flex items-center justify-between gap-2 pt-2.5 border-t border-white/[0.06]">
        <div className="flex items-center gap-1.5 text-xs text-slate-300 tabular-nums shrink-0">
          <span className="inline-flex items-center gap-1 font-medium text-amber-300">
            <Star className="h-3.5 w-3.5 fill-current" />
            {profile.ratingAvg > 0 ? profile.ratingAvg.toFixed(1) : 'New'}
          </span>
          <span className="text-slate-500">({profile.completedSwaps})</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenProfile}
            className="min-h-[34px] rounded-lg px-2.5 text-xs font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors"
          >
            Profile
          </button>
          <button
            type="button"
            onClick={onQuickTrade}
            className="min-h-[34px] rounded-lg bg-violet-600/25 border border-violet-500/35 px-3 text-xs font-semibold text-violet-200 hover:bg-violet-600 hover:text-white transition-colors"
          >
            Trade
          </button>
        </div>
      </div>
    </article>
  );
}
