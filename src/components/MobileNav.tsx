import {
  ArrowLeftRight,
  Bell,
  Bookmark,
  Calendar,
  Compass,
  Download,
  HelpCircle,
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
import type { ActivityNotification, AppView, UserProfile } from '../types/skillswap';
import type { PresenceStatusInfo } from '../utils/presence';
import type { ResolvedTheme, ThemePreference } from '../utils/theme';
import { Avatar } from './Avatar';
import { BrandLogo } from './BrandLogo';
import { ThemeToggleButton } from './ThemeToggleButton';

interface MobileNavProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onOpenQuickTrade: () => void;
  onOpenHowItWorks: () => void;
  pendingTradesCount: number;
  unreadMessagesCount: number;
  notifications: ActivityNotification[];
  unreadNotificationsCount: number;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  activeUser: UserProfile;
  presence: PresenceStatusInfo;
  resolvedTheme: ResolvedTheme;
  themePreference: ThemePreference;
  onToggleTheme: () => void;
  showInstallOption?: boolean;
  onInstallApp?: () => void;
  onLogout: () => void;
}

export function MobileNav({
  activeView,
  onSelectView,
  onOpenQuickTrade,
  onOpenHowItWorks,
  pendingTradesCount,
  unreadMessagesCount,
  notifications,
  unreadNotificationsCount,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  activeUser,
  presence,
  resolvedTheme,
  themePreference,
  onToggleTheme,
  showInstallOption,
  onInstallApp,
  onLogout,
}: MobileNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const displayLabel = activeUser.displayName || activeUser.username || 'Member';
  const totalBellBadge = unreadNotificationsCount || pendingTradesCount;
  const hideChromeForChat = activeView === 'messages';

  const navigate = (view: AppView) => {
    onSelectView(view);
    setMoreOpen(false);
    setNotifOpen(false);
  };

  return (
    <>
      {/* Mobile Top Bar (hidden when full-screen Instagram-style Chat is open) */}
      {!hideChromeForChat && (
        <header
          data-testid="mobile-glass-header"
          className="md:hidden mobile-glass-header fixed top-0 left-0 right-0 z-40 flex h-14 items-center justify-between border-b px-4 backdrop-blur-xl"
        >
          <button
            type="button"
            onClick={() => navigate('discover')}
            className="flex items-center gap-2.5 min-h-[44px]"
          >
            <BrandLogo size="xs" />
            <span className="font-display text-sm font-bold text-white">SkillSwap</span>
          </button>

          <div className="flex items-center justify-end gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Mobile notifications"
                aria-expanded={notifOpen}
                data-testid="mobile-notifications-btn"
                className="theme-icon-btn relative flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-[#121833] text-slate-200 hover:border-violet-400/50 hover:text-white transition-colors"
              >
                <Bell className="h-5 w-5" />
                {totalBellBadge > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] font-bold text-white tabular-nums">
                    {totalBellBadge}
                  </span>
                )}
              </button>
            </div>

            <ThemeToggleButton
              resolvedTheme={resolvedTheme}
              themePreference={themePreference}
              onToggle={onToggleTheme}
              size="md"
              testId="mobile-theme-toggle-btn"
            />
          </div>
        </header>
      )}

      {/* Mobile Notifications Frosted Popover (rendered outside header so backdrop-filter blurs page content) */}
      {!hideChromeForChat && notifOpen && (
        <>
          <div
            className="md:hidden fixed inset-0 z-[35]"
            aria-hidden="true"
            onClick={() => setNotifOpen(false)}
          />
          <div
            data-testid="mobile-notifications-popover"
            role="dialog"
            aria-label="Notifications"
            className="md:hidden glass-popover fixed right-4 top-16 w-72 rounded-2xl border p-3.5 z-50 space-y-2.5"
          >
            <div className="flex items-center justify-between px-1">
              <p className="text-xs font-semibold text-white">Notifications</p>
              {notifications.some((n) => !n.read) && (
                <button
                  type="button"
                  onClick={onMarkAllNotificationsRead}
                  className="text-[11px] font-medium text-violet-300"
                >
                  Mark all read
                </button>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="px-1 py-2 text-xs text-slate-400">
                All caught up on exchanges and messages.
              </p>
            ) : (
              <div className="max-h-60 overflow-y-auto space-y-1.5">
                {notifications.slice(0, 8).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      onMarkNotificationRead(n.id);
                      setNotifOpen(false);
                      if (n.type === 'message') navigate('messages');
                      else if (n.type.startsWith('session_')) navigate('schedule');
                      else navigate('trades');
                    }}
                    className={`w-full rounded-xl border p-2.5 text-left ${
                      n.read
                        ? 'border-white/[0.05] bg-white/[0.02] text-slate-400'
                        : 'border-violet-500/30 bg-violet-600/15 text-slate-100'
                    }`}
                  >
                    <p className="text-xs font-semibold text-white truncate">{n.title}</p>
                    {n.body && (
                      <p className="mt-0.5 text-[11px] text-slate-300 line-clamp-2">{n.body}</p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Social-Media-Style Fixed Bottom Navigation Bar (hidden when full-screen Chat is open) */}
      {!hideChromeForChat && (
        <nav
          aria-label="Mobile bottom navigation"
          data-testid="mobile-glass-footer"
          className="md:hidden mobile-glass-footer fixed bottom-0 left-0 right-0 z-40 border-t backdrop-blur-xl pb-safe"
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
              className="relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-slate-400 transition-colors"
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
              onClick={() => {
                setNotifOpen(false);
                setMoreOpen(true);
              }}
              aria-label="Profile"
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
                ['schedule', 'roadmap', 'bookmarks', 'challenges', 'profile', 'settings'].includes(
                  activeView
                )
                  ? 'text-violet-400'
                  : 'text-slate-400'
              }`}
            >
              <Avatar
                name={displayLabel}
                src={activeUser.photoURL}
                size="xs"
                presenceState={presence.state}
                presenceLabel={presence.label}
              />
              <span className="text-[10px] font-medium tracking-tight">Profile</span>
            </button>
          </div>
        </nav>
      )}

      {/* Mobile Bottom Sheet Menu for Profile & Secondary Tabs */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex items-end glass-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile menu"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoreOpen(false);
          }}
        >
          <div
            data-testid="mobile-profile-sheet"
            className="glass-sheet w-full rounded-t-3xl border-t px-5 pt-3 pb-8 space-y-4"
          >
            <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-400/40 dark:bg-white/25" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Avatar
                  name={displayLabel}
                  src={activeUser.photoURL}
                  size="sm"
                  presenceState={presence.state}
                  presenceLabel={presence.label}
                />
                <div>
                  <p className="text-sm font-semibold text-white">{displayLabel}</p>
                  <p className="text-xs text-slate-400">
                    @{activeUser.username}
                    {activeUser.profileComplete < 100
                      ? ` · ${activeUser.profileComplete}% profile complete`
                      : ''}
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

            <div className="pt-2 border-t border-white/[0.08] space-y-2">
              {showInstallOption && onInstallApp && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onInstallApp();
                  }}
                  data-testid="mobile-profile-install-btn"
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-xs font-semibold text-white shadow-sm hover:from-violet-500 hover:to-indigo-500 transition-all"
                >
                  <Download className="h-4 w-4" />
                  <span>Install SkillSwap App</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenHowItWorks();
                }}
                data-testid="mobile-how-it-works-btn"
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-violet-500/30 bg-violet-600/15 text-xs font-semibold text-violet-200 hover:bg-violet-600/25 transition-colors"
              >
                <HelpCircle className="h-4 w-4" />
                <span>About &amp; How to Use This Site</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onLogout();
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 transition-colors"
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
