"use client";

import { useState } from "react";
import { getInitials } from "@/hooks/useCurrentUser";

function initialsOf(name) {
  const [first = "", last = ""] = name.split(" ");
  return getInitials({ firstName: first, lastName: last });
}

function metaOf(person, t) {
  const parts = [person.branchName];
  if (person.roleCode === "ADMIN") parts.push("Company admin");
  if (person.areaCount) parts.push(`${person.areaCount} ${t("area.plural").toLowerCase()}`);
  if (person.clientCount) parts.push(`${person.clientCount.toLocaleString("en-IN")} clients`);
  return parts.filter(Boolean).join(" · ");
}

function Node({
  person, shown, open, toggle, t,
}) {
  const kids = person.children.filter((c) => shown.has(c.id));
  const isOpen = open[person.id] !== false;
  const title = person.designationName || (person.roleCode === "ADMIN" ? "Admin" : null);
  const tone = person.roleCode === "EMPLOYEE" ? " wk-desig--employee" : "";
  return (
    <li>
      <div className={`wk-node${person.isActive ? "" : " is-inactive"}`}>
        <button
          type="button"
          className="wk-node-toggle"
          aria-label={isOpen ? `Hide ${person.name}'s team` : `Show ${person.name}'s team`}
          aria-expanded={isOpen}
          disabled={kids.length === 0}
          onClick={() => toggle(person.id)}
        >
          {kids.length > 0 && (
            <span className="material-symbols-outlined" aria-hidden="true">
              {isOpen ? "expand_more" : "chevron_right"}
            </span>
          )}
        </button>
        <span className="wk-avatar" aria-hidden="true">{initialsOf(person.name)}</span>
        <div className="wk-node-main">
          <div className="wk-node-name">{person.name}</div>
          <div className="wk-node-meta">{metaOf(person, t)}</div>
        </div>
        {title && (
          <span className={`wk-desig${tone}`}>
            {title}
          </span>
        )}
        <span className="wk-node-count">{person.below ? `${person.below} below` : ""}</span>
      </div>
      {isOpen && kids.length > 0 && (
        <ul>
          {kids.map((child) => (
            <Node key={child.id} person={child} shown={shown} open={open} toggle={toggle} t={t} />
          ))}
        </ul>
      )}
    </li>
  );
}

// The team tree. roots: buildTree(); shown: the ids to show (filters keep their managers).
// Everything starts open; remount it (a new key) to open everything again.
export default function TeamTree({ roots, shown, t }) {
  const [open, setOpen] = useState({});
  const toggle = (id) => setOpen((o) => ({ ...o, [id]: o[id] === false }));
  return (
    <ul className="wk-tree" aria-label="Team structure">
      {roots.filter((r) => shown.has(r.id)).map((root) => (
        <Node key={root.id} person={root} shown={shown} open={open} toggle={toggle} t={t} />
      ))}
    </ul>
  );
}
