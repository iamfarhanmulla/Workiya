// Look-and-feel choices saved in the browser: light/dark theme, accent colour and the
// sidebar's collapsed state. The early script (lib/earlyScript.js) applies the same keys
// before the first paint; components/ThemeProvider.jsx keeps them in React state.

export const THEME_KEY = "wk-theme";
export const ACCENT_KEY = "wk-accent";
export const SIDEBAR_KEY = "wk-sidebar";

export const THEMES = ["light", "dark"];
export const ACCENTS = ["lime", "teal", "indigo"];
export const SIDEBAR_STATES = ["expanded", "collapsed"];

export const DEFAULT_ACCENT = "lime";
export const DEFAULT_SIDEBAR = "expanded";

function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null; // storage blocked (private mode, policies): fall back to the defaults
  }
}

export function save(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Not saved; the choice still applies until the page is reloaded.
  }
}

const prefersDark = () => typeof window.matchMedia === "function"
  && window.matchMedia("(prefers-color-scheme: dark)").matches;

// The saved theme, else the operating system's setting.
export function readTheme() {
  const saved = read(THEME_KEY);
  if (THEMES.includes(saved)) return saved;
  return prefersDark() ? "dark" : "light";
}

export function readAccent() {
  const saved = read(ACCENT_KEY);
  return ACCENTS.includes(saved) ? saved : DEFAULT_ACCENT;
}

export function readSidebar() {
  const saved = read(SIDEBAR_KEY);
  return SIDEBAR_STATES.includes(saved) ? saved : DEFAULT_SIDEBAR;
}

// Each choice is a data attribute on <html>, which the token CSS reads.
export function applyPrefs({ theme, accent, sidebar }) {
  const root = document.documentElement;
  if (theme) root.setAttribute("data-theme", theme);
  if (accent) root.setAttribute("data-accent", accent);
  if (sidebar) root.setAttribute("data-sidebar", sidebar);
}
