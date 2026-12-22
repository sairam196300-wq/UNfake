import { useState } from 'react';
import BrandMark from '../components/BrandMark';
import ThemeToggle from '../components/ThemeToggle';
import ToggleSwitch from '../components/ToggleSwitch';
import { supabase } from '../lib/supabaseClient';

export default function SignInPage({
  isDark,
  onToggleTheme,
  onGuestVerify,
  onAuthenticated,
}) {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [handle, setHandle] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState({
    type: 'info',
    text: 'New accounts receive a confirmation email from Supabase Auth.',
  });

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email || !password) {
      setMessage({ type: 'error', text: 'Please enter both email and password.' });
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { dna_handle: handle.replace(/^@/, '') || email.split('@')[0] },
          },
        });
        if (error) throw error;
        if (data.session) {
          onAuthenticated?.(data.user);
        } else {
          setMessage({
            type: 'success',
            text: 'Account created. Check your email inbox to confirm your account.',
          });
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        onAuthenticated?.(data.user);
      }
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleAuth() {
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      });
      if (error) throw error;
    } catch (err) {
      setMessage({
        type: 'error',
        text: `Google sign-in unavailable: ${err.message}`,
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPassword() {
    if (!email) {
      setMessage({
        type: 'error',
        text: 'Enter your email address first to receive a reset link.',
      });
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin,
      });
      if (error) throw error;
      setMessage({
        type: 'success',
        text: 'Password reset link sent to your email inbox.',
      });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface px-4 sm:px-6 py-6">
      {/* Top corner theme switch */}
      <div className="w-full flex justify-end">
        <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />
      </div>

      {/* Centered Security Auth Card */}
      <main className="flex-1 flex flex-col items-center justify-center py-6">
        <section
          aria-label="VeriDNA Authentication"
          className="w-full max-w-[420px] bg-surface-panel border border-border-panel rounded p-6 flex flex-col gap-5"
        >
          <header className="flex items-center justify-between gap-3 border-b border-border-panel pb-4">
            <div className="flex items-center gap-2.5">
              <BrandMark size={30} />
              <span className="font-headline text-title-md text-on-surface tracking-tight">
                VeriDNA
              </span>
            </div>
            <span className="px-2 py-0.5 bg-surface-recessed border border-border-recessed rounded-sm font-mono text-mono-sm text-on-surface-muted uppercase tracking-wider">
              SELF-SERVICE ACCESS
            </span>
          </header>

          {/* Segmented mode switch */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 p-1 bg-surface-recessed border border-border-recessed rounded-sm gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => setMode('signin')}
              className={`py-1.5 px-3 rounded-sm font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change text-center ${
                mode === 'signin'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'create'}
              onClick={() => setMode('create')}
              className={`py-1.5 px-3 rounded-sm font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change text-center ${
                mode === 'create'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
            >
              Create account
            </button>
          </div>

          <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="auth-email"
                  className="font-body text-label-sm text-on-surface"
                >
                  Email address
                </label>
                <span className="font-mono text-mono-sm text-on-surface-muted">
                  Use your own email
                </span>
              </div>
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="w-full px-3 py-2 bg-surface-recessed border border-border-recessed focus:border-primary-text focus:outline-none rounded-sm font-mono text-mono-md text-on-surface placeholder:text-on-surface-muted/60"
              />
            </div>

            {mode === 'create' && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-handle"
                  className="font-body text-label-sm text-on-surface"
                >
                  Display DNA Handle
                </label>
                <div className="flex items-center bg-surface-recessed border border-border-recessed focus-within:border-primary-text rounded-sm overflow-hidden">
                  <span className="pl-3 pr-1 font-mono text-mono-md text-on-surface-muted select-none">
                    @
                  </span>
                  <input
                    id="auth-handle"
                    type="text"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    placeholder="arjun_sec"
                    autoComplete="username"
                    className="w-full py-2 pr-3 pl-0.5 bg-transparent border-0 focus:outline-none font-mono text-mono-md text-on-surface placeholder:text-on-surface-muted/60"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="auth-password"
                  className="font-body text-label-sm text-on-surface"
                >
                  Password
                </label>
                <ToggleSwitch
                  id="show-password-switch"
                  label="Show password"
                  checked={showPassword}
                  onChange={setShowPassword}
                  compact
                />
              </div>
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 12 characters"
                autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
                className="w-full px-3 py-2 bg-surface-recessed border border-border-recessed focus:border-primary-text focus:outline-none rounded-sm font-mono text-mono-md text-on-surface placeholder:text-on-surface-muted/60"
              />
            </div>

            <ToggleSwitch
              id="keep-signed-in-switch"
              label="Keep me signed in on this device"
              checked={keepSignedIn}
              onChange={setKeepSignedIn}
              compact
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-primary text-on-primary hover:bg-primary/90 disabled:opacity-60 rounded font-body text-label-md font-medium transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {submitting
                ? 'Please wait…'
                : mode === 'create'
                  ? 'Create VeriDNA Account'
                  : 'Sign in to VeriDNA'}
            </button>
          </form>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogleAuth}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 bg-surface-recessed border border-border-panel hover:border-primary-text/60 text-on-surface rounded font-body text-label-md font-medium transition-colors duration-state-change ease-state-change"
            >
              <span className="font-mono text-mono-sm text-primary-text" aria-hidden="true">
                G
              </span>
              <span>Continue with Google</span>
            </button>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleForgotPassword}
                className="text-body-sm text-on-surface-muted hover:text-primary-text transition-colors duration-state-change ease-state-change"
              >
                Forgot password?
              </button>
            </div>
          </div>

          <div
            className={`bg-surface-recessed border rounded-sm px-3.5 py-2.5 flex items-center gap-2.5 ${
              message.type === 'error'
                ? 'border-tampered/50'
                : message.type === 'success'
                  ? 'border-verified/50'
                  : 'border-border-recessed'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[16px] shrink-0 ${
                message.type === 'error'
                  ? 'text-tampered-text'
                  : message.type === 'success'
                    ? 'text-verified-text'
                    : 'text-primary-text'
              }`}
              aria-hidden="true"
            >
              {message.type === 'error'
                ? 'error'
                : message.type === 'success'
                  ? 'check_circle'
                  : 'mark_email_unread'}
            </span>
            <span className="text-body-sm text-on-surface-muted">{message.text}</span>
          </div>

          <button
            type="button"
            onClick={onGuestVerify}
            className="w-full bg-surface-recessed border border-border-recessed hover:border-primary-text/60 rounded-sm px-3.5 py-2.5 flex items-center justify-between gap-2 text-body-sm text-on-surface transition-colors duration-state-change ease-state-change"
          >
            <span>Enter Guest Verify mode (no login required) →</span>
          </button>

          <p className="text-center text-body-sm text-on-surface-muted">
            Personal photos and private keys stay in your browser.
          </p>
        </section>
      </main>
    </div>
  );
}
