import { Loader2, RefreshCw } from 'lucide-react';
import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App.tsx';
import { AuthGate } from './components/AuthGate.tsx';
import {
  fetchAllDataFromServer,
  type LoadedRemoteData,
} from './lib/apiData.ts';
import { registerServiceWorker } from './utils/pwa';

registerServiceWorker();

function RootShell() {
  const [checking, setChecking] = useState(true);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [initialData, setInitialData] = useState<LoadedRemoteData | null>(null);

  const loadData = useCallback(async () => {
    setDataLoading(true);
    setDataError(null);
    try {
      const data = await fetchAllDataFromServer();
      setInitialData(data);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Unable to load your data from Neon.'
      );
    } finally {
      setDataLoading(false);
    }
  }, []);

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
        if (cancelled) return;
        setAuthEmail(email);
        setChecking(false);
        if (email) {
          void loadData();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  const handleAuthenticated = (email: string) => {
    setAuthEmail(email);
    void loadData();
  };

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
    setInitialData(null);
    setDataError(null);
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
    return <AuthGate onAuthenticated={handleAuthenticated} />;
  }

  if (dataLoading && !initialData) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-transparent p-4 text-fg">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <p className="text-sm font-medium text-fg-muted">Loading your data...</p>
      </div>
    );
  }

  if (dataError && !initialData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-transparent p-4 text-fg">
        <div className="card-flat w-full max-w-sm p-6 text-center space-y-4">
          <p className="text-sm font-semibold text-error">{dataError}</p>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              className="btn-primary inline-flex items-center gap-2 px-4 text-sm"
            >
              <RefreshCw className="h-4 w-4" />
              Retry
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="btn-secondary px-4 text-sm"
            >
              Log out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <App
      key={authEmail}
      accountSession={{
        email: authEmail,
        onSignOut: () => void handleSignOut(),
      }}
      initialData={initialData ?? undefined}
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
