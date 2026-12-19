"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";

// How far below the top of the screen a section's heading counts as "being read".
const READ_LINE = 140;

// The section being read: the last one whose top has scrolled above the read line. Listens
// to scrolling anywhere on the page (the shell may scroll an inner box, not the window).
function useActiveSection(ids) {
  const [active, setActive] = useState(ids[0]);
  const key = ids.join(" ");
  useEffect(() => {
    const onScroll = () => {
      const passed = key.split(" ").filter((id) => {
        const el = document.getElementById(id);
        return el && el.getBoundingClientRect().top <= READ_LINE;
      });
      if (passed.length > 0) setActive(passed[passed.length - 1]);
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, [key]);
  return [active, setActive];
}

// The settings sections, in page order: { id, label, icon }. activity: t("activity.singular").
// isSuper: the company picker comes first; hasCode: a company admin sees their sign-in code;
// dayRules: the company uses daily reports, so their rules section follows; tourRules: the
// company uses monthly plans (tourLabel: their name, e.g. "Tour programs"), so theirs follows.
// Client changes (changesLabel) and Client locations (locationsLabel) always come last.
export function settingsSections(activity, {
  isSuper = false, hasCode = false, dayRules = false, tourRules = false,
  tourLabel = "Monthly plans", changesLabel = "Client changes",
  locationsLabel = "Client locations",
} = {}) {
  const links = [
    ...(isSuper ? [["#company", "Company", "domain"]] : []),
    ...(!isSuper && hasCode ? [["#company-code", "Company code", "key"]] : []),
    ["#industry", "Industry & features", "factory"],
    ["#designations", "Designations", "badge"],
    ["#client-types", "Client types", "category"],
    ["#labels", "Labels", "translate"],
    ["#custom-fields", "Custom fields", "dynamic_form"],
    ["#visit-types", `${activity} types`, "fact_check"],
    ...(dayRules ? [["#day-rules", "Daily reports & attendance", "event_note"]] : []),
    ...(tourRules ? [["#tour-rules", tourLabel, "edit_calendar"]] : []),
    ["#client-changes", changesLabel, "git-pull-request"],
    ["#client-locations", locationsLabel, "location_on"],
  ];
  return links.map(([href, label, icon]) => ({ id: href.slice(1), label, icon }));
}

// The left menu (prototype #ca-settings): one link per section card; the one being read is
// the dark (ink) item. Billing has its own page, so it is a plain link at the end.
export default function SettingsNav({ sections }) {
  const [active, setActive] = useActiveSection(sections.map((s) => s.id));
  return (
    <nav className="wk-card wk-snav" aria-label="Settings sections">
      {sections.map(({ id, label, icon }) => (
        <a
          key={id}
          href={`#${id}`}
          className={`wk-snav-item${active === id ? " is-active" : ""}`}
          aria-current={active === id ? "true" : undefined}
          onClick={() => setActive(id)}
        >
          <Icon name={icon} />
          {label}
        </a>
      ))}
      <hr className="wk-snav-sep" />
      <Link href="/dashboard/billing" className="wk-snav-item">
        <Icon name="credit_card" />
        Billing &amp; plan
      </Link>
    </nav>
  );
}
