"use client";

import { useRef } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
import UserMenu from "@/components/UserMenu";
import { useTheme } from "@/components/ThemeProvider";
import { ACTIVITY_CREATORS } from "@/components/navConfig";
import { SIDEBAR_ID } from "@/components/shell/Sidebar";

function ThemeButton() {
  const { theme, toggle } = useTheme();
  const ref = useRef(null);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      ref={ref}
      type="button"
      className="wk-sq"
      onClick={() => toggle(ref.current)}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
    >
      <Icon name={theme === "dark" ? "light_mode" : "dark_mode"} />
    </button>
  );
}

function CreateLink({ label }) {
  return (
    <Link
      href="/dashboard/activities"
      className="wk-btn wk-btn--primary wk-top-create"
      aria-label={label}
    >
      <Icon name="add" />
      <span className="wk-top-create-label" aria-hidden="true">{label}</span>
    </Link>
  );
}

function MenuButtons({
  menuRef, mobileOpen, onToggleMobile, collapsed, onToggleCollapse,
}) {
  return (
    <>
      <button
        ref={menuRef}
        type="button"
        className="wk-sq wk-top-menu"
        aria-label={mobileOpen ? "Close menu" : "Open menu"}
        aria-expanded={mobileOpen}
        aria-controls={SIDEBAR_ID}
        onClick={onToggleMobile}
      >
        <Icon name={mobileOpen ? "close" : "menu"} />
      </button>
      <button
        type="button"
        className="wk-sq wk-top-collapse"
        aria-label={collapsed ? "Expand menu" : "Collapse menu"}
        title={collapsed ? "Expand menu" : "Collapse menu"}
        onClick={onToggleCollapse}
      >
        <Icon name={collapsed ? "sidebar-expand" : "sidebar-collapse"} />
      </button>
    </>
  );
}

// The bar above every dashboard page: menu buttons, the "Jump to" search, the create
// shortcut (not while viewing as an admin, which is read-only), theme and account.
export default function Topbar({
  user, t, menuRef, mobileOpen, onToggleMobile, collapsed, onToggleCollapse, onSearch,
}) {
  const canCreate = ACTIVITY_CREATORS.includes(user?.roleCode) && !user?.viewAs;
  return (
    <header className="wk-top">
      <MenuButtons
        menuRef={menuRef}
        mobileOpen={mobileOpen}
        onToggleMobile={onToggleMobile}
        collapsed={collapsed}
        onToggleCollapse={onToggleCollapse}
      />
      <button
        type="button"
        className="wk-search"
        onClick={onSearch}
        aria-label="Jump to a page"
        aria-keyshortcuts="Control+K Meta+K"
      >
        <Icon name="search" />
        <span className="wk-search-text" aria-hidden="true">Jump to a page…</span>
        <kbd className="wk-kbd" aria-hidden="true">Ctrl K</kbd>
      </button>
      <span className="wk-top-sp" />
      {canCreate && <CreateLink label={`New ${t("activity.singular")}`} />}
      <ThemeButton />
      <UserMenu />
    </header>
  );
}
