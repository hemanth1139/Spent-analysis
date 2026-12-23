import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_THEME_ID,
  getThemeMeta,
  type ThemeId,
  type ThemeMode,
} from './themeConfig';

export const THEME_STORAGE_KEY = 'rupeelog-theme';
export const FX_STORAGE_KEY = 'rupeelog-fx';
export const PRIVACY_STORAGE_KEY = 'rupeelog-privacy';

function readStoredTheme(): ThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (
      raw === 'aurora' ||
      raw === 'vault' ||
      raw === 'electric' ||
      raw === 'bento'
    ) {
      return raw;
    }
  } catch {
    // ignore
  }
  return DEFAULT_THEME_ID;
}

function readStoredFx(): boolean {
  try {
    return localStorage.getItem(FX_STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function readStoredPrivacy(): boolean {
  try {
    return localStorage.getItem(PRIVACY_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function syncDocumentAttributes(
  theme: ThemeId,
  mode: ThemeMode,
  fxEnabled: boolean,
  privacyMode: boolean
): void {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  el.dataset.theme = theme;
  el.dataset.mode = mode;
  el.dataset.fx = fxEnabled ? 'on' : 'off';

  if (mode === 'dark') {
    el.classList.add('dark');
  } else {
    el.classList.remove('dark');
  }

  if (privacyMode) {
    el.classList.add('privacy-blur');
    el.setAttribute('data-privacy', 'true');
  } else {
    el.classList.remove('privacy-blur');
    el.setAttribute('data-privacy', 'false');
  }
}

interface ThemeContextValue {
  theme: ThemeId;
  mode: ThemeMode;
  isDark: boolean;
  fxEnabled: boolean;
  privacyMode: boolean;
  setTheme: (next: ThemeId) => void;
  setFxEnabled: (next: boolean) => void;
  toggleFx: () => void;
  setPrivacyMode: (next: boolean) => void;
  togglePrivacy: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(() => readStoredTheme());
  const [fxEnabled, setFxEnabledState] = useState<boolean>(() => readStoredFx());
  const [privacyMode, setPrivacyModeState] = useState<boolean>(() =>
    readStoredPrivacy()
  );

  const meta = getThemeMeta(theme);
  const mode = meta.mode;

  const setTheme = useCallback((next: ThemeId) => {
    setThemeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const setFxEnabled = useCallback((next: boolean) => {
    setFxEnabledState(next);
    try {
      localStorage.setItem(FX_STORAGE_KEY, next ? 'on' : 'off');
    } catch {
      // ignore
    }
  }, []);

  const toggleFx = useCallback(() => {
    setFxEnabledState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(FX_STORAGE_KEY, next ? 'on' : 'off');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setPrivacyMode = useCallback((next: boolean) => {
    setPrivacyModeState(next);
    try {
      localStorage.setItem(PRIVACY_STORAGE_KEY, next ? 'true' : 'false');
    } catch {
      // ignore
    }
  }, []);

  const togglePrivacy = useCallback(() => {
    setPrivacyModeState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PRIVACY_STORAGE_KEY, next ? 'true' : 'false');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    syncDocumentAttributes(theme, mode, fxEnabled, privacyMode);
  }, [theme, mode, fxEnabled, privacyMode]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      mode,
      isDark: mode === 'dark',
      fxEnabled,
      privacyMode,
      setTheme,
      setFxEnabled,
      toggleFx,
      setPrivacyMode,
      togglePrivacy,
    }),
    [
      theme,
      mode,
      fxEnabled,
      privacyMode,
      setTheme,
      setFxEnabled,
      toggleFx,
      setPrivacyMode,
      togglePrivacy,
    ]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
