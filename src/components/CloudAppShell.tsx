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
  loadCsvPresets,
  loadImportHistory,
  loadPendingImport,
  loadRules,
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
    rules: loadRules(),
    importHistory: loadImportHistory(),
    settings: loadSettings(),
    pendingImport: loadPendingImport(),
    csvPresets: loadCsvPresets(),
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
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F8FAFC] p-4 dark:bg-[#0F172A]">
        <Loader2 className="h-7 w-7 animate-spin text-[#2563EB]" />
        <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
          Checking session…
        </p>
      </div>
    );
  }

  // 3. Offline before session could be verified
  if (!sessionUser && !isOnline && sessionCheckError) {
    return (
      <div className="flex min-h-screen flex-col bg-[#F8FAFC] dark:bg-[#0F172A]">
        <OfflineBanner isOnline={false} />
        <div className="flex flex-1 items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-[#1E293B]">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <WifiOff className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-base font-bold text-[#0F172A] dark:text-white">
              You are offline
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
              You are offline — reconnect to load your data from Neon Postgres.
            </p>
            <button
              type="button"
              onClick={() => void refreshSession()}
              className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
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
      <div className="flex min-h-screen flex-col bg-[#F8FAFC] dark:bg-[#0F172A]">
        <OfflineBanner isOnline={false} />
        <div className="flex flex-1 items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-[#1E293B]">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <WifiOff className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-base font-bold text-[#0F172A] dark:text-white">
              You are offline
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
              You are offline — reconnect to load your data from Neon Postgres.
            </p>
            <button
              type="button"
              onClick={() => void reloadData()}
              className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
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
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F8FAFC] p-4 dark:bg-[#0F172A]">
        <Loader2 className="h-7 w-7 animate-spin text-[#2563EB]" />
        <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
          Loading your data from Neon Postgres…
        </p>
      </div>
    );
  }

  // 7. Initial data load error
  if (!remoteData && syncError) {
    return (
      <div className="flex min-h-screen flex-col bg-[#F8FAFC] dark:bg-[#0F172A]">
        <OfflineBanner isOnline={isOnline} syncError={syncError} onRetry={() => void reloadData()} />
        <div className="flex flex-1 items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-[#1E293B]">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-[#B91C1C] dark:bg-red-950/50 dark:text-red-300">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-base font-bold text-[#0F172A] dark:text-white">
              Could not load your ledger
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
              {syncError}
            </p>
            <div className="mt-5 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void reloadData()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800"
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
      <div className="flex min-h-screen flex-col bg-[#F8FAFC] dark:bg-[#0F172A]">
        <OfflineBanner isOnline={isOnline} syncError={syncError} />
        <div className="flex flex-1 items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-[#1E293B]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400">
                  {localCleared ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <CloudUpload className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h1 className="text-base font-bold text-[#0F172A] dark:text-white">
                    {localCleared
                      ? 'Verified & cleared local copy'
                      : 'Migrate your local data to Neon'}
                  </h1>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    Signed in as {sessionUser.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[#64748B] transition hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>

            {!migrationVerification && (
              <>
                <p className="mt-4 text-xs leading-relaxed text-[#475569] dark:text-slate-300">
                  We found existing data in this browser. Migrate it to your private Neon
                  Postgres account so it stays synced across your phone and laptop. Your local
                  copy is only removed after every count and rupee total is verified.
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs sm:grid-cols-3 dark:border-slate-700 dark:bg-[#0F172A]">
                  <div>
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400">Transactions</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-[#0F172A] dark:text-white">
                      {localMetrics.txCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400">Total Debit</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-[#0F172A] dark:text-white">
                      {formatINR(localMetrics.debitTotal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400">Total Credit</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-[#0F172A] dark:text-white">
                      {formatINR(localMetrics.creditTotal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400">Categories</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-[#0F172A] dark:text-white">
                      {localMetrics.categoriesCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400">Rules</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-[#0F172A] dark:text-white">
                      {localMetrics.rulesCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400">Import History</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-[#0F172A] dark:text-white">
                      {localMetrics.historyCount}
                    </div>
                  </div>
                  <div className="col-span-2 sm:col-span-3">
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                      Pending Import Review:{' '}
                      <span className="font-semibold text-[#0F172A] dark:text-white">
                        {localMetrics.hasPendingImport ? 'Yes (will be preserved)' : 'None'}
                      </span>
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
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-red-200 bg-red-50 text-[#B91C1C] dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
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

                <div className="overflow-hidden rounded-xl border border-[#E2E8F0] dark:border-slate-700">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] text-[11px] text-[#64748B] dark:bg-[#0F172A] dark:text-slate-400">
                      <tr>
                        <th className="px-3 py-2 font-medium">Metric</th>
                        <th className="px-3 py-2 text-right font-medium">Local</th>
                        <th className="px-3 py-2 text-right font-medium">Neon</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] tabular-nums dark:divide-slate-700">
                      <tr>
                        <td className="px-3 py-2 text-[#475569] dark:text-slate-300">Transactions</td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] dark:text-white">
                          {migrationVerification.local.txCount}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] dark:text-white">
                          {migrationVerification.remote.txCount}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 text-[#475569] dark:text-slate-300">Debit total</td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] dark:text-white">
                          {formatINR(migrationVerification.local.debitTotal)}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] dark:text-white">
                          {formatINR(migrationVerification.remote.debitTotal)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 text-[#475569] dark:text-slate-300">Credit total</td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] dark:text-white">
                          {formatINR(migrationVerification.local.creditTotal)}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] dark:text-white">
                          {formatINR(migrationVerification.remote.creditTotal)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 text-[#475569] dark:text-slate-300">Categories</td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] dark:text-white">
                          {migrationVerification.local.categoriesCount}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] dark:text-white">
                          {migrationVerification.remote.categoriesCount}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 text-[#475569] dark:text-slate-300">Rules</td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] dark:text-white">
                          {migrationVerification.local.rulesCount}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] dark:text-white">
                          {migrationVerification.remote.rulesCount}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 text-[#475569] dark:text-slate-300">Import history</td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] dark:text-white">
                          {migrationVerification.local.historyCount}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] dark:text-white">
                          {migrationVerification.remote.historyCount}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 text-[#475569] dark:text-slate-300">Pending import</td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] dark:text-white">
                          {migrationVerification.local.hasPendingImport ? 'Yes' : 'No'}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] dark:text-white">
                          {migrationVerification.remote.hasPendingImport ? 'Yes' : 'No'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {migrationError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#B91C1C] dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {migrationError}
              </div>
            )}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              {localCleared ? (
                <button
                  type="button"
                  disabled={migrationBusy}
                  onClick={() => void handleContinueAfterMigration()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                >
                  {migrationBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Continue to App
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={migrationBusy || !isOnline}
                    onClick={() => void handleMigrateAndVerify()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                  >
                    {migrationBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CloudUpload className="h-4 w-4" />
                    )}
                    Migrate &amp; Verify
                  </button>
                  <button
                    type="button"
                    disabled={migrationBusy || !isOnline}
                    onClick={() => void handleStartFresh()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] disabled:opacity-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800"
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
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0F172A]">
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
