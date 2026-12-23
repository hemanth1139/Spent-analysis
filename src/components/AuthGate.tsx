import { Lock, LogIn } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { BrandLockup } from './Logo';

interface AuthGateProps {
  onAuthenticated: (email: string) => void;
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email: cleanEmail, password }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        authenticated?: boolean;
        email?: string;
        error?: string;
      };

      if (!res.ok || !data.authenticated) {
        setError(data.error || 'Invalid email or password.');
        return;
      }

      onAuthenticated(data.email || cleanEmail);
    } catch {
      setError('Could not reach the login server. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-transparent p-4 text-fg">
      <div className="card-flat w-full max-w-sm p-6">
        <div className="space-y-1.5">
          <BrandLockup />
          <p className="text-xs text-fg-muted">
            Personal monthly expense &amp; investment tracker
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-3.5">
          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-fg-muted">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="input-flat mt-1 w-full px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-fg-muted">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="input-flat mt-1 w-full px-3 text-sm"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-error/40 bg-bg px-3 py-2 text-xs text-error">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn-primary inline-flex w-full items-center justify-center gap-2 px-4 text-sm"
          >
            <LogIn className="h-4 w-4" />
            {busy ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-fg-muted">
          <Lock className="h-3 w-3" />
          <span>Data saved locally in your browser</span>
        </div>
      </div>
    </div>
  );
}
