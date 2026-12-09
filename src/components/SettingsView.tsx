import { Database, LogIn, LogOut, RotateCcw, Shield } from 'lucide-react';
import { useState } from 'react';
import type { SafetyReport, UserProfile } from '../types/skillswap';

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
  supabaseConnected: boolean;
  authUserEmail: string | null;
  onUpdatePrefs: (prefs: {
    tradeRequests: boolean;
    sessionReminders: boolean;
    messages: boolean;
  }) => void;
  onUnblockUser: (id: string) => void;
  onOpenSqlModal: () => void;
  onResetDemo: () => void;
  onSignInSupabase: (
    email: string,
    password: string,
    displayName?: string,
    isSignUp?: boolean
  ) => Promise<{ error?: string }>;
  onSignOutSupabase: () => void;
}

export function SettingsView({
  activeUser,
  profiles,
  blockedIds,
  reports,
  notificationPrefs,
  supabaseConnected,
  authUserEmail,
  onUpdatePrefs,
  onUnblockUser,
  onOpenSqlModal,
  onResetDemo,
  onSignInSupabase,
  onSignOutSupabase,
}: SettingsViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    const res = await onSignInSupabase(email, password, displayName, isSignUp);
    if (res.error) setAuthError(res.error);
    setAuthBusy(false);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Settings & Safety</h1>
        <p className="text-sm text-slate-400">
          Manage notifications, blocked accounts, Supabase connection, and account privacy.
        </p>
      </div>

      {/* Supabase Auth & Database Card */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Supabase Database & Authentication
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {supabaseConnected
                ? authUserEmail
                  ? `Connected & signed in as ${authUserEmail}`
                  : 'Supabase connected — sign in or create an account to sync your data.'
                : 'Using local browser persistence. Connect Supabase to sync live PostgreSQL & Auth.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSqlModal}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-violet-500/40 bg-violet-600/20 px-3.5 text-xs font-semibold text-violet-200 hover:bg-violet-600/35"
          >
            <Database className="h-3.5 w-3.5" />
            <span>View SQL Editor Code</span>
          </button>
        </div>

        {authUserEmail ? (
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
            <span className="text-xs text-emerald-200">
              Active Supabase session: {authUserEmail}
            </span>
            <button
              type="button"
              onClick={onSignOutSupabase}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleAuth} className="space-y-3 pt-2 border-t border-white/[0.06]">
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setIsSignUp(false)}
                className={`font-semibold ${!isSignUp ? 'text-violet-300 underline' : 'text-slate-400'}`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setIsSignUp(true)}
                className={`font-semibold ${isSignUp ? 'text-violet-300 underline' : 'text-slate-400'}`}
              >
                Create Account
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {isSignUp && (
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="John Doe"
                  required
                  className="rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2 text-xs text-white"
                />
              )}
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="john.doe@example.com"
                required
                className="rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2 text-xs text-white"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 chars)"
                required
                className="rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2 text-xs text-white"
              />
            </div>
            {authError && <p className="text-xs text-rose-400">{authError}</p>}
            <button
              type="submit"
              disabled={authBusy}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>{isSignUp ? 'Sign Up with Supabase' : 'Sign In with Supabase'}</span>
            </button>
          </form>
        )}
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
                    <span className="text-white">{u?.displayName ?? id}</span>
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
                        {target?.displayName ?? 'John Doe'}
                      </span>{' '}
                      · {r.reason} · <span className="capitalize text-amber-300">{r.status}</span>
                    </li>
                  );
                })}
            </ul>
          )}
        </div>
      </section>

      {/* Local Workspace Reset */}
      <div className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#121833] p-5">
        <div>
          <p className="text-sm font-semibold text-white">Reset Local Workspace</p>
          <p className="text-xs text-slate-400">
            Clear saved local data and reset everything back to 0.
          </p>
        </div>
        <button
          type="button"
          onClick={onResetDemo}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-slate-200 hover:bg-white/[0.08]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset to 0</span>
        </button>
      </div>
    </div>
  );
}
