"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import SidebarNav from "@/components/shell/SidebarNav";
import { roleTag, sectionize } from "@/components/shell/navMeta";
import { initials } from "@/lib/format";

export const SIDEBAR_ID = "wk-sidebar";

function Brand({ roleCode }) {
  const tag = roleTag(roleCode);
  return (
    <div className="wk-brand-row">
      <Link href="/dashboard" className="wk-brand">
        <span className="wk-logo" aria-hidden="true">W</span>
        <span className="wk-brand-name">WorKiya</span>
      </Link>
      {tag && <span className="wk-brand-tag">{tag}</span>}
    </div>
  );
}

// Whose data this is: every company for WorKiya's own admin, otherwise the person's company
// (the auth user carries its name only while viewing as an admin; see the report notes).
function OrgBox({ user }) {
  if (user?.roleCode === "SUPER_ADMIN") {
    return (
      <div className="wk-org">
        <span className="wk-org-icon wk-org-icon--platform" aria-hidden="true">
          <Icon name="public" size={17} />
        </span>
        <div className="wk-org-text"><b>All companies</b><small>WorKiya platform</small></div>
      </div>
    );
  }
  const name = user?.viewAs?.companyName || user?.companyName || "Your company";
  return (
    <div className="wk-org">
      <span className="wk-org-icon" aria-hidden="true">{initials(name)}</span>
      <div className="wk-org-text"><b>{name}</b><small>{user?.roleName || ""}</small></div>
    </div>
  );
}

const SIDE_BOX = {
  SUPER_ADMIN: {
    title: "System health",
    text: "Nightly jobs, emails and sign-in security.",
    href: "/dashboard/system",
    action: "Open System",
    icon: "heart-rate",
  },
  ADMIN: {
    title: "Billing & plan",
    text: "Your plan, seats and modules.",
    href: "/dashboard/billing",
    action: "View plan",
    icon: "arrow-up-right",
  },
};

function SideBox({ roleCode, onNavigate }) {
  const box = SIDE_BOX[roleCode];
  if (!box) return null;
  return (
    <div className="wk-sbox">
      <b>{box.title}</b>
      <p>{box.text}</p>
      <Link href={box.href} className="wk-btn wk-btn--sm wk-sbox-btn" onClick={onNavigate}>
        {box.action}
        <Icon name={box.icon} size={16} />
      </Link>
    </div>
  );
}

// The floating dark sidebar. On small screens it is an off-canvas drawer (open), hidden
// from keyboard and screen readers while closed (hidden = inert).
export default function Sidebar({
  user, entries, showSettings, pathname, mini, open, hidden, onExpand, onNavigate,
}) {
  const sections = sectionize(entries, showSettings);
  return (
    <aside
      id={SIDEBAR_ID}
      className={`wk-side${open ? " is-open" : ""}`}
      aria-label="Sidebar"
      inert={hidden || undefined}
    >
      <Brand roleCode={user?.roleCode} />
      <OrgBox user={user} />
      <SidebarNav
        sections={sections}
        pathname={pathname}
        mini={mini}
        onExpand={onExpand}
        onNavigate={onNavigate}
      />
      <SideBox roleCode={user?.roleCode} onNavigate={onNavigate} />
    </aside>
  );
}
