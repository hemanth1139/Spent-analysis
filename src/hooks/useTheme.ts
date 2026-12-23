import { useCallback, useEffect, useState } from 'react';

export type RupeeLogThemePreference = 'midnight' | 'light' | 'system';
export type ResolvedTheme = 'midnight' | 'light';

export const RUPEELOG_THEME_STORAGE_KEY = 'rupeelog-theme';

function readStoredThemePreference(): RupeeLogThemePreference {
  try {
    const raw = localStorage.getItem(RUPEELOG_THEME_STORAGE_KEY);
    if (raw === 'midnight' || raw === 'light' || raw === 'system') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'midnight';
}

function getSystemResolvedTheme(): ResolvedTheme {
  if (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'midnight';
  }
  return 'light';
}

export function resolveThemePreference(
  pref: RupeeLogThemePreference
): ResolvedTheme {
  if (pref === 'system') return getSystemResolvedTheme();
  return pref;
}

function applyThemeToDocument(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', resolved);
  if (resolved === 'midnight') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

export function useTheme() {
  const [preference, setPreferenceState] = useState<RupeeLogThemePreference>(() =>
    readStoredThemePreference()
  );
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    resolveThemePreference(readStoredThemePreference())
  );

  const setThemePreference = useCallback((next: RupeeLogThemePreference) => {
    setPreferenceState(next);
    try {
      localStorage.setItem(RUPEELOG_THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    const resolved = resolveThemePreference(next);
    setResolvedTheme(resolved);
    applyThemeToDocument(resolved);
  }, []);

  useEffect(() => {
    const resolved = resolveThemePreference(preference);
    setResolvedTheme(resolved);
    applyThemeToDocument(resolved);

    if (preference !== 'system' || !window.matchMedia) return;

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      const nextResolved = getSystemResolvedTheme();
      setResolvedTheme(nextResolved);
      applyThemeToDocument(nextResolved);
    };

    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, [preference]);

  return {
    themePreference: preference,
    resolvedTheme,
    setThemePreference,
    isDark: resolvedTheme === 'midnight',
  };
}
