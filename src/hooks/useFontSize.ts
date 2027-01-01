import { useCallback, useEffect, useState } from 'react';

export type FontSizeScale = 'normal' | 'large';

const STORAGE_KEY = 'presensiku-font-size';

function getStoredScale(): FontSizeScale {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'large' || raw === 'normal') return raw;
  } catch {
    // ignore storage errors
  }
  return 'normal';
}

export function useFontSize() {
  const [fontSize, setFontSizeState] = useState<FontSizeScale>(getStoredScale);

  useEffect(() => {
    document.documentElement.classList.toggle('text-scale-large', fontSize === 'large');
  }, [fontSize]);

  const setFontSize = useCallback((next: FontSizeScale) => {
    setFontSizeState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleFontSize = useCallback(() => {
    setFontSize(fontSize === 'large' ? 'normal' : 'large');
  }, [fontSize, setFontSize]);

  return {
    fontSize,
    isLargeText: fontSize === 'large',
    setFontSize,
    toggleFontSize,
  };
}
