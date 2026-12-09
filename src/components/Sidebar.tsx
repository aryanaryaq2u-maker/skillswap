import {
  ArrowLeftRight,
  Bookmark,
  Calendar,
  Compass,
  Database,
  LogOut,
  Map,
  MessageSquare,
  Settings,
  Trophy,
  UserCircle,
} from 'lucide-react';
import type { AppView, SkillCategory, UserProfile } from '../types/skillswap';
import { Avatar } from './Avatar';

interface SidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  selectedCategory: SkillCategory;
  onSelectCategory: (cat: SkillCategory) => void;
  categoryCounts: Record<SkillCategory, number>;
  pendingTradesCount: number;
  unreadMessagesCount: number;
  activeUser: UserProfile;
  onOpenSqlModal: () => void;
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
  selectedCategory,
  onSelectCategory,
  categoryCounts,
  pendingTradesCount,
  unreadMessagesCount,
  activeUser,
  onOpenSqlModal,
  onLogout,
}: SidebarProps) {
  const categories = Object.keys(categoryCounts) as SkillCategory[];
  const displayLabel = activeUser.displayName || activeUser.username || 'Member';

  return (
    <aside className="hidden md:flex w-[240px] shrink-0 flex-col justify-between border-r border-white/[0.07] bg-[#0B1024] px-4 py-5 select-none">
      <div className="space-y-6">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectView('discover')}
          className="flex w-full items-center gap-3 px-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-xl"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 shadow-sm shadow-violet-900/40">
            <ArrowLeftRight className="h-4.5 w-4.5 text-white" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white">
            SkillSwap
          </span>
        </button>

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
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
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
          <p className="px-3 pb-2 text-xs font-medium text-slate-500">Categories</p>
          <div className="space-y-0.5 max-h-[165px] overflow-y-auto pr-1">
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

      {/* Bottom Supabase SQL Shortcut & Current Account Card */}
      <div className="space-y-3 pt-4 border-t border-white/[0.06]">
        <div className="rounded-2xl bg-gradient-to-br from-violet-600/18 to-indigo-700/15 p-3.5 border border-violet-500/20">
          <p className="text-xs font-medium text-slate-200 leading-relaxed">
            Share what you know. Learn what inspires you.
          </p>
          <button
            type="button"
            onClick={onOpenSqlModal}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-white/[0.07] px-2.5 py-1.5 text-xs font-medium text-violet-200 hover:bg-white/[0.12] transition-colors"
          >
            <Database className="h-3.5 w-3.5" />
            <span>Supabase SQL Setup</span>
          </button>
        </div>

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
              availableNow={activeUser.availableNow}
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">{displayLabel}</p>
              <p className="text-[11px] text-slate-400 truncate">
                @{activeUser.username} · {activeUser.profileComplete}%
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
