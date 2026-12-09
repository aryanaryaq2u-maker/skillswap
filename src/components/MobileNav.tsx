import {
  ArrowLeftRight,
  Bookmark,
  Calendar,
  Compass,
  Database,
  LogOut,
  Map,
  MessageSquare,
  Plus,
  Settings,
  Trophy,
  UserCircle,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { AppView, UserProfile } from '../types/skillswap';
import { Avatar } from './Avatar';

interface MobileNavProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onOpenQuickTrade: () => void;
  onOpenSqlModal: () => void;
  pendingTradesCount: number;
  unreadMessagesCount: number;
  activeUser: UserProfile;
  onLogout: () => void;
}

const VIEW_TITLES: Record<AppView, string> = {
  discover: 'Discover',
  trades: 'My Trades',
  messages: 'Messages',
  schedule: 'Schedule',
  roadmap: 'Roadmaps',
  bookmarks: 'Bookmarks',
  challenges: 'Challenges',
  profile: 'Profile',
  settings: 'Settings',
};

export function MobileNav({
  activeView,
  onSelectView,
  onOpenQuickTrade,
  onOpenSqlModal,
  pendingTradesCount,
  unreadMessagesCount,
  activeUser,
  onLogout,
}: MobileNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const displayLabel = activeUser.displayName || activeUser.username || 'Member';

  const navigate = (view: AppView) => {
    onSelectView(view);
    setMoreOpen(false);
  };

  return (
    <>
      {/* Mobile Top Bar (56px height) */}
      <header className="md:hidden sticky top-0 z-30 grid h-14 grid-cols-3 items-center border-b border-white/[0.08] bg-[#090D1E]/95 px-4 backdrop-blur-md">
        <button
          type="button"
          onClick={() => navigate('discover')}
          className="flex items-center gap-2 min-h-[44px] justify-self-start"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600">
            <ArrowLeftRight className="h-3.5 w-3.5 text-white" />
          </div>
          <span className="font-display text-sm font-bold text-white">SkillSwap</span>
        </button>

        <span className="font-display text-sm font-semibold text-slate-200 truncate text-center">
          {VIEW_TITLES[activeView]}
        </span>

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label="Open account and menu drawer"
          className="flex min-h-[44px] min-w-[44px] items-center justify-end justify-self-end"
        >
          <Avatar
            name={displayLabel}
            src={activeUser.photoURL}
            size="xs"
            availableNow={activeUser.availableNow}
          />
        </button>
      </header>

      {/* Social-Media-Style Fixed Bottom Navigation Bar (64px height) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-white/[0.1] bg-[#0B1024]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid h-16 grid-cols-5 items-center px-1">
          <button
            type="button"
            onClick={() => navigate('discover')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
              activeView === 'discover' ? 'text-violet-400' : 'text-slate-400'
            }`}
          >
            <Compass className="h-5 w-5" />
            <span className="text-[10px] font-medium tracking-tight">Discover</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('trades')}
            className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
              activeView === 'trades' ? 'text-violet-400' : 'text-slate-400'
            }`}
          >
            <div className="relative">
              <ArrowLeftRight className="h-5 w-5" />
              {pendingTradesCount > 0 && (
                <span className="absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] font-bold text-white tabular-nums">
                  {pendingTradesCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium tracking-tight">Trades</span>
          </button>

          {/* Center Social Create / Trade+ Button */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onOpenQuickTrade}
              aria-label="Trade a skill"
              className="flex h-11 w-12 items-center justify-center rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md shadow-violet-950/60 active:scale-95 transition-transform"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => navigate('messages')}
            className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
              activeView === 'messages' ? 'text-violet-400' : 'text-slate-400'
            }`}
          >
            <div className="relative">
              <MessageSquare className="h-5 w-5" />
              {unreadMessagesCount > 0 && (
                <span className="absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadMessagesCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium tracking-tight">Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
              ['schedule', 'roadmap', 'bookmarks', 'challenges', 'profile', 'settings'].includes(
                activeView
              )
                ? 'text-violet-400'
                : 'text-slate-400'
            }`}
          >
            <UserCircle className="h-5 w-5" />
            <span className="text-[10px] font-medium tracking-tight">Menu</span>
          </button>
        </div>
      </nav>

      {/* Mobile Bottom Sheet Menu for Secondary Tabs & Account */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile menu"
        >
          <div className="w-full rounded-t-3xl border-t border-white/10 bg-[#0F152D] px-5 pt-3 pb-8 space-y-4">
            <div className="mx-auto h-1.5 w-10 rounded-full bg-white/20" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Avatar
                  name={displayLabel}
                  src={activeUser.photoURL}
                  size="sm"
                  availableNow={activeUser.availableNow}
                />
                <div>
                  <p className="text-sm font-semibold text-white">{displayLabel}</p>
                  <p className="text-xs text-slate-400">
                    @{activeUser.username} · {activeUser.profileComplete}% profile complete
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close mobile menu"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-slate-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'schedule' as AppView, label: 'Schedule', icon: Calendar },
                { id: 'roadmap' as AppView, label: 'Roadmaps', icon: Map },
                { id: 'bookmarks' as AppView, label: 'Bookmarks', icon: Bookmark },
                { id: 'challenges' as AppView, label: 'Challenges', icon: Trophy },
                { id: 'profile' as AppView, label: 'Edit Profile', icon: UserCircle },
                { id: 'settings' as AppView, label: 'Settings', icon: Settings },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`flex min-h-[46px] items-center gap-2.5 rounded-xl border px-3.5 text-sm font-medium transition-colors ${
                      activeView === item.id
                        ? 'border-violet-500/50 bg-violet-600/20 text-white'
                        : 'border-white/[0.07] bg-white/[0.03] text-slate-200'
                    }`}
                  >
                    <Icon className="h-4 w-4 text-violet-300" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenSqlModal();
                }}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-violet-500/30 bg-violet-600/15 text-xs font-medium text-violet-200"
              >
                <Database className="h-4 w-4" />
                <span>SQL Setup</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onLogout();
                }}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-semibold text-rose-200"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
