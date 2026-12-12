import {
  ArrowLeftRight,
  Bookmark,
  Calendar,
  Compass,
  HelpCircle,
  LogOut,
  Map,
  MessageSquare,
  Moon,
  Settings,
  Sun,
  Trophy,
  UserCircle,
} from 'lucide-react';
import type { AppView, SkillCategory, UserProfile } from '../types/skillswap';
import type { PresenceStatusInfo } from '../utils/presence';
import type { ResolvedTheme, ThemePreference } from '../utils/theme';
import { Avatar } from './Avatar';
import { BrandLogo } from './BrandLogo';

interface SidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onOpenHowItWorks: () => void;
  selectedCategory: SkillCategory;
  onSelectCategory: (cat: SkillCategory) => void;
  categoryCounts: Record<SkillCategory, number>;
  pendingTradesCount: number;
  unreadMessagesCount: number;
  activeUser: UserProfile;
  presence: PresenceStatusInfo;
  resolvedTheme: ResolvedTheme;
  themePreference: ThemePreference;
  onToggleTheme: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: { id: AppView; label: string; icon: typeof Compass }[] = [
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'trades', label: 'My Trades', icon: ArrowLeftRight },
  { id: 'messages', label: 'Messages', icon: MessageSquare },
  { id: 'schedule', label: 'Schedule', icon: Calendar },
  { id: 'roadmap', label: 'Roadmaps', icon: Map },
  { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
  { id: 'challenges', label: 'Challenges', icon: Trophy },
  { id: 'profile', label: 'My Profile', icon: UserCircle },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  activeView,
  onSelectView,
  onOpenHowItWorks,
  selectedCategory,
  onSelectCategory,
  categoryCounts,
  pendingTradesCount,
  unreadMessagesCount,
  activeUser,
  presence,
  resolvedTheme,
  themePreference,
  onToggleTheme,
  onLogout,
}: SidebarProps) {
  const categories = Object.keys(categoryCounts) as SkillCategory[];
  const displayLabel = activeUser.displayName || activeUser.username || 'Member';

  const isDark = resolvedTheme === 'dark';

  return (
    <aside className="hidden md:flex md:sticky md:top-0 md:h-screen w-[212px] lg:w-[240px] shrink-0 flex-col justify-between border-r border-white/[0.07] bg-[#0B1024] px-3.5 lg:px-4 py-4 overflow-y-auto select-none">
      <div className="space-y-4">
        {/* Brand */}
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => onSelectView('discover')}
            className="flex min-w-0 items-center gap-3 px-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-xl"
          >
            <BrandLogo size="sm" />
            <span className="font-display text-lg font-bold tracking-tight text-white truncate">
              SkillSwap
            </span>
          </button>
        </div>

        {/* Primary Navigation */}
        <nav aria-label="Primary navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            const badge =
              item.id === 'trades' && pendingTradesCount > 0
                ? pendingTradesCount
                : item.id === 'messages' && unreadMessagesCount > 0
                ? unreadMessagesCount
                : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-violet-600/20 text-white ring-1 ring-violet-500/35'
                    : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-violet-300' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {badge !== null && (
                  <span className="tabular-nums text-xs font-semibold text-violet-300">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Categories */}
        <div className="pt-2 border-t border-white/[0.06]">
          <p className="px-3 pb-1.5 text-xs font-medium text-slate-500">Categories</p>
          <div className="space-y-0.5 max-h-[116px] overflow-y-auto pr-1">
            {categories.map((cat) => {
              const active = activeView === 'discover' && selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    onSelectCategory(cat);
                    onSelectView('discover');
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-white/[0.07] text-white'
                      : 'text-slate-400 hover:bg-white/[0.03] hover:text-slate-200'
                  }`}
                >
                  <span className="truncate">{cat}</span>
                  <span className="tabular-nums text-slate-500">{categoryCounts[cat]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Appearance, How It Works & Current Account Card */}
      <div className="space-y-2.5 pt-4 border-t border-white/[0.06]">
        <div
          className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.07] bg-[#090D1E] p-1"
          role="group"
          aria-label={`Appearance theme (${themePreference})`}
        >
          <button
            type="button"
            onClick={() => {
              if (isDark) onToggleTheme();
            }}
            aria-pressed={!isDark}
            data-testid="sidebar-theme-light-btn"
            className={`flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all ${
              !isDark
                ? 'bg-violet-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            <span>Light</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isDark) onToggleTheme();
            }}
            aria-pressed={isDark}
            data-testid="sidebar-theme-dark-btn"
            className={`flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all ${
              isDark
                ? 'bg-violet-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            <span>Dark</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenHowItWorks}
          data-testid="sidebar-how-it-works-btn"
          className="flex w-full items-center gap-2.5 rounded-xl border border-violet-500/25 bg-violet-600/15 px-3 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-600/25 transition-colors"
        >
          <HelpCircle className="h-4 w-4 shrink-0 text-violet-300" />
          <span>How SkillSwap Works</span>
        </button>

        <div className="flex items-center gap-2 rounded-xl bg-[#111734] p-2.5 border border-white/[0.06]">
          <button
            type="button"
            onClick={() => onSelectView('profile')}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left hover:opacity-90"
          >
            <Avatar
              name={displayLabel}
              src={activeUser.photoURL}
              size="xs"
              presenceState={presence.state}
              presenceLabel={presence.label}
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">{displayLabel}</p>
              <p className="text-[11px] text-slate-400 truncate">
                @{activeUser.username}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out"
            title="Sign out"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-rose-300 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
