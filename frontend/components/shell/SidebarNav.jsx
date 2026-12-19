"use client";

import { useId, useState } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
import { isActive, isGroupActive } from "@/components/navConfig";
import { metaFor } from "@/components/shell/navMeta";

const current = (pathname, href) => (isActive(pathname, href) ? "page" : undefined);
const sectionKey = (s) => `${s.key}-${s.entries[0].href || s.entries[0].label}`;

function NavLink({
  entry, pathname, mini, onNavigate,
}) {
  return (
    <li>
      <Link
        href={entry.href}
        className="wk-side-it"
        aria-current={current(pathname, entry.href)}
        title={mini ? entry.label : undefined}
        onClick={onNavigate}
      >
        <Icon name={metaFor(entry).icon} size={20} />
        <span className="wk-side-label">{entry.label}</span>
        {entry.badge > 0 && (
          <span className="wk-side-badge">
            {entry.badge}
            <span className="wk-sr"> waiting</span>
          </span>
        )}
      </Link>
    </li>
  );
}

// A group is an inline disclosure: the button shows or hides its links. The group that
// holds the current page starts open and is marked is-active.
function NavGroup({
  group, pathname, open, mini, onToggle, onNavigate,
}) {
  const subId = useId();
  const active = isGroupActive(pathname, group);
  const expanded = open && !mini;
  return (
    <li>
      <button
        type="button"
        className={`wk-side-it${active ? " is-active" : ""}`}
        aria-expanded={expanded}
        aria-controls={expanded ? subId : undefined}
        title={mini ? group.label : undefined}
        onClick={onToggle}
      >
        <Icon name={metaFor(group).icon} size={20} />
        <span className="wk-side-label">{group.label}</span>
        <Icon name="chevron_right" size={16} className="wk-side-chev" />
      </button>
      {expanded && (
        <ul id={subId} className="wk-side-sub">
          {group.items.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={current(pathname, item.href)}
                onClick={onNavigate}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Section({ section, children }) {
  const headingId = useId();
  return (
    <div role="group" aria-labelledby={headingId}>
      <div id={headingId} className="wk-side-sec">{section.title}</div>
      <ul className="wk-side-list">{children}</ul>
    </div>
  );
}

// Groups the person opened or closed by hand; reset on every page change so the group
// that holds the new page opens by itself.
function useOpenGroups(pathname) {
  const [state, setState] = useState({ path: pathname, open: {} });
  if (state.path !== pathname) setState({ path: pathname, open: {} });
  const open = state.path === pathname ? state.open : {};
  const isOpen = (group) => open[group.label] ?? isGroupActive(pathname, group);
  const setOpen = (group, value) => setState((s) => ({
    ...s, open: { ...s.open, [group.label]: value },
  }));
  return { isOpen, setOpen };
}

// sections: from navMeta.sectionize. mini: the collapsed, icons-only sidebar, where opening
// a group first expands the sidebar (onExpand).
export default function SidebarNav({
  sections, pathname, mini, onExpand, onNavigate,
}) {
  const { isOpen, setOpen } = useOpenGroups(pathname);
  const toggle = (group) => {
    if (mini) {
      onExpand();
      setOpen(group, true);
      return;
    }
    setOpen(group, !isOpen(group));
  };
  return (
    <nav className="wk-side-nav" aria-label="Main">
      {sections.map((section) => (
        <Section key={sectionKey(section)} section={section}>
          {section.entries.map((entry) => (entry.items ? (
            <NavGroup
              key={entry.label}
              group={entry}
              pathname={pathname}
              open={isOpen(entry)}
              mini={mini}
              onToggle={() => toggle(entry)}
              onNavigate={onNavigate}
            />
          ) : (
            <NavLink
              key={entry.href}
              entry={entry}
              pathname={pathname}
              mini={mini}
              onNavigate={onNavigate}
            />
          )))}
        </Section>
      ))}
    </nav>
  );
}
