import { useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { ModalDialog } from './Overlays';
import {
  apiExchangeGoogleToken,
  apiForgotPassword,
  apiLogin,
  apiRegister,
  setAuthToken,
} from '../lib/api';
import { signInWithGooglePopup } from '../lib/firebase';
import { validateAuthForm, type UserProfile } from '../utils/audioLogic';

interface AuthScreenProps {
  mode: 'login' | 'register';
  onSwitchMode: (mode: 'login' | 'register') => void;
  onSuccess: (user: UserProfile, token: string, message: string) => void;
  onBackToLanding: () => void;
  onContinueGuest: () => void;
}

export function AuthScreen({
  mode,
  onSwitchMode,
  onSuccess,
  onBackToLanding,
  onContinueGuest,
}: AuthScreenProps) {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStatus, setForgotStatus] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);

  const resetFormErrors = () => {
    setFieldErrors({});
    setFormError('');
  };

  const handleModeChange = (nextMode: 'login' | 'register') => {
    resetFormErrors();
    setPassword('');
    setConfirmPassword('');
    onSwitchMode(nextMode);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    resetFormErrors();

    const validation = validateAuthForm(mode, {
      username,
      email,
      password,
      confirmPassword,
    });
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        const res = await apiRegister({
          username: username.trim(),
          email: email.trim(),
          password,
          confirmPassword,
        });
        setAuthToken(res.token);
        onSuccess(res.user, res.token, `Welcome to SoundSync, ${res.user.username}.`);
      } else {
        const res = await apiLogin({
          email: email.trim(),
          password,
        });
        setAuthToken(res.token);
        onSuccess(res.user, res.token, `Welcome back, ${res.user.username}.`);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    resetFormErrors();
    setGoogleLoading(true);
    try {
      const cred = await signInWithGooglePopup();
      const idToken = await cred.user.getIdToken();
      const res = await apiExchangeGoogleToken(idToken);
      setAuthToken(idToken);
      onSuccess(res.user, idToken, `Signed in as ${res.user.username}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled.';
      setFormError(msg.includes('popup-closed') ? 'Google sign-in was cancelled.' : msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotStatus(null);
    if (!forgotEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(forgotEmail.trim())) {
      setForgotError('Enter a valid email address.');
      return;
    }
    setForgotLoading(true);
    try {
      const res = await apiForgotPassword(forgotEmail.trim());
      setForgotStatus(res.message);
    } catch (err) {
      setForgotError(err instanceof Error ? err.message : 'Unable to process request.');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F4F5F8] flex flex-col">
      <header className="flex h-16 items-center justify-between px-6 lg:px-8">
        <BrandMark onClick={onBackToLanding} />
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-white/65 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-10">
        <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#101218] p-8 shadow-2xl">
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            {mode === 'register' ? 'Create your account' : 'Welcome back'}
          </h1>
          <p className="mt-1.5 text-sm text-white/60">
            {mode === 'register'
              ? 'Upload your music and build personal playlists on SoundSync.'
              : 'Sign in to access your uploaded tracks and saved playlists.'}
          </p>

          {formError && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
            >
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-username"
                  className="mb-1.5 block text-xs font-medium text-white/75"
                >
                  Username
                </label>
                <input
                  id="auth-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full rounded-xl border border-white/10 bg-[#161923] px-4 py-2.5 text-sm text-white placeholder-white/35 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                />
                {fieldErrors.username && (
                  <p className="mt-1 text-xs text-rose-400">{fieldErrors.username}</p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-medium text-white/75"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-white/10 bg-[#161923] px-4 py-2.5 text-sm text-white placeholder-white/35 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-rose-400">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-white/75"
                >
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(email);
                      setForgotError('');
                      setForgotStatus(null);
                      setForgotOpen(true);
                    }}
                    className="text-xs font-medium text-violet-400 hover:text-violet-300 transition-colors"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                  className="w-full rounded-xl border border-white/10 bg-[#161923] px-4 py-2.5 pr-11 text-sm text-white placeholder-white/35 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-white/45 hover:text-white transition-colors"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="mt-1 text-xs text-rose-400">{fieldErrors.password}</p>
              )}
            </div>

            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="mb-1.5 block text-xs font-medium text-white/75"
                >
                  Confirm password
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full rounded-xl border border-white/10 bg-[#161923] px-4 py-2.5 text-sm text-white placeholder-white/35 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                />
                {fieldErrors.confirmPassword && (
                  <p className="mt-1 text-xs text-rose-400">{fieldErrors.confirmPassword}</p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-950/50 transition-all hover:brightness-110 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{mode === 'register' ? 'Create Account' : 'Login'}</span>
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-white/35">
            <div className="h-px flex-1 bg-white/[0.08]" />
            <span>or</span>
            <div className="h-px flex-1 bg-white/[0.08]" />
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading}
            className="inline-flex w-full items-center justify-center gap-2.5 rounded-full border border-white/12 bg-white/[0.04] px-6 py-2.5 text-sm font-medium text-white hover:bg-white/[0.09] transition-colors disabled:opacity-60"
          >
            {googleLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            )}
            <span>Continue with Google</span>
          </button>

          <p className="mt-6 text-center text-sm text-white/60">
            {mode === 'register' ? 'Already have an account? ' : "Don't have an account? "}
            <button
              type="button"
              onClick={() => handleModeChange(mode === 'register' ? 'login' : 'register')}
              className="font-semibold text-violet-400 hover:text-violet-300 transition-colors"
            >
              {mode === 'register' ? 'Login' : 'Register'}
            </button>
          </p>

          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={onContinueGuest}
              className="text-xs font-medium text-white/45 hover:text-white/75 transition-colors"
            >
              Continue to dashboard
            </button>
          </div>
        </div>
      </main>

      <ModalDialog
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset password"
        description="Enter your account email and we will queue reset instructions."
      >
        <form onSubmit={handleForgotSubmit} className="space-y-4">
          {forgotError && <p className="text-sm text-rose-400">{forgotError}</p>}
          {forgotStatus && (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-sm text-emerald-200">
              {forgotStatus}
            </div>
          )}
          <div>
            <label
              htmlFor="forgot-email"
              className="mb-1.5 block text-xs font-medium text-white/75"
            >
              Email address
            </label>
            <input
              id="forgot-email"
              type="email"
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-white/10 bg-[#161923] px-4 py-2.5 text-sm text-white placeholder-white/35 focus:border-violet-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => setForgotOpen(false)}
              className="rounded-xl px-4 py-2 text-sm font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={forgotLoading}
              className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500 transition-colors disabled:opacity-60"
            >
              {forgotLoading ? 'Sending...' : 'Send reset link'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
