import { Loader2 } from 'lucide-react';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App.tsx';
import { AuthGate } from './components/AuthGate.tsx';
import { registerServiceWorker } from './utils/pwa';

registerServiceWorker();

function RootShell() {
  const [checking, setChecking] = useState(true);
  const [authEmail, setAuthEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/login', { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as { authenticated?: boolean; email?: string };
        return data.authenticated ? (data.email ?? 'Account') : null;
      })
      .catch(() => null)
      .then((email) => {
        if (!cancelled) {
          setAuthEmail(email);
          setChecking(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSignOut = async () => {
    try {
      await fetch('/api/login', {
        method: 'DELETE',
        credentials: 'same-origin',
      });
    } catch {
      // ignore network errors on sign-out
    }
    setAuthEmail(null);
  };

  if (checking) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-transparent p-4 text-fg">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <p className="text-sm font-medium text-fg-muted">Checking session...</p>
      </div>
    );
  }

  if (!authEmail) {
    return <AuthGate onAuthenticated={(email) => setAuthEmail(email)} />;
  }

  return (
    <App
      accountSession={{
        email: authEmail,
        onSignOut: () => void handleSignOut(),
      }}
    />
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div className="app-bg" aria-hidden="true" />
    <div className="relative z-10 min-h-screen">
      <RootShell />
    </div>
  </StrictMode>
);
