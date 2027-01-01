import { useCallback, useEffect, useState } from 'react';
import type { ThemePreference } from '../types';

const STORAGE_KEY = 'presensiku-theme';

function getStoredTheme(): ThemePreference {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'light' || raw === 'dark') return raw;
  } catch {
    // ignore storage errors
  }
  return 'system';
}

function getSystemDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function resolveDark(pref: ThemePreference): boolean {
  if (pref === 'dark') return true;
  if (pref === 'light') return false;
  return getSystemDark();
}

export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>(getStoredTheme);
  const [isDark, setIsDark] = useState<boolean>(() => resolveDark(getStoredTheme()));

  const applyTheme = useCallback((pref: ThemePreference) => {
    const dark = resolveDark(pref);
    setIsDark(dark);

    const root = document.documentElement;
    root.classList.toggle('dark', dark);

    const schemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (schemeMeta) {
      schemeMeta.setAttribute('content', pref === 'system' ? 'light dark' : pref);
    }

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', dark ? '#111315' : '#0f766e');
    }
  }, []);

  useEffect(() => {
    applyTheme(preference);

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = () => {
      if (preference === 'system') {
        applyTheme('system');
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const next = getStoredTheme();
        setPreferenceState(next);
        applyTheme(next);
      }
    };

    mq.addEventListener('change', handleMediaChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      mq.removeEventListener('change', handleMediaChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, [preference, applyTheme]);

  const setTheme = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    try {
      if (next === 'system') {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleQuick = useCallback(() => {
    const target: 'light' | 'dark' = isDark ? 'light' : 'dark';
    const systemTarget: 'light' | 'dark' = getSystemDark() ? 'dark' : 'light';
    if (target === systemTarget) {
      setTheme('system');
    } else {
      setTheme(target);
    }
  }, [isDark, setTheme]);

  return { preference, isDark, setTheme, toggleQuick };
}
