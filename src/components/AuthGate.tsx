import { LogIn, ShieldCheck, UserPlus, WifiOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { allowedEmail, getNeonClient, isNeonConfigured } from '../lib/neonClient';
import { AppLogo } from './Logo';

interface AuthGateProps {
  isOnline: boolean;
  onAuthenticated: () => void;
}

export function AuthGate({ isOnline, onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState(allowedEmail || '');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!isNeonConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4 dark:bg-[#0C0B09]">
        <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm dark:border-[#2B261C] dark:bg-[#171410]">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5ECD2] text-[#8A6D1F] dark:text-[#E7C86A] dark:bg-[#D4AF37]/15 dark:text-[#E7C86A]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-[#0F172A] dark:text-white">
            Connect Neon Auth & Data API
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
            Add your public Neon endpoints to <code className="font-mono">.env</code> (local) and
            Vercel Environment Variables:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-[11px] text-[#0F172A] dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-slate-200">{`VITE_NEON_AUTH_URL=https://<ep>.neonauth.<region>.aws.neon.tech/neondb/auth
VITE_NEON_DATA_API_URL=https://<ep>.apirest.<region>.aws.neon.tech/neondb/rest/v1`}</pre>
          <p className="mt-3 text-[11px] text-[#B91C1C] dark:text-red-400">
            Never put your <code className="font-mono">postgresql://</code> connection string or
            database password in any <code className="font-mono">VITE_</code> variable.
          </p>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isOnline) {
      setError('You are offline. Connect to the internet to sign in.');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (allowedEmail && cleanEmail !== allowedEmail) {
      setError('This account is not authorized to access this personal tracker.');
      return;
    }

    setBusy(true);
    try {
      const client = getNeonClient();
      if (mode === 'signin') {
        const res = await client.auth.signIn.email({ email: cleanEmail, password });
        if (res.error) {
          setError(res.error.message || 'Sign-in failed. Check your email and password.');
          return;
        }
      } else {
        const res = await client.auth.signUp.email({
          email: cleanEmail,
          password,
          name: name.trim() || 'Owner',
        });
        if (res.error) {
          setError(res.error.message || 'Sign-up failed. Public sign-ups may be disabled.');
          return;
        }
      }
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication error.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4 dark:bg-[#0C0B09]">
      <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm dark:border-[#2B261C] dark:bg-[#171410]">
        <div className="flex items-center gap-3">
          <AppLogo className="h-10 w-10 shrink-0 rounded-xl" />
          <div>
            <h1 className="text-base font-bold text-[#0F172A] dark:text-white">
              RupeeLog
            </h1>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400">
              Private single-user finance tracker
            </p>
          </div>
        </div>

        {!isOnline && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-300 bg-[#FEF3C7] px-3 py-2 text-xs text-[#92400E]">
            <WifiOff className="h-4 w-4 shrink-0" />
            You are offline. Reconnect to sign in.
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-[#F8FAFC] p-1 dark:bg-[#0C0B09]">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError('');
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'signin'
                ? 'bg-white text-[#0F172A] shadow-xs dark:bg-[#171410] dark:text-white'
                : 'text-[#64748B] dark:text-slate-400'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError('');
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'signup'
                ? 'bg-white text-[#0F172A] shadow-xs dark:bg-[#171410] dark:text-white'
                : 'text-[#64748B] dark:text-slate-400'
            }`}
          >
            First-Time Setup
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {mode === 'signup' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-base outline-none focus:border-[#C9A22E] sm:text-sm dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-white"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
              Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-base outline-none focus:border-[#C9A22E] sm:text-sm dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
              Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-base outline-none focus:border-[#C9A22E] sm:text-sm dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-white"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#B91C1C] dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !isOnline}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] py-2.5 text-sm font-semibold text-[#1C1503] transition hover:bg-[#C9A22E] disabled:opacity-50 dark:text-[#1C1503]"
          >
            {mode === 'signin' ? (
              <>
                <LogIn className="h-4 w-4" />
                {busy ? 'Signing in…' : 'Sign In'}
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                {busy ? 'Creating account…' : 'Create My Account'}
              </>
            )}
          </button>
        </form>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-[#64748B] dark:text-slate-400">
          Secured with Neon Auth & Postgres Row Level Security. After creating your account,
          disable public sign-ups in Neon Auth.
        </p>
      </div>
    </div>
  );
}
