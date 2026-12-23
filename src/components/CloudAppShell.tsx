import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Loader2,
  LogOut,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { App } from '../App';
import { allowedEmail, getNeonClient, isNeonConfigured } from '../lib/neonClient';
import {
  loadAllFromNeon,
  migrateLocalSnapshotToNeon,
  seedDefaultsForNewUser,
  type RemoteUserData,
} from '../lib/neonRepo';
import { formatINR } from '../utils/format';
import {
  clearMigratedLocalData,
  computeSnapshotMetrics,
  hasLocalDataToMigrate,
  type LocalSnapshot,
  type MigrationVerification,
} from '../utils/neonMigration';
import {
  loadCategories,
  loadInvestments,
  loadSettings,
  loadTransactions,
} from '../utils/storage';
import { AuthGate } from './AuthGate';
import { OfflineBanner } from './OfflineBanner';

interface SessionUser {
  id: string;
  email: string;
}

function readLocalSnapshot(): LocalSnapshot {
  return {
    transactions: loadTransactions(),
    categories: loadCategories(),
    investments: loadInvestments(),
    settings: loadSettings(),
  };
}

export function CloudAppShell() {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [sessionLoading, setSessionLoading] = useState<boolean>(isNeonConfigured);
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [sessionCheckError, setSessionCheckError] = useState<string | null>(null);

  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [remoteData, setRemoteData] = useState<RemoteUserData | null>(null);
  const [dataVersion, setDataVersion] = useState<number>(0);
  const [syncError, setSyncError] = useState<string | null>(null);

  // One-time local migration state
  const [localSnapshot, setLocalSnapshot] = useState<LocalSnapshot | null>(null);
  const [migrationBusy, setMigrationBusy] = useState<boolean>(false);
  const [migrationVerification, setMigrationVerification] =
    useState<MigrationVerification | null>(null);
  const [migrationError, setMigrationError] = useState<string | null>(null);
  const [localCleared, setLocalCleared] = useState<boolean>(false);

  const autoSeededUserRef = useRef<string | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);

  // Track browser online / offline events
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const fetchSessionState = useCallback(async (): Promise<{
    user: SessionUser | null;
    error: string | null;
  }> => {
    const client = getNeonClient();
    const res = await client.auth.getSession();
    const user = res?.data?.user ?? null;
    const email = user?.email?.trim().toLowerCase() ?? '';

    if (!user || !user.id) {
      return { user: null, error: null };
    }

    if (allowedEmail && email !== allowedEmail) {
      try {
        await client.auth.signOut();
      } catch {
        // ignore sign-out error on unauthorized rejection
      }
      return { user: null, error: null };
    }

    return { user: { id: user.id, email: user.email || email }, error: null };
  }, []);

  const refreshSession = useCallback(async () => {
    if (!isNeonConfigured) {
      setSessionLoading(false);
      return;
    }

    setSessionLoading(true);
    setSessionCheckError(null);
    try {
      const { user, error } = await fetchSessionState();
      if (!user) {
        loadedUserIdRef.current = null;
        setSessionUser(null);
        setRemoteData(null);
        setLocalSnapshot(null);
        setMigrationVerification(null);
        setMigrationError(null);
        setLocalCleared(false);
        setSessionCheckError(error);
        return;
      }
      setSessionUser(user);
    } catch (err) {
      loadedUserIdRef.current = null;
      setSessionCheckError(
        err instanceof Error ? err.message : 'Unable to verify your session.'
      );
      setSessionUser(null);
    } finally {
      setSessionLoading(false);
    }
  }, [fetchSessionState]);

  useEffect(() => {
    if (!isNeonConfigured) return;
    let cancelled = false;

    const checkInitialSession = async () => {
      try {
        const { user, error } = await fetchSessionState();
        if (cancelled) return;
        if (!user) {
          loadedUserIdRef.current = null;
          setSessionUser(null);
          setRemoteData(null);
          setLocalSnapshot(null);
          setMigrationVerification(null);
          setMigrationError(null);
          setLocalCleared(false);
          setSessionCheckError(error);
          return;
        }
        setSessionCheckError(null);
        setSessionUser(user);
      } catch (err) {
        if (cancelled) return;
        loadedUserIdRef.current = null;
        setSessionCheckError(
          err instanceof Error ? err.message : 'Unable to verify your session.'
        );
        setSessionUser(null);
      } finally {
        if (!cancelled) {
          setSessionLoading(false);
        }
      }
    };

    void checkInitialSession();
    return () => {
      cancelled = true;
    };
  }, [fetchSessionState]);

  const fetchUserDataSnapshot = useCallback(async (userId: string) => {
    const data = await loadAllFromNeon(userId);

    if (data.isFirstTimeUser && !data.localMigratedAt) {
      if (hasLocalDataToMigrate()) {
        return { data, snapshot: readLocalSnapshot() as LocalSnapshot | null };
      }

      if (autoSeededUserRef.current !== userId) {
        autoSeededUserRef.current = userId;
        await seedDefaultsForNewUser(userId);
        const seeded = await loadAllFromNeon(userId);
        return { data: seeded, snapshot: null };
      }
    }

    return { data, snapshot: null };
  }, []);

  const loadUserData = useCallback(
    async (userId: string, bumpVersion = false) => {
      setDataLoading(true);
      setSyncError(null);
      try {
        const { data, snapshot } = await fetchUserDataSnapshot(userId);
        loadedUserIdRef.current = userId;
        setLocalSnapshot(snapshot);
        setRemoteData(data);
        if (bumpVersion) setDataVersion((v) => v + 1);
      } catch (err) {
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Failed to load your data from Neon Postgres.'
        );
      } finally {
        setDataLoading(false);
      }
    },
    [fetchUserDataSnapshot]
  );

  useEffect(() => {
    if (!sessionUser) return;
    if (loadedUserIdRef.current === sessionUser.id) return;
    if (!isOnline) return;

    let cancelled = false;
    const run = async () => {
      try {
        const { data, snapshot } = await fetchUserDataSnapshot(sessionUser.id);
        if (cancelled) return;
        loadedUserIdRef.current = sessionUser.id;
        setSyncError(null);
        setLocalSnapshot(snapshot);
        setRemoteData(data);
      } catch (err) {
        if (cancelled) return;
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Failed to load your data from Neon Postgres.'
        );
      } finally {
        if (!cancelled) {
          setDataLoading(false);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [sessionUser, isOnline, fetchUserDataSnapshot]);

  const reloadData = useCallback(async () => {
    if (!sessionUser) {
      await refreshSession();
      return;
    }
    await loadUserData(sessionUser.id, true);
  }, [sessionUser, refreshSession, loadUserData]);

  const handleSignOut = useCallback(async () => {
    try {
      const client = getNeonClient();
      await client.auth.signOut();
    } catch {
      // clear local session state regardless
    }
    autoSeededUserRef.current = null;
    loadedUserIdRef.current = null;
    setSessionUser(null);
    setRemoteData(null);
    setSyncError(null);
    setLocalSnapshot(null);
    setMigrationVerification(null);
    setMigrationError(null);
    setLocalCleared(false);
  }, []);

  const handleMigrateAndVerify = useCallback(async () => {
    if (!sessionUser || !localSnapshot) return;
    if (!isOnline) {
      setMigrationError('You are offline. Reconnect to migrate your data to Neon.');
      return;
    }

    setMigrationBusy(true);
    setMigrationError(null);
    try {
      const result = await migrateLocalSnapshotToNeon(sessionUser.id, localSnapshot);
      setMigrationVerification(result);

      if (result.ok) {
        clearMigratedLocalData();
        setLocalCleared(true);
      }
    } catch (err) {
      setMigrationError(
        err instanceof Error ? err.message : 'Migration failed. Local data was not modified.'
      );
    } finally {
      setMigrationBusy(false);
    }
  }, [sessionUser, localSnapshot, isOnline]);

  const handleStartFresh = useCallback(async () => {
    if (!sessionUser) return;
    if (!isOnline) {
      setMigrationError('You are offline. Reconnect to initialize your cloud account.');
      return;
    }

    setMigrationBusy(true);
    setMigrationError(null);
    try {
      await seedDefaultsForNewUser(sessionUser.id);
      setMigrationVerification(null);
      setLocalCleared(false);
      await loadUserData(sessionUser.id, true);
    } catch (err) {
      setMigrationError(
        err instanceof Error ? err.message : 'Failed to initialize your cloud account.'
      );
    } finally {
      setMigrationBusy(false);
    }
  }, [sessionUser, isOnline, loadUserData]);

  const handleContinueAfterMigration = useCallback(async () => {
    if (!sessionUser) return;
    setMigrationBusy(true);
    setMigrationError(null);
    try {
      setMigrationVerification(null);
      setLocalCleared(false);
      setLocalSnapshot(null);
      await loadUserData(sessionUser.id, true);
    } finally {
      setMigrationBusy(false);
    }
  }, [sessionUser, loadUserData]);

  // 1. Missing env vars -> AuthGate shows setup instructions
  if (!isNeonConfigured) {
    return <AuthGate isOnline={isOnline} onAuthenticated={() => {}} />;
  }

  // 2. Checking session
  if (sessionLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-bg p-4 text-fg">
        <Loader2 className="h-7 w-7 animate-spin text-fg motion-reduce:animate-none" />
        <p className="text-xs font-medium text-fg-muted">
          Checking session…
        </p>
      </div>
    );
  }

  // 3. Offline before session could be verified
  if (!sessionUser && !isOnline && sessionCheckError) {
    return (
      <div className="flex min-h-screen flex-col bg-bg text-fg">
        <OfflineBanner isOnline={false} />
        <div className="flex flex-1 items-center justify-center p-4">
          <div className="card-surface w-full max-w-sm rounded-2xl p-6 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-cashback/15 text-cashback">
              <WifiOff className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-base font-bold text-fg">
              You are offline
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">
              You are offline — reconnect to load your data from Neon Postgres.
            </p>
            <button
              type="button"
              onClick={() => void refreshSession()}
              className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-fg transition-all duration-150 hover:bg-accent-hover motion-reduce:transition-none"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. Not authenticated -> AuthGate
  if (!sessionUser) {
    return <AuthGate isOnline={isOnline} onAuthenticated={() => void refreshSession()} />;
  }

  // 5. Offline before initial remote data is loaded
  if (!isOnline && !remoteData) {
    return (
      <div className="flex min-h-screen flex-col bg-bg text-fg">
        <OfflineBanner isOnline={false} />
        <div className="flex flex-1 items-center justify-center p-4">
          <div className="card-surface w-full max-w-sm rounded-2xl p-6 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-cashback/15 text-cashback">
              <WifiOff className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-base font-bold text-fg">
              You are offline
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">
              You are offline — reconnect to load your data from Neon Postgres.
            </p>
            <button
              type="button"
              onClick={() => void reloadData()}
              className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-fg transition-all duration-150 hover:bg-accent-hover motion-reduce:transition-none"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 6. Loading initial remote data
  if (!remoteData && (dataLoading || !syncError)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-bg p-4 text-fg">
        <Loader2 className="h-7 w-7 animate-spin text-fg motion-reduce:animate-none" />
        <p className="text-xs font-medium text-fg-muted">
          Loading your data from Neon Postgres…
        </p>
      </div>
    );
  }

  // 7. Initial data load error
  if (!remoteData && syncError) {
    return (
      <div className="flex min-h-screen flex-col bg-bg text-fg">
        <OfflineBanner isOnline={isOnline} syncError={syncError} onRetry={() => void reloadData()} />
        <div className="flex flex-1 items-center justify-center p-4">
          <div className="card-surface w-full max-w-md rounded-2xl p-6 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-expense/15 text-expense">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-base font-bold text-fg">
              Could not load your ledger
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">
              {syncError}
            </p>
            <div className="mt-5 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void reloadData()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-fg transition-all duration-150 hover:bg-accent-hover motion-reduce:transition-none"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-fg transition-colors duration-150 hover:bg-surface-hover motion-reduce:transition-none"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 8. One-time local-to-Neon migration card for first-time user with existing local data
  if (remoteData && remoteData.isFirstTimeUser && !remoteData.localMigratedAt && localSnapshot) {
    const localMetrics = computeSnapshotMetrics(localSnapshot);

    return (
      <div className="flex min-h-screen flex-col bg-bg text-fg">
        <OfflineBanner isOnline={isOnline} syncError={syncError} />
        <div className="flex flex-1 items-center justify-center p-4">
          <div className="card-surface w-full max-w-lg rounded-2xl p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-elevated text-fg">
                  {localCleared ? (
                    <CheckCircle2 className="h-5 w-5 text-income" />
                  ) : (
                    <CloudUpload className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h1 className="text-base font-bold text-fg">
                    {localCleared
                      ? 'Verified & cleared local copy'
                      : 'Migrate your local data to Neon'}
                  </h1>
                  <p className="text-xs text-fg-muted">
                    Signed in as {sessionUser.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-fg-muted transition-colors duration-150 hover:bg-surface-hover hover:text-fg motion-reduce:transition-none"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>

            {!migrationVerification && (
              <>
                <p className="mt-4 text-xs leading-relaxed text-fg-muted">
                  We found existing data in this browser. Migrate it to your private Neon
                  Postgres account so it stays synced across your phone and laptop. Your local
                  copy is only removed after every count and rupee total is verified.
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-border bg-surface-elevated p-3.5 text-xs sm:grid-cols-3">
                  <div>
                    <div className="text-[11px] text-fg-muted">Transactions</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-fg">
                      {localMetrics.txCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-fg-muted">Total Debit</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-fg">
                      {formatINR(localMetrics.debitTotal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-fg-muted">Total Credit</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-fg">
                      {formatINR(localMetrics.creditTotal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-fg-muted">Categories</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-fg">
                      {localMetrics.categoriesCount}
                    </div>
                  </div>
                </div>
              </>
            )}

            {migrationVerification && (
              <div className="mt-4 space-y-3">
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                    migrationVerification.ok
                      ? 'border-income/40 bg-income/10 text-income'
                      : 'border-expense/40 bg-expense/10 text-expense'
                  }`}
                >
                  {migrationVerification.ok ? (
                    <span className="font-semibold">
                      Verified &amp; cleared local copy — all counts and rupee totals match Neon
                      Postgres.
                    </span>
                  ) : (
                    <div>
                      <p className="font-semibold">
                        Verification found mismatches — localStorage was left completely untouched.
                      </p>
                      <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                        {migrationVerification.issues.map((issue) => (
                          <li key={issue}>{issue}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="overflow-hidden rounded-xl border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-elevated text-[11px] text-fg-muted">
                      <tr>
                        <th className="px-3 py-2 font-medium">Metric</th>
                        <th className="px-3 py-2 text-right font-medium">Local</th>
                        <th className="px-3 py-2 text-right font-medium">Neon</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border tabular-nums">
                      <tr>
                        <td className="px-3 py-2 text-fg-muted">Transactions</td>
                        <td className="px-3 py-2 text-right font-medium text-fg">
                          {migrationVerification.local.txCount}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-fg">
                          {migrationVerification.remote.txCount}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 text-fg-muted">Debit total</td>
                        <td className="px-3 py-2 text-right font-medium text-fg">
                          {formatINR(migrationVerification.local.debitTotal)}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-fg">
                          {formatINR(migrationVerification.remote.debitTotal)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 text-fg-muted">Credit total</td>
                        <td className="px-3 py-2 text-right font-medium text-fg">
                          {formatINR(migrationVerification.local.creditTotal)}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-fg">
                          {formatINR(migrationVerification.remote.creditTotal)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 text-fg-muted">Categories</td>
                        <td className="px-3 py-2 text-right font-medium text-fg">
                          {migrationVerification.local.categoriesCount}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-fg">
                          {migrationVerification.remote.categoriesCount}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {migrationError && (
              <div className="mt-3 rounded-xl border border-expense/40 bg-expense/10 px-3 py-2 text-xs text-expense">
                {migrationError}
              </div>
            )}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              {localCleared ? (
                <button
                  type="button"
                  disabled={migrationBusy}
                  onClick={() => void handleContinueAfterMigration()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition-all duration-150 hover:bg-accent-hover disabled:opacity-50 motion-reduce:transition-none"
                >
                  {migrationBusy && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
                  Continue to App
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={migrationBusy || !isOnline}
                    onClick={() => void handleMigrateAndVerify()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-accent-fg transition-all duration-150 hover:bg-accent-hover disabled:opacity-50 motion-reduce:transition-none"
                  >
                    {migrationBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                    ) : (
                      <CloudUpload className="h-4 w-4" />
                    )}
                    Migrate &amp; Verify
                  </button>
                  <button
                    type="button"
                    disabled={migrationBusy || !isOnline}
                    onClick={() => void handleStartFresh()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-xs font-semibold text-fg transition-colors duration-150 hover:bg-surface-hover disabled:opacity-50 motion-reduce:transition-none"
                  >
                    Start fresh (keep local backup)
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 9. Ready — render banner + App backed by Neon
  if (!remoteData) {
    return null;
  }

  return (
    <div className="min-h-screen bg-bg text-fg">
      <OfflineBanner isOnline={isOnline} syncError={syncError} onRetry={() => void reloadData()} />
      <App
        key={`${sessionUser.id}-${dataVersion}`}
        cloudSession={{
          userId: sessionUser.id,
          email: sessionUser.email,
          initialData: remoteData,
          isOnline,
          onSignOut: handleSignOut,
          onSyncError: setSyncError,
          onClearSyncError: () => setSyncError(null),
          onRefresh: reloadData,
        }}
      />
    </div>
  );
}
