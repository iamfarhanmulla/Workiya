"use client";

import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
} from "react";
import {
  ACCENTS, ACCENT_KEY, DEFAULT_ACCENT, DEFAULT_SIDEBAR, SIDEBAR_KEY, SIDEBAR_STATES, THEMES,
  THEME_KEY,
  applyPrefs, readAccent, readSidebar, readTheme, save,
} from "@/lib/themePrefs";
import { runThemeTransition } from "@/lib/themeTransition";

const noop = () => {};
const ThemeContext = createContext({
  theme: "light",
  accent: DEFAULT_ACCENT,
  sidebar: DEFAULT_SIDEBAR,
  toggle: noop,
  setTheme: noop,
  setAccent: noop,
  setSidebar: noop,
  toggleSidebar: noop,
});

// Light/dark theme, accent colour and sidebar state for the dashboard. Each is saved in
// localStorage and mirrored as a data attribute on <html> (see lib/themePrefs.js).
export function ThemeProvider({ children }) {
  const [prefs, setPrefs] = useState({
    theme: "light", accent: DEFAULT_ACCENT, sidebar: DEFAULT_SIDEBAR,
  });

  // localStorage exists only in the browser; reading it during render would make the
  // server and client HTML differ (hydration mismatch), so it is read after mount.
  useEffect(() => {
    const saved = { theme: readTheme(), accent: readAccent(), sidebar: readSidebar() };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only values
    setPrefs(saved);
    applyPrefs(saved);
  }, []);

  // origin: the element the circular reveal grows from (the pressed button), if any.
  // Picking the theme already shown does nothing (no reveal animation).
  const setTheme = useCallback((next, origin) => {
    if (!THEMES.includes(next) || next === prefs.theme) return;
    runThemeTransition(() => {
      setPrefs((p) => ({ ...p, theme: next }));
      save(THEME_KEY, next);
      applyPrefs({ theme: next });
    }, origin);
  }, [prefs.theme]);

  const toggle = useCallback((origin) => {
    setTheme(prefs.theme === "dark" ? "light" : "dark", origin);
  }, [prefs.theme, setTheme]);

  const setAccent = useCallback((next) => {
    if (!ACCENTS.includes(next)) return;
    setPrefs((p) => ({ ...p, accent: next }));
    save(ACCENT_KEY, next);
    applyPrefs({ accent: next });
  }, []);

  const setSidebar = useCallback((next) => {
    if (!SIDEBAR_STATES.includes(next)) return;
    setPrefs((p) => ({ ...p, sidebar: next }));
    save(SIDEBAR_KEY, next);
    applyPrefs({ sidebar: next });
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebar(prefs.sidebar === "collapsed" ? "expanded" : "collapsed");
  }, [prefs.sidebar, setSidebar]);

  const value = useMemo(() => ({
    ...prefs, toggle, setTheme, setAccent, setSidebar, toggleSidebar,
  }), [prefs, toggle, setTheme, setAccent, setSidebar, toggleSidebar]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
