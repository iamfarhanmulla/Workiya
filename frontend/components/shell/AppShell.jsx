"use client";

import {
  useCallback, useEffect, useRef, useState,
} from "react";
import { usePathname } from "next/navigation";
import ViewAsBanner from "@/components/ViewAsBanner";
import AnnouncementBanner from "@/components/AnnouncementBanner";
import { useTheme } from "@/components/ThemeProvider";
import useMediaQuery from "@/hooks/useMediaQuery";
import Sidebar, { SIDEBAR_ID } from "@/components/shell/Sidebar";
import Topbar from "@/components/shell/Topbar";
import CommandPalette from "@/components/shell/CommandPalette";
import ThemeSettings from "@/components/shell/ThemeSettings";
import useShellNav from "@/components/shell/useShellNav";
import { flattenLinks } from "@/components/shell/navMeta";

const DRAWER_QUERY = "(max-width: 1023px)";

// Ctrl/Cmd+K opens the "Jump to" palette; Escape closes the small-screen drawer. It listens on
// window, so it runs last: an Escape a dialog or Theme settings already handled
// (defaultPrevented) closes only that, not the drawer behind it.
function useShellKeys(drawerOpen, dismissDrawer, openPalette) {
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openPalette();
      } else if (e.key === "Escape" && drawerOpen && !e.defaultPrevented) {
        dismissDrawer();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, dismissDrawer, openPalette]);
}

// The small-screen drawer. It closes on any page change (sidebar link, palette, back button)
// and when the screen crosses the drawer breakpoint. Opening moves focus to the first menu
// item; dismissing (Escape, scrim) gives it back to the menu button.
function useDrawer(pathname, isDrawer) {
  const [state, setState] = useState({ open: false, pathname, isDrawer });
  if (state.pathname !== pathname || state.isDrawer !== isDrawer) {
    setState({ open: false, pathname, isDrawer });
  }
  const open = state.open && state.pathname === pathname && state.isDrawer === isDrawer;
  const menuRef = useRef(null);
  const setOpen = useCallback((next) => setState((st) => ({
    ...st, open: typeof next === "function" ? next(st.open) : next,
  })), []);
  const closeDrawer = useCallback(() => setOpen(false), [setOpen]);
  const dismissDrawer = useCallback(() => {
    setOpen(false);
    menuRef.current?.focus();
  }, [setOpen]);
  useEffect(() => {
    if (open) document.getElementById(SIDEBAR_ID)?.querySelector("nav a, nav button")?.focus();
  }, [open]);
  return {
    drawerOpen: open, closeDrawer, dismissDrawer, toggleDrawer: () => setOpen((o) => !o), menuRef,
  };
}

// The palette gives focus back to whatever had it (the search button) when it closes.
function usePalette() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const returnTo = useRef(null);
  const openPalette = useCallback(() => {
    if (!paletteOpen) returnTo.current = document.activeElement;
    setPaletteOpen(true);
  }, [paletteOpen]);
  const closePalette = useCallback(() => {
    setPaletteOpen(false);
    returnTo.current?.focus?.();
  }, []);
  return { paletteOpen, openPalette, closePalette };
}

// Everything the frame needs: the menu, theme state, drawer and palette.
function useShellState() {
  const pathname = usePathname();
  const nav = useShellNav();
  const { sidebar, setSidebar, toggleSidebar } = useTheme();
  const isDrawer = useMediaQuery(DRAWER_QUERY);
  const drawer = useDrawer(pathname, isDrawer);
  const palette = usePalette();
  useShellKeys(drawer.drawerOpen, drawer.dismissDrawer, palette.openPalette);
  return {
    ...nav,
    ...palette,
    ...drawer,
    pathname,
    isDrawer,
    collapsed: sidebar === "collapsed",
    expand: () => setSidebar("expanded"),
    toggleSidebar,
  };
}

// Dashboard frame: View-as bar, floating sidebar (a drawer under 1024px), topbar, the page,
// the theme settings tab and the "Jump to" palette.
export default function AppShell({ children }) {
  const s = useShellState();
  return (
    <div className="wk-app wk-shell">
      <ViewAsBanner />
      <div className="wk-shell-body">
        <Sidebar
          user={s.user}
          entries={s.entries}
          showSettings={s.showSettings}
          pathname={s.pathname}
          mini={s.collapsed && !s.isDrawer}
          open={s.drawerOpen}
          hidden={s.isDrawer && !s.drawerOpen}
          onExpand={s.expand}
          onNavigate={s.closeDrawer}
        />
        {s.drawerOpen && (
          // A pointer convenience only: Escape and the menu button close it from the keyboard.
          <div className="wk-side-scrim" aria-hidden="true" onClick={s.dismissDrawer} />
        )}
        <div className="wk-shell-main">
          <Topbar
            user={s.user}
            t={s.t}
            menuRef={s.menuRef}
            mobileOpen={s.drawerOpen}
            onToggleMobile={s.toggleDrawer}
            collapsed={s.collapsed}
            onToggleCollapse={s.toggleSidebar}
            onSearch={s.openPalette}
          />
          {/* The page behind the open drawer is inert: Tab goes menu -> topbar, not the page. */}
          <main className="wk-shell-content" inert={s.drawerOpen || undefined}>
            <AnnouncementBanner />
            {children}
          </main>
        </div>
      </div>
      <ThemeSettings />
      {s.paletteOpen && (
        <CommandPalette links={flattenLinks(s.entries, s.showSettings)} onClose={s.closePalette} />
      )}
    </div>
  );
}
