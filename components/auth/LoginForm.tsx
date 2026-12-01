// components/auth/LoginForm.tsx

'use client';

import { useState, Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, X, Zap, ShieldAlert } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuthContext } from '@/context/AuthContext';
import { authInputClass, authLabelClass, authPrimaryButtonClass } from './auth-styles';

// Must match the server-side lockout window in app/api/auth/login/route.ts
const LOCKOUT_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 3;
const LOCKOUT_MESSAGE = 'Too many attempts. Please try again later.';

function formatCountdown(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isRegistered = searchParams.get('registered') === 'true';
  const { refreshUser } = useAuthContext();

  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockUntil, setLockUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Custom Toast State Configuration
  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error' | '';
  }>(() =>
    isRegistered
      ? { message: 'Account created successfully! Please login.', type: 'success' }
      : { message: '', type: '' }
  );

  const [form, setForm] = useState({
    email: '',
    password: '',
  });

  const isLocked = lockUntil !== null && now < lockUntil;
  const lockRemaining = isLocked ? lockUntil - now : 0;

  // Countdown ticker while locked; auto-release inside the interval
  // callback when the cooldown ends (setState in callbacks is fine —
  // the lint rule only bans synchronous setState in the effect body).
  useEffect(() => {
    if (lockUntil === null) return;
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= lockUntil) {
        setLockUntil(null);
        setFailedAttempts(0);
        setToast({ message: 'Cooldown finished — you can try again.', type: 'success' });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [lockUntil]);

  // Automatically hide the registration success toast after 4 seconds
  useEffect(() => {
    if (!isRegistered) return;

    const timer = setTimeout(() => setToast({ message: '', type: '' }), 4000);
    return () => clearTimeout(timer);
  }, [isRegistered]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  }

  function activateLockout() {
    setLockUntil(Date.now() + LOCKOUT_MS);
    setNow(Date.now());
    setFailedAttempts(MAX_ATTEMPTS);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLocked || loading) return;

    try {
      setLoading(true);
      setToast({ message: '', type: '' });

      await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(form),
      });

      await refreshUser();

      // Show login success toast right before routing transition
      setToast({ message: 'Login successful! Redirecting...', type: 'success' });

      setTimeout(() => {
        router.push('/dashboard');
        router.refresh();
      }, 1000);

    } catch (err) {
      const status = err instanceof Error && 'status' in err
        ? (err as Error & { status?: number }).status
        : undefined;
      const code = err instanceof Error && 'code' in err
        ? (err as Error & { code?: string }).code
        : undefined;

      if (status === 429 && code === 'TOO_MANY_ATTEMPTS') {
        // Server-side lockout — mirror it in the UI
        activateLockout();
      } else {
        const attempts = failedAttempts + 1;
        setFailedAttempts(attempts);
        if (attempts >= MAX_ATTEMPTS) {
          activateLockout();
        }
        setToast({
          message: err instanceof Error ? err.message : 'Invalid email or password.',
          type: 'error'
        });
      }
    } finally {
      setLoading(false);
    }
  }

  const attemptsRemaining = MAX_ATTEMPTS - failedAttempts;

  return (
    <div className="w-full font-sans relative animate-scale-in">

      {/* Dynamic toast layer — preserved behavior */}
      {toast.message && (
        <div
          role="status"
          className={`fixed top-5 right-5 z-50 max-w-sm w-full border rounded-lg p-4 shadow-popover transition-all duration-300 ${
            toast.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/40 text-rose-800 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">{toast.message}</p>
            <button
              type="button"
              onClick={() => setToast({ message: '', type: '' })}
              aria-label="Dismiss notification"
              className="ml-3 rounded p-0.5 opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <Link href="/" className="mb-8 flex items-center gap-2.5 lg:hidden">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Zap className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="text-lg font-bold tracking-tight">SprintForge</span>
      </Link>

      <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
      <p className="mt-1.5 mb-6 text-sm text-muted-foreground">
        Sign in to continue to your workspace.{' '}
        <Link href="/register" className="font-semibold text-primary hover:underline">
          Create an account
        </Link>
      </p>

      {isLocked && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{LOCKOUT_MESSAGE}</p>
            <p className="mt-0.5 text-xs opacity-80">
              Try again in {formatCountdown(lockRemaining)}
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className={authLabelClass}>
            Email or username
          </label>
          <input
            id="email"
            name="email"
            type="text"
            placeholder="you@company.com or username"
            value={form.email}
            onChange={handleChange}
            className={authInputClass}
            autoComplete="username"
            required
            disabled={isLocked}
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="password" className="text-sm font-medium text-foreground">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter your password"
              value={form.password}
              onChange={handleChange}
              className={`${authInputClass} pr-11`}
              autoComplete="current-password"
              required
              disabled={isLocked}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {!isLocked && failedAttempts > 0 && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            {attemptsRemaining} attempt{attemptsRemaining === 1 ? '' : 's'} remaining
            before a temporary lockout.
          </p>
        )}

        <button
          type="submit"
          disabled={loading || isLocked}
          className={authPrimaryButtonClass}
        >
          {isLocked ? 'Locked' : loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}

export default function LoginForm() {
  return (
    <Suspense fallback={<div className="text-center p-12">Loading Form...</div>}>
      <LoginContent />
    </Suspense>
  );
}
