import { LogOut, Monitor, Moon, Shield, Sun, UserCheck } from 'lucide-react';
import type { SafetyReport, UserProfile } from '../types/skillswap';
import type { ResolvedTheme, ThemePreference } from '../utils/theme';

interface SettingsViewProps {
  activeUser: UserProfile;
  profiles: UserProfile[];
  blockedIds: string[];
  reports: SafetyReport[];
  notificationPrefs: {
    tradeRequests: boolean;
    sessionReminders: boolean;
    messages: boolean;
  };
  onUpdatePrefs: (prefs: {
    tradeRequests: boolean;
    sessionReminders: boolean;
    messages: boolean;
  }) => void;
  themePreference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  onSelectThemePreference: (pref: ThemePreference) => void;
  onUnblockUser: (id: string) => void;
  onLogout: () => void;
}

export function SettingsView({
  activeUser,
  profiles,
  blockedIds,
  reports,
  notificationPrefs,
  onUpdatePrefs,
  themePreference,
  resolvedTheme,
  onSelectThemePreference,
  onUnblockUser,
  onLogout,
}: SettingsViewProps) {
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Settings & Safety</h1>
        <p className="text-sm text-slate-400">
          Manage your signed-in account, notification preferences, and safety rules.
        </p>
      </div>

      {/* Signed-in Username Card */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-white">Account</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Signed in directly with your SkillSwap username and password.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs text-emerald-200">
            <UserCheck className="h-4 w-4 text-emerald-300 shrink-0" />
            <span>
              Signed in as <strong className="text-white">@{activeUser.username}</strong>
              {activeUser.displayName && activeUser.displayName !== activeUser.username
                ? ` (${activeUser.displayName})`
                : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-white hover:bg-rose-500/20 hover:text-rose-200 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </section>

      {/* Appearance / Theme */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-white">Appearance</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Defaults to your device system theme (currently {resolvedTheme}).
            </p>
          </div>
        </div>
        <div
          role="radiogroup"
          aria-label="Theme preference"
          className="grid grid-cols-3 gap-2"
        >
          {(
            [
              { id: 'system', label: 'System', icon: Monitor },
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'dark', label: 'Dark', icon: Moon },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const selected = themePreference === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onSelectThemePreference(opt.id)}
                className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-colors ${
                  selected
                    ? 'border-violet-500/70 bg-violet-600 text-white'
                    : 'border-white/10 bg-[#0D132B] text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Notification Preferences */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-white">Notifications</h2>
        {(
          [
            { key: 'tradeRequests', label: 'Incoming skill exchange requests & counter-offers' },
            { key: 'sessionReminders', label: 'Upcoming session proposals and confirmations' },
            { key: 'messages', label: 'Direct messages from exchange partners' },
          ] as const
        ).map((item) => (
          <label
            key={item.key}
            className="flex items-center justify-between gap-4 py-1 text-sm text-slate-200 cursor-pointer"
          >
            <span>{item.label}</span>
            <input
              type="checkbox"
              checked={notificationPrefs[item.key]}
              onChange={(e) =>
                onUpdatePrefs({ ...notificationPrefs, [item.key]: e.target.checked })
              }
              className="h-4 w-4 rounded border-white/20 bg-[#090D1E] text-violet-600"
            />
          </label>
        ))}
      </section>

      {/* Safety: Blocked Users & Reports */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-violet-300" />
          <h2 className="font-display text-base font-semibold text-white">
            Safety & Blocked Accounts
          </h2>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-400">
            Blocked Users ({blockedIds.length})
          </p>
          {blockedIds.length === 0 ? (
            <p className="text-xs text-slate-500">No blocked users.</p>
          ) : (
            <ul className="space-y-2">
              {blockedIds.map((id) => {
                const u = profiles.find((p) => p.id === id);
                return (
                  <li
                    key={id}
                    className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0D132B] px-3 py-2 text-xs"
                  >
                    <span className="text-white">{u?.displayName ?? u?.username ?? id}</span>
                    <button
                      type="button"
                      onClick={() => onUnblockUser(id)}
                      className="text-violet-300 hover:text-violet-200 font-medium"
                    >
                      Unblock
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="space-y-2 border-t border-white/[0.06] pt-3">
          <p className="text-xs font-medium text-slate-400">
            Submitted Reports ({reports.filter((r) => r.reporterId === activeUser.id).length})
          </p>
          {reports.filter((r) => r.reporterId === activeUser.id).length === 0 ? (
            <p className="text-xs text-slate-500">No safety reports submitted.</p>
          ) : (
            <ul className="space-y-2">
              {reports
                .filter((r) => r.reporterId === activeUser.id)
                .map((r) => {
                  const target = profiles.find((p) => p.id === r.reportedUserId);
                  return (
                    <li
                      key={r.id}
                      className="rounded-xl border border-white/[0.06] bg-[#0D132B] p-3 text-xs text-slate-300"
                    >
                      <span className="font-semibold text-white">
                        {target?.displayName ?? target?.username ?? 'Member'}
                      </span>{' '}
                      · {r.reason} · <span className="capitalize text-amber-300">{r.status}</span>
                    </li>
                  );
                })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
