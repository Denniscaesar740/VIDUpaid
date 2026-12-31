import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Radio,
  ShieldCheck,
  Sparkles,
  User,
  X,
  Zap,
} from 'lucide-react';
import { useAppStore } from '@/store/app-store';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_REGEX = /^[A-Za-z\s'-]+$/;

interface PasswordRule {
  label: string;
  test: (pw: string) => boolean;
}

const PASSWORD_RULES: PasswordRule[] = [
  { label: 'At least 8 characters', test: (pw) => pw.length >= 8 },
  { label: 'One uppercase letter (A-Z)', test: (pw) => /[A-Z]/.test(pw) },
  { label: 'One lowercase letter (a-z)', test: (pw) => /[a-z]/.test(pw) },
  { label: 'One number (0-9)', test: (pw) => /[0-9]/.test(pw) },
  { label: 'One special character (!@#$...)', test: (pw) => /[^A-Za-z0-9]/.test(pw) },
];

type FieldKey = 'fullName' | 'email' | 'password' | 'confirmPassword';

function getFieldErrors(
  mode: 'login' | 'signup',
  values: { fullName: string; email: string; password: string; confirmPassword: string }
): Partial<Record<FieldKey, string>> {
  const errs: Partial<Record<FieldKey, string>> = {};

  if (mode === 'signup') {
    const trimmedName = values.fullName.trim();
    if (!trimmedName) {
      errs.fullName = 'Full name is required.';
    } else if (trimmedName.length < 2) {
      errs.fullName = 'Full name must be at least 2 characters.';
    } else if (trimmedName.length > 100) {
      errs.fullName = 'Full name must be 100 characters or fewer.';
    } else if (!NAME_REGEX.test(trimmedName)) {
      errs.fullName = 'Use only letters, spaces, hyphens, and apostrophes.';
    }
  }

  const trimmedEmail = values.email.trim();
  if (!trimmedEmail) {
    errs.email = 'Email address is required.';
  } else if (!EMAIL_REGEX.test(trimmedEmail)) {
    errs.email = 'Please enter a valid email address.';
  }

  if (!values.password) {
    errs.password = 'Password is required.';
  } else if (mode === 'signup') {
    const failedRule = PASSWORD_RULES.find((r) => !r.test(values.password));
    if (failedRule) {
      errs.password = `Password must contain: ${failedRule.label.toLowerCase()}.`;
    }
  }

  if (mode === 'signup') {
    if (!values.confirmPassword) {
      errs.confirmPassword = 'Please confirm your password.';
    } else if (values.password !== values.confirmPassword) {
      errs.confirmPassword = 'Passwords do not match.';
    }
  }

  return errs;
}

export function AuthPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const setCustomViduApiKey = useAppStore((s) => s.setCustomViduApiKey);

  const modeFromPath = location.pathname === '/signup' ? 'signup' : 'login';
  const [mode, setMode] = useState<'login' | 'signup'>(modeFromPath);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [suggestSignup, setSuggestSignup] = useState(false);
  const [forgotStep, setForgotStep] = useState<'none' | 'request' | 'reset'>('none');
  const [resetToken, setResetToken] = useState('');

  useEffect(() => {
    setMode(modeFromPath);
    setError(null);
    setSuggestSignup(false);
  }, [modeFromPath]);

  const fieldErrors = getFieldErrors(mode, { fullName, email, password, confirmPassword });
  const passedRules = PASSWORD_RULES.filter((r) => r.test(password)).length;
  const strengthLabel =
    passedRules <= 2 ? 'Weak' : passedRules <= 4 ? 'Medium' : 'Strong';
  const strengthColor =
    passedRules <= 2
      ? 'bg-red-500'
      : passedRules <= 4
        ? 'bg-amber-500'
        : 'bg-emerald-500';
  const strengthTextColor =
    passedRules <= 2
      ? 'text-red-400'
      : passedRules <= 4
        ? 'text-amber-400'
        : 'text-emerald-400';

  const markTouched = (field: FieldKey) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const switchMode = (nextMode: 'login' | 'signup') => {
    setMode(nextMode);
    setForgotStep('none');
    setError(null);
    setNotice(null);
    setSuggestSignup(false);
    setTouched({});
    navigate(nextMode === 'signup' ? '/signup' : '/login', { replace: true });
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; resetToken?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to request password reset');
      if (data.resetToken) {
        setResetToken(data.resetToken);
      }
      setNotice(data.message || 'Check your email for the reset token.');
      setForgotStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request password reset');
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!resetToken.trim()) {
      setError('Reset token is required.');
      return;
    }
    const failedRule = PASSWORD_RULES.find((r) => !r.test(password));
    if (failedRule) {
      setError(`New password must contain: ${failedRule.label.toLowerCase()}.`);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken.trim(), password }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to reset password');
      setForgotStep('none');
      setPassword('');
      setResetToken('');
      setNotice(data.message || 'Password updated. You can now log in.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuggestSignup(false);

    setTouched({
      fullName: true,
      email: true,
      password: true,
      confirmPassword: true,
    });

    if (Object.keys(fieldErrors).length > 0) {
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'signup'
            ? { fullName: fullName.trim(), email: email.trim(), password, confirmPassword }
            : { email: email.trim(), password }
        ),
      });
      const rawText = await res.text();
      let data: {
        user?: { id: string; email: string; apiKey: string; credits: number };
        token?: string;
        error?: string;
        code?: string;
      } = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as typeof data;
        } catch {
          throw new Error(`Server returned an unexpected response (${res.status}).`);
        }
      }

      if (!res.ok || !data.user || !data.token) {
        if (data.code === 'USER_NOT_FOUND') {
          setSuggestSignup(true);
        }
        throw new Error(
          data.error ||
          (res.status >= 500
            ? 'Backend server is unavailable or failed to connect to the database.'
            : 'Authentication failed')
        );
      }

      localStorage.setItem('vidu_auth_token', data.token);
      setCustomViduApiKey(data.user.apiKey);
      navigate('/character-replacement');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col lg:flex-row">
      {/* Left Brand / Value Proposition Panel */}
      <div className="relative lg:w-1/2 flex flex-col justify-between p-8 sm:p-12 lg:p-16 overflow-hidden border-b lg:border-b-0 lg:border-r border-white/10">
        <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl" />

        <div className="relative z-10">
          <Link to="/" className="inline-flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center shadow-lg shadow-violet-500/25">
              <Radio className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg font-bold tracking-tight text-white">Vidu S3 Studio</span>
          </Link>
        </div>

        <div className="relative z-10 my-12 lg:my-0 space-y-6 max-w-lg">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/10 border border-violet-500/25 text-xs font-medium text-violet-300">
            <Sparkles className="w-3.5 h-3.5" />
            Real-Time AI Character &amp; Avatar Streaming
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
            Transform your live video in real time.
          </h1>
          <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
            Sign in to access your personal API key, manage your streaming credits, and broadcast
            directly to OBS Studio with zero setup.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
              <KeyRound className="w-4 h-4 text-violet-400" />
              <div className="text-sm font-semibold text-white">Personal API Key</div>
              <p className="text-xs text-zinc-400">
                Automatically provisioned and linked to your credit balance.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
              <Zap className="w-4 h-4 text-emerald-400" />
              <div className="text-sm font-semibold text-white">10 Starter Credits</div>
              <p className="text-xs text-zinc-400">
                New accounts receive instant credits to test live transformations.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-zinc-500">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Encrypted session tokens &amp; isolated per-user API keys</span>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-2 text-center lg:text-left">
            <h2 className="text-2xl font-bold tracking-tight text-white">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="text-sm text-zinc-400">
              {mode === 'login'
                ? 'Enter your credentials to access your studio and credits.'
                : 'Sign up to get your personal API key and 10 starter credits.'}
            </p>
          </div>

          {/* Mode Switcher */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-zinc-900 border border-white/10">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${mode === 'login'
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
                }`}
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${mode === 'signup'
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
                }`}
            >
              Sign Up
            </button>
          </div>

          {notice && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
              {notice}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300 flex flex-col gap-2">
              <span>{error}</span>
              {suggestSignup && mode === 'login' && (
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="self-start font-semibold text-violet-300 hover:text-violet-200 underline underline-offset-2 cursor-pointer"
                >
                  Create an account
                </button>
              )}
            </div>
          )}

          {forgotStep === 'request' ? (
            <form onSubmit={(e) => void handleForgotRequest(e)} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-300">Account Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl bg-zinc-900/90 border border-white/10 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 px-4 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {loading ? 'Sending...' : 'Send Reset Token'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setForgotStep('none');
                  setError(null);
                  setNotice(null);
                }}
                className="w-full text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                Back to Log In
              </button>
            </form>
          ) : forgotStep === 'reset' ? (
            <form onSubmit={(e) => void handleResetSubmit(e)} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-300">Reset Token</label>
                <input
                  type="text"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste your reset token"
                  className="w-full rounded-xl bg-zinc-900/90 border border-white/10 px-3.5 py-2.5 text-xs font-mono text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-300">New Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full rounded-xl bg-zinc-900/90 border border-white/10 pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 px-4 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {loading ? 'Updating...' : 'Reset Password'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setForgotStep('none');
                  setError(null);
                  setNotice(null);
                }}
                className="w-full text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                Back to Log In
              </button>
            </form>
          ) : (
          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-300">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    onBlur={() => markTouched('fullName')}
                    placeholder="John Doe"
                    aria-invalid={Boolean(touched.fullName && fieldErrors.fullName)}
                    className={`w-full rounded-xl bg-zinc-900/90 border pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 ${touched.fullName && fieldErrors.fullName
                      ? 'border-red-500/70 focus:border-red-500 focus:ring-red-500'
                      : 'border-white/10 focus:border-violet-500 focus:ring-violet-500'
                      }`}
                  />
                </div>
                {touched.fullName && fieldErrors.fullName && (
                  <p className="text-xs text-red-400">{fieldErrors.fullName}</p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">Email address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => markTouched('email')}
                  placeholder="you@example.com"
                  aria-invalid={Boolean(touched.email && fieldErrors.email)}
                  className={`w-full rounded-xl bg-zinc-900/90 border pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 ${touched.email && fieldErrors.email
                    ? 'border-red-500/70 focus:border-red-500 focus:ring-red-500'
                    : 'border-white/10 focus:border-violet-500 focus:ring-violet-500'
                    }`}
                />
              </div>
              {touched.email && fieldErrors.email && (
                <p className="text-xs text-red-400">{fieldErrors.email}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-zinc-300">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep('request');
                      setError(null);
                      setNotice(null);
                    }}
                    className="text-xs text-violet-400 hover:text-violet-300 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onBlur={() => markTouched('password')}
                  placeholder={mode === 'signup' ? 'Create a strong password' : 'Enter your password'}
                  aria-invalid={Boolean(touched.password && fieldErrors.password)}
                  className={`w-full rounded-xl bg-zinc-900/90 border pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 ${touched.password && fieldErrors.password
                    ? 'border-red-500/70 focus:border-red-500 focus:ring-red-500'
                    : 'border-white/10 focus:border-violet-500 focus:ring-violet-500'
                    }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {touched.password && fieldErrors.password && (
                <p className="text-xs text-red-400">{fieldErrors.password}</p>
              )}

              {mode === 'signup' && password.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-zinc-900/60 p-3 space-y-2.5 mt-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400">Password strength</span>
                    <span className={`font-semibold ${strengthTextColor}`}>{strengthLabel}</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {[1, 2, 3, 4, 5].map((step) => (
                      <div
                        key={step}
                        className={`h-1.5 rounded-full transition-colors ${passedRules >= step ? strengthColor : 'bg-zinc-800'
                          }`}
                      />
                    ))}
                  </div>
                  <ul className="space-y-1 pt-0.5">
                    {PASSWORD_RULES.map((rule) => {
                      const ok = rule.test(password);
                      return (
                        <li
                          key={rule.label}
                          className={`flex items-center gap-2 text-[11px] ${ok ? 'text-emerald-400' : 'text-zinc-500'
                            }`}
                        >
                          {ok ? (
                            <Check className="w-3 h-3 shrink-0" />
                          ) : (
                            <X className="w-3 h-3 shrink-0" />
                          )}
                          <span>{rule.label}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>

            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-300">Confirm Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    onBlur={() => markTouched('confirmPassword')}
                    placeholder="Re-enter your password"
                    aria-invalid={Boolean(touched.confirmPassword && fieldErrors.confirmPassword)}
                    className={`w-full rounded-xl bg-zinc-900/90 border pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 ${touched.confirmPassword && fieldErrors.confirmPassword
                      ? 'border-red-500/70 focus:border-red-500 focus:ring-red-500'
                      : confirmPassword && password === confirmPassword
                        ? 'border-emerald-500/60 focus:border-emerald-500 focus:ring-emerald-500'
                        : 'border-white/10 focus:border-violet-500 focus:ring-violet-500'
                      }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 cursor-pointer"
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {touched.confirmPassword && fieldErrors.confirmPassword ? (
                  <p className="text-xs text-red-400">{fieldErrors.confirmPassword}</p>
                ) : (
                  confirmPassword &&
                  password === confirmPassword && (
                    <p className="text-xs text-emerald-400 flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      Passwords match
                    </p>
                  )
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/20 transition-colors cursor-pointer disabled:opacity-50"
            >
              {loading
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Log In to Studio'
                  : 'Create Account & Get API Key'}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
          )}

          <p className="text-center text-xs text-zinc-500">
            By continuing, you agree to our{' '}
            <Link to="/terms" className="text-zinc-300 hover:text-white underline underline-offset-2">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="text-zinc-300 hover:text-white underline underline-offset-2">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
