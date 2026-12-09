import {
  ArrowLeftRight,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Sparkles,
  User,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  evaluatePasswordStrength,
  normalizeUsername,
  validateSignupInputs,
  validateUsername,
} from '../utils/authValidation';

interface AuthGateProps {
  onLogin: (username: string, password: string) => Promise<{ error?: string }>;
  onSignup: (input: {
    username: string;
    password: string;
    confirmPassword: string;
    displayName?: string;
  }) => Promise<{ error?: string }>;
  onOpenSqlModal: () => void;
  supabaseConfigured: boolean;
  authSchemaReady: boolean;
}

export function AuthGate({
  onLogin,
  onSignup,
  onOpenSqlModal,
  supabaseConfigured,
  authSchemaReady,
}: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass1, setShowPass1] = useState(false);
  const [showPass2, setShowPass2] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const usernameCheck = useMemo(() => validateUsername(username), [username]);
  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const passwordsMatch =
    password.length > 0 && confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const switchMode = (next: 'login' | 'signup') => {
    setMode(next);
    setError(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'login') {
      const u = validateUsername(username);
      if (!u.valid) {
        setError(u.error ?? 'Enter a valid username.');
        return;
      }
      if (!password) {
        setError('Please enter your password.');
        return;
      }
      setBusy(true);
      const res = await onLogin(u.normalized, password);
      if (res.error) setError(res.error);
      setBusy(false);
      return;
    }

    const check = validateSignupInputs({
      username,
      password,
      confirmPassword,
    });
    if (!check.valid) {
      setError(check.error ?? 'Please check your account details.');
      return;
    }

    setBusy(true);
    const res = await onSignup({
      username: check.normalizedUsername,
      password,
      confirmPassword,
      displayName: displayName.trim() || undefined,
    });
    if (res.error) setError(res.error);
    setBusy(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#090D1E] via-[#0C1127] to-[#111633] text-slate-100 flex flex-col justify-between px-4 py-8 sm:px-6 lg:px-12">
      <div className="mx-auto w-full max-w-5xl flex-1 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left Brand & Value Proposition */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 shadow-lg shadow-violet-950/60">
                <ArrowLeftRight className="h-5 w-5 text-white" />
              </div>
              <span className="font-display text-2xl font-bold tracking-tight text-white">
                SkillSwap
              </span>
            </div>

            <div className="space-y-3">
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
                Trade skills directly.
                <br />
                <span className="bg-gradient-to-r from-violet-300 via-indigo-200 to-white bg-clip-text text-transparent">
                  Zero email clutter.
                </span>
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg">
                Sign in with your username and password to match with reciprocal learners,
                coordinate 1-on-1 practice sessions, and track structured learning roadmaps.
              </p>
            </div>

            <div className="hidden sm:grid grid-cols-1 gap-3 pt-2 border-t border-white/[0.08] max-w-md text-xs text-slate-300">
              <div className="flex items-start gap-2.5">
                <KeyRound className="h-4 w-4 text-violet-300 shrink-0 mt-0.5" />
                <span>
                  Instant username & password access — no email confirmation delays or rate limits.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Sparkles className="h-4 w-4 text-violet-300 shrink-0 mt-0.5" />
                <span>
                  Reciprocal skill matching paired with AI-assisted 4-week study plans.
                </span>
              </div>
            </div>
          </div>

          {/* Right Direct Auth Card */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end">
            <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#111734]/95 p-6 sm:p-8 shadow-2xl space-y-6">
              {/* Segmented Switcher */}
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 gap-1 rounded-2xl border border-white/[0.08] bg-[#090D1E] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                    mode === 'login'
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                    mode === 'signup'
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  {mode === 'login' ? 'Welcome back' : 'Create your account'}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {mode === 'login'
                    ? 'Enter your username and password to open your SkillSwap workspace.'
                    : 'Choose a unique username and confirm your password twice.'}
                </p>
              </div>

              {supabaseConfigured && !authSchemaReady && (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 space-y-1.5">
                  <p className="font-medium">
                    Supabase SQL update available for cross-device sync.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenSqlModal}
                    className="inline-flex items-center gap-1.5 font-semibold text-amber-100 underline underline-offset-4 hover:text-white"
                  >
                    <Database className="h-3.5 w-3.5" />
                    <span>Open SQL Editor Script</span>
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Username */}
                <div className="space-y-1.5">
                  <label htmlFor="auth-username" className="block text-xs font-medium text-slate-300">
                    Username
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="auth-username"
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="your_username"
                      className="w-full min-h-[46px] rounded-xl border border-white/10 bg-[#090D1E] pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                    />
                  </div>
                  {mode === 'signup' && username.length > 0 && (
                    <p
                      className={`text-[11px] ${
                        usernameCheck.valid ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {usernameCheck.valid
                        ? `Handle: @${normalizeUsername(username)}`
                        : usernameCheck.error}
                    </p>
                  )}
                </div>

                {/* Display Name on Sign Up */}
                {mode === 'signup' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-display-name"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Display Name (optional)
                    </label>
                    <input
                      id="auth-display-name"
                      type="text"
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Name shown to partners (defaults to username)"
                      className="w-full min-h-[46px] rounded-xl border border-white/10 bg-[#090D1E] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                    />
                  </div>
                )}

                {/* Password 1 */}
                <div className="space-y-1.5">
                  <label htmlFor="auth-pass1" className="block text-xs font-medium text-slate-300">
                    {mode === 'signup' ? 'Password (Pass 1)' : 'Password'}
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="auth-pass1"
                      type={showPass1 ? 'text' : 'password'}
                      required
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full min-h-[46px] rounded-xl border border-white/10 bg-[#090D1E] pl-10 pr-11 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass1((prev) => !prev)}
                      aria-label={showPass1 ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-white"
                    >
                      {showPass1 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {mode === 'signup' && password.length > 0 && (
                    <div className="space-y-1 pt-0.5">
                      <div className="grid grid-cols-3 gap-1.5">
                        <div
                          className={`h-1 rounded-full ${
                            strength.score >= 1 ? 'bg-rose-400' : 'bg-white/10'
                          }`}
                        />
                        <div
                          className={`h-1 rounded-full ${
                            strength.score >= 2 ? 'bg-amber-400' : 'bg-white/10'
                          }`}
                        />
                        <div
                          className={`h-1 rounded-full ${
                            strength.score >= 3 ? 'bg-emerald-400' : 'bg-white/10'
                          }`}
                        />
                      </div>
                      <p className="text-[11px] text-slate-400 capitalize">
                        Password strength: <span className="text-slate-200">{strength.strength}</span>
                      </p>
                    </div>
                  )}
                </div>

                {/* Password 2 (Confirm Password) on Sign Up */}
                {mode === 'signup' && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-pass2" className="block text-xs font-medium text-slate-300">
                      Confirm Password (Pass 2)
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="auth-pass2"
                        type={showPass2 ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className="w-full min-h-[46px] rounded-xl border border-white/10 bg-[#090D1E] pl-10 pr-11 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass2((prev) => !prev)}
                        aria-label={showPass2 ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-white"
                      >
                        {showPass2 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>

                    {passwordsMatch && (
                      <p className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Both passwords match</span>
                      </p>
                    )}
                    {passwordsMismatch && (
                      <p className="inline-flex items-center gap-1 text-[11px] text-rose-300">
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Passwords do not match yet</span>
                      </p>
                    )}
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 text-sm font-semibold text-white shadow-lg shadow-violet-950/50 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60 transition-all"
                >
                  {mode === 'signup' ? (
                    <UserPlus className="h-4 w-4" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  <span>
                    {busy
                      ? mode === 'signup'
                        ? 'Creating account...'
                        : 'Signing in...'
                      : mode === 'signup'
                      ? 'Create Account'
                      : 'Sign In'}
                  </span>
                </button>
              </form>

              <div className="pt-3 border-t border-white/[0.07] flex items-center justify-between text-xs text-slate-400">
                <span>
                  {mode === 'login' ? "Don't have an account?" : 'Already registered?'}
                </span>
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
                  className="font-semibold text-violet-300 hover:text-violet-200"
                >
                  {mode === 'login' ? 'Create Account' : 'Sign In instead'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Clean Footer Action */}
      <footer className="mx-auto w-full max-w-5xl pt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <span>SkillSwap · Peer-to-peer skill exchange</span>
        <button
          type="button"
          onClick={onOpenSqlModal}
          className="inline-flex items-center gap-1.5 text-slate-400 hover:text-violet-300 transition-colors"
        >
          <Database className="h-3.5 w-3.5" />
          <span>Supabase SQL Setup</span>
        </button>
      </footer>
    </div>
  );
}
