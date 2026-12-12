import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  apiCheckUsernameAvailable,
  apiGetSecurityQuestion,
  apiResetPasswordWithSecurity,
} from '../lib/supabaseService';
import {
  SECURITY_QUESTIONS,
  evaluatePasswordStrength,
  normalizeUsername,
  validatePasswordResetInputs,
  validateSignupInputs,
  validateUsername,
} from '../utils/authValidation';
import type { ResolvedTheme, ThemePreference } from '../utils/theme';
import { BrandLogo } from './BrandLogo';
import { ThemeToggleButton } from './ThemeToggleButton';

interface AuthGateProps {
  onLogin: (username: string, password: string) => Promise<{ error?: string }>;
  onSignup: (input: {
    username: string;
    password: string;
    confirmPassword: string;
    displayName?: string;
    securityQuestion?: string;
    securityAnswer?: string;
  }) => Promise<{ error?: string }>;
  resolvedTheme: ResolvedTheme;
  themePreference: ThemePreference;
  onToggleTheme: () => void;
}

type UsernameAvailability = 'idle' | 'checking' | 'available' | 'taken';

export function AuthGate({
  onLogin,
  onSignup,
  resolvedTheme,
  themePreference,
  onToggleTheme,
}: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [securityQuestion, setSecurityQuestion] = useState<string>(SECURITY_QUESTIONS[0]);
  const [securityAnswer, setSecurityAnswer] = useState('');
  const [showPass1, setShowPass1] = useState(false);
  const [showPass2, setShowPass2] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Live username availability state for signup
  const [availability, setAvailability] = useState<UsernameAvailability>('idle');

  // Forgot password recovery state
  const [forgotStep, setForgotStep] = useState<'lookup' | 'verify'>('lookup');
  const [loadedSecurityQuestion, setLoadedSecurityQuestion] = useState<string | null>(null);
  const [resetAnswer, setResetAnswer] = useState('');
  const [resetPass1, setResetPass1] = useState('');
  const [resetPass2, setResetPass2] = useState('');

  const usernameCheck = useMemo(() => validateUsername(username), [username]);
  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const passwordsMatch =
    password.length > 0 && confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const resetPasswordsMatch =
    resetPass1.length > 0 && resetPass2.length > 0 && resetPass1 === resetPass2;
  const resetPasswordsMismatch = resetPass2.length > 0 && resetPass1 !== resetPass2;

  useEffect(() => {
    if (mode !== 'signup' || !usernameCheck.valid) {
      setAvailability('idle');
      return;
    }

    const controller = new AbortController();
    setAvailability('checking');
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiCheckUsernameAvailable(usernameCheck.normalized, controller.signal);
        if (controller.signal.aborted) return;
        setAvailability(res.available ? 'available' : 'taken');
      } catch {
        if (!controller.signal.aborted) {
          setAvailability('idle');
        }
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [mode, usernameCheck.valid, usernameCheck.normalized]);

  const switchMode = (next: 'login' | 'signup' | 'forgot') => {
    setMode(next);
    setError(null);
    setNotice(null);
    setPassword('');
    setConfirmPassword('');
    if (next === 'forgot') {
      setForgotStep('lookup');
      setLoadedSecurityQuestion(null);
      setResetAnswer('');
      setResetPass1('');
      setResetPass2('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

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

    if (mode === 'signup') {
      if (availability === 'taken') {
        setError(`Username "@${usernameCheck.normalized}" is already taken. Choose another one.`);
        return;
      }

      const check = validateSignupInputs({
        username,
        password,
        confirmPassword,
        securityQuestion,
        securityAnswer,
        requireSecurityQuestion: true,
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
        securityQuestion,
        securityAnswer: securityAnswer.trim(),
      });
      if (res.error) setError(res.error);
      setBusy(false);
      return;
    }

    // Forgot Password flow
    if (forgotStep === 'lookup') {
      const u = validateUsername(username);
      if (!u.valid) {
        setError(u.error ?? 'Enter your account username.');
        return;
      }
      setBusy(true);
      const res = await apiGetSecurityQuestion(u.normalized);
      setBusy(false);
      if (res.error) {
        setError(res.error);
        return;
      }
      if (!res.found) {
        setError(`No account found for @${u.normalized}.`);
        return;
      }
      if (!res.hasSecurityQuestion || !res.securityQuestion) {
        setError('This account does not have a security question configured yet.');
        return;
      }
      setLoadedSecurityQuestion(res.securityQuestion);
      setForgotStep('verify');
      return;
    }

    const resetCheck = validatePasswordResetInputs({
      username,
      securityAnswer: resetAnswer,
      newPassword: resetPass1,
      confirmPassword: resetPass2,
    });
    if (!resetCheck.valid) {
      setError(resetCheck.error ?? 'Check your answer and new password.');
      return;
    }

    setBusy(true);
    const resetRes = await apiResetPasswordWithSecurity({
      username: resetCheck.normalizedUsername,
      securityAnswer: resetCheck.normalizedAnswer,
      newPassword: resetPass1,
      confirmPassword: resetPass2,
    });
    setBusy(false);
    if (!resetRes.ok) {
      setError(resetRes.error ?? 'Could not reset password.');
      return;
    }

    setMode('login');
    setPassword('');
    setConfirmPassword('');
    setResetAnswer('');
    setResetPass1('');
    setResetPass2('');
    setForgotStep('lookup');
    setLoadedSecurityQuestion(null);
    setNotice('Password updated successfully! Sign in with your new password.');
  };

  return (
    <div className="min-h-dvh w-full overflow-x-hidden bg-gradient-to-br from-[#090D1E] via-[#0C1127] to-[#111633] text-slate-100 flex flex-col justify-between px-4 pt-18 pb-6 md:px-8 md:py-8 lg:px-12 lg:py-10">
      {/* Small-Screen Fixed Header: App Logo + Name & Theme Toggle */}
      <header
        data-testid="auth-mobile-fixed-header"
        className="md:hidden mobile-glass-header fixed top-0 left-0 right-0 z-40 flex h-14 items-center justify-between border-b px-4 backdrop-blur-xl"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo size="xs" />
          <span className="font-display text-sm font-bold tracking-tight text-white truncate">
            SkillSwap
          </span>
        </div>

        <ThemeToggleButton
          resolvedTheme={resolvedTheme}
          themePreference={themePreference}
          onToggle={onToggleTheme}
          size="md"
          testId="auth-mobile-theme-toggle-btn"
        />
      </header>

      {/* Desktop / Tablet Top Bar: Balanced Brand + Theme Button */}
      <div className="hidden md:flex mx-auto w-full max-w-5xl items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <BrandLogo size="md" />
          <span className="font-display text-xl font-bold tracking-tight text-white">
            SkillSwap
          </span>
        </div>

        <ThemeToggleButton
          resolvedTheme={resolvedTheme}
          themePreference={themePreference}
          onToggle={onToggleTheme}
          size="sm"
          testId="auth-theme-toggle-btn"
        />
      </div>

      <div className="mx-auto w-full max-w-md md:max-w-xl lg:max-w-5xl flex-1 flex items-start md:items-center justify-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-5 md:gap-8 lg:gap-10 items-center">
          {/* Mobile-Only Compact Modern Intro */}
          <div className="md:hidden space-y-1.5 px-1 pt-1">
            <h1 className="font-display text-2xl font-bold tracking-tight text-white leading-tight">
              {mode === 'signup'
                ? 'Join SkillSwap'
                : mode === 'forgot'
                ? 'Recover your access'
                : 'Trade skills, grow together'}
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              {mode === 'signup'
                ? 'Pick a unique handle and start swapping skills.'
                : mode === 'forgot'
                ? 'Answer your security question to set a new password.'
                : 'Sign in with your username and password.'}
            </p>
          </div>

          {/* Desktop & Tablet Left Hero Column */}
          <div className="hidden md:flex lg:col-span-6 flex-col items-center text-center lg:items-start lg:text-left space-y-5">
            <div className="space-y-3">
              <h1 className="font-display text-4xl lg:text-[42px] font-bold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
                Trade skills directly.
                <br />
                <span className="hero-gradient-text bg-gradient-to-r from-violet-300 via-indigo-200 to-white bg-clip-text text-transparent">
                  Zero email clutter.
                </span>
              </h1>
              <p className="text-base text-slate-300 leading-relaxed max-w-lg">
                Sign in with your username and password to match with reciprocal learners,
                coordinate 1-on-1 practice sessions, and track structured learning roadmaps.
              </p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-1 gap-3 pt-3 border-t border-white/[0.08] w-full max-w-lg lg:max-w-md text-xs text-slate-300 text-left">
              <div className="flex items-start gap-2.5">
                <KeyRound className="h-4 w-4 text-violet-300 shrink-0 mt-0.5" />
                <span>
                  Instant username &amp; password access — with live handle checks and security
                  question recovery.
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

          {/* Direct Auth Card */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end w-full">
            <div className="w-full max-w-md md:max-w-lg lg:max-w-md rounded-3xl border border-white/10 bg-[#111734]/95 p-5 sm:p-7 shadow-2xl space-y-4 sm:space-y-5">
              {mode !== 'forgot' ? (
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
              ) : (
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    data-testid="back-to-signin-btn"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-violet-300 hover:text-violet-200 transition-colors"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Back to Sign In</span>
                  </button>
                  <span className="text-xs font-medium text-slate-400">Password Recovery</span>
                </div>
              )}

              <div className="hidden md:block">
                <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                  {mode === 'login'
                    ? 'Welcome back'
                    : mode === 'signup'
                    ? 'Create your account'
                    : 'Reset your password'}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {mode === 'login'
                    ? 'Enter your username and password to open your SkillSwap workspace.'
                    : mode === 'signup'
                    ? 'Choose a unique username, confirm your password, and set a security question.'
                    : forgotStep === 'lookup'
                    ? 'Enter your username to load your saved security question.'
                    : 'Answer your security question and choose a new password.'}
                </p>
              </div>

              {notice && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center gap-2"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{notice}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5 sm:space-y-4">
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
                      readOnly={mode === 'forgot' && forgotStep === 'verify'}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="your_username"
                      className="w-full min-h-[48px] rounded-xl border border-white/10 bg-[#090D1E] pl-10 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25 read-only:opacity-75"
                    />
                    {mode === 'signup' && usernameCheck.valid && (
                      <span
                        className="absolute right-3 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      >
                        {availability === 'checking' && (
                          <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
                        )}
                        {availability === 'available' && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        )}
                        {availability === 'taken' && (
                          <XCircle className="h-4 w-4 text-rose-400" />
                        )}
                      </span>
                    )}
                  </div>

                  {mode === 'signup' && username.length > 0 && (
                    <div aria-live="polite" data-testid="username-availability-status">
                      {!usernameCheck.valid ? (
                        <p className="text-[11px] text-amber-300">{usernameCheck.error}</p>
                      ) : availability === 'checking' ? (
                        <p className="text-[11px] text-slate-400">
                          Checking availability for @{normalizeUsername(username)}...
                        </p>
                      ) : availability === 'available' ? (
                        <p className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>@{normalizeUsername(username)} is available</span>
                        </p>
                      ) : availability === 'taken' ? (
                        <p className="inline-flex items-center gap-1 text-[11px] text-rose-300">
                          <XCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>@{normalizeUsername(username)} is already taken</span>
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-400">
                          Handle: @{normalizeUsername(username)}
                        </p>
                      )}
                    </div>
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
                      placeholder="Name shown to partners"
                      className="w-full min-h-[48px] rounded-xl border border-white/10 bg-[#090D1E] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                    />
                  </div>
                )}

                {/* Password 1 (Login & Signup) */}
                {mode !== 'forgot' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="auth-pass1" className="block text-xs font-medium text-slate-300">
                        {mode === 'signup' ? 'Password (Pass 1)' : 'Password'}
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('forgot')}
                          data-testid="forgot-password-btn"
                          className="text-xs font-semibold text-violet-300 hover:text-violet-200 transition-colors"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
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
                        className="w-full min-h-[48px] rounded-xl border border-white/10 bg-[#090D1E] pl-10 pr-11 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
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
                )}

                {/* Password 2 + Security Question on Sign Up */}
                {mode === 'signup' && (
                  <>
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
                          className="w-full min-h-[48px] rounded-xl border border-white/10 bg-[#090D1E] pl-10 pr-11 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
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

                    <div className="space-y-3 pt-2 border-t border-white/[0.08]">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="auth-security-question"
                          className="flex items-center gap-1.5 text-xs font-medium text-slate-300"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-violet-300" />
                          <span>Security Question (for password recovery)</span>
                        </label>
                        <select
                          id="auth-security-question"
                          value={securityQuestion}
                          onChange={(e) => setSecurityQuestion(e.target.value)}
                          className="w-full min-h-[46px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-xs sm:text-sm text-white focus:border-violet-500 focus:outline-none"
                        >
                          {SECURITY_QUESTIONS.map((q) => (
                            <option key={q} value={q}>
                              {q}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="auth-security-answer"
                          className="block text-xs font-medium text-slate-300"
                        >
                          Security Answer
                        </label>
                        <input
                          id="auth-security-answer"
                          type="text"
                          required
                          value={securityAnswer}
                          onChange={(e) => setSecurityAnswer(e.target.value)}
                          placeholder="Your memorable answer"
                          className="w-full min-h-[46px] rounded-xl border border-white/10 bg-[#090D1E] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                        />
                      </div>
                    </div>
                  </>
                )}

                {/* Forgot Password Step 2: Security Question + New Password */}
                {mode === 'forgot' && forgotStep === 'verify' && loadedSecurityQuestion && (
                  <div className="space-y-3.5 pt-1">
                    <div
                      data-testid="loaded-security-question"
                      className="rounded-xl border border-violet-500/30 bg-violet-600/15 p-3 space-y-1"
                    >
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-violet-300">
                        <HelpCircle className="h-3.5 w-3.5" />
                        <span>Security Question</span>
                      </p>
                      <p className="text-xs sm:text-sm font-medium text-white">
                        {loadedSecurityQuestion}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="reset-security-answer"
                        className="block text-xs font-medium text-slate-300"
                      >
                        Your Answer
                      </label>
                      <input
                        id="reset-security-answer"
                        type="text"
                        required
                        value={resetAnswer}
                        onChange={(e) => setResetAnswer(e.target.value)}
                        placeholder="Enter your saved answer"
                        className="w-full min-h-[46px] rounded-xl border border-white/10 bg-[#090D1E] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="reset-pass1"
                        className="block text-xs font-medium text-slate-300"
                      >
                        New Password (Pass 1)
                      </label>
                      <input
                        id="reset-pass1"
                        type="password"
                        required
                        autoComplete="new-password"
                        value={resetPass1}
                        onChange={(e) => setResetPass1(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full min-h-[46px] rounded-xl border border-white/10 bg-[#090D1E] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="reset-pass2"
                        className="block text-xs font-medium text-slate-300"
                      >
                        Confirm New Password (Pass 2)
                      </label>
                      <input
                        id="reset-pass2"
                        type="password"
                        required
                        autoComplete="new-password"
                        value={resetPass2}
                        onChange={(e) => setResetPass2(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full min-h-[46px] rounded-xl border border-white/10 bg-[#090D1E] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                      />
                      {resetPasswordsMatch && (
                        <p className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>New passwords match</span>
                        </p>
                      )}
                      {resetPasswordsMismatch && (
                        <p className="inline-flex items-center gap-1 text-[11px] text-rose-300">
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Passwords do not match yet</span>
                        </p>
                      )}
                    </div>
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
                  disabled={busy || (mode === 'signup' && availability === 'taken')}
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
                        : mode === 'forgot'
                        ? forgotStep === 'lookup'
                          ? 'Looking up account...'
                          : 'Updating password...'
                        : 'Signing in...'
                      : mode === 'signup'
                      ? 'Create Account'
                      : mode === 'forgot'
                      ? forgotStep === 'lookup'
                        ? 'Continue'
                        : 'Reset Password'
                      : 'Sign In'}
                  </span>
                </button>
              </form>

              {mode !== 'forgot' && (
                <div className="pt-3 border-t border-white/[0.07] flex items-center justify-between gap-2 text-xs text-slate-400">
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
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Minimal Footer */}
      <footer className="mx-auto w-full max-w-xl lg:max-w-5xl pt-5 flex flex-wrap items-center justify-center lg:justify-between gap-2 text-xs text-slate-500 text-center">
        <span>SkillSwap · Peer-to-peer skill exchange</span>
        <span>Username &amp; password access</span>
      </footer>
    </div>
  );
}
