'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type PortalTheme = 'light' | 'dark';
const KEY = 'portal-theme';

const ThemeContext = createContext<{ theme: PortalTheme; setTheme: (t: PortalTheme) => void }>({ theme: 'light', setTheme: () => {} });

/** Tema del panel: claro (por defecto, para trabajar de día) u oscuro. Se recuerda en este navegador. */
export function usePortalThemeState(): [PortalTheme, (t: PortalTheme) => void] {
  const [theme, setThemeState] = useState<PortalTheme>('light');
  useEffect(() => {
    try {
      if (localStorage.getItem(KEY) === 'dark') setThemeState('dark');
    } catch { /* sin almacenamiento */ }
  }, []);
  const setTheme = useCallback((t: PortalTheme) => {
    setThemeState(t);
    try { localStorage.setItem(KEY, t); } catch { /* ignore */ }
  }, []);
  return [theme, setTheme];
}

export const PortalThemeProvider = ThemeContext.Provider;
export const usePortalTheme = () => useContext(ThemeContext);
