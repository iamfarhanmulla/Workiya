"use client";

import Icon from "@/components/Icon";
import CompanyChooser from "@/components/CompanyChooser";
import { EmptyState } from "@/components/DataStates";
import { DAY_STATUS, FLAG_META, flagLabel } from "@/lib/workDays";

// Small pieces shared by the manager's daily report, team today and attendance pages.

const TONE_PILL = {
  info: "wk-pill--info",
  warning: "wk-pill--warn",
  success: "wk-pill--ok",
  danger: "wk-pill--bad",
  neutral: "wk-pill--neutral",
  accent: "wk-pill--accent",
};

export const pillClass = (tone) => `wk-pill ${TONE_PILL[tone] || "wk-pill--neutral"}`;

// A work day's status as a pill (text, never colour alone).
export function DayStatusPill({ status }) {
  const meta = DAY_STATUS[status] || { label: status, tone: "neutral" };
  return <span className={pillClass(meta.tone)}>{meta.label}</span>;
}

// The flags of a day as small icons, each with its meaning as the accessible name and the
// server's text as a hover title. No flags reads "None". t: the company's words (optional).
export function FlagIcons({ flags = [], t }) {
  if (flags.length === 0) {
    return (
      <span className="wk-day-noflag">
        <Icon name="check_circle" size={15} />
        None
      </span>
    );
  }
  return (
    <span className="wk-day-flags">
      {flags.map((f) => {
        const meta = FLAG_META[f.code] || { icon: "flag", label: f.code };
        return (
          <span key={f.code} className={`wk-day-flag wk-day-flag--${f.code}`} title={f.text}>
            <Icon name={meta.icon} size={15} label={flagLabel(f.code, t)} />
          </span>
        );
      })}
    </span>
  );
}

// What each flag icon means. t: the company's words; offPlan: false leaves out "Not in the
// plan" (the company has no monthly plans).
export function FlagsLegend({ t, offPlan = true }) {
  const shown = Object.entries(FLAG_META).filter(([code]) => offPlan || code !== "OFF_PLAN");
  return (
    <section className="wk-card wk-day-legend" aria-label="Flags">
      <strong>Flags</strong>
      {shown.map(([code, meta]) => (
        <span key={code} className="wk-day-legend-item">
          <span className={`wk-day-flag wk-day-flag--${code}`} aria-hidden="true">
            <Icon name={meta.icon} size={15} />
          </span>
          {flagLabel(code, t)}
        </span>
      ))}
    </section>
  );
}

// HQ / branch filter, shown only when the company has branches.
export function BranchSelect({
  branches, value, onChange, t, id,
}) {
  if (!branches.length) return null;
  const one = t?.("branch.singular") || "HQ";
  const many = t?.("branch.plural") || "HQs";
  return (
    <select
      id={id}
      className="wk-select wk-toolbar-select"
      aria-label={one}
      value={value || ""}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : "")}
    >
      <option value="">{`All ${many}`}</option>
      {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
    </select>
  );
}

// A Super Admin first picks the company; the page body shows once one is chosen.
// scope: useDayCompany(); what: e.g. "team today".
export function CompanyGate({ scope, what, children }) {
  return (
    <>
      {scope.isSuper && (
        <CompanyChooser value={scope.companyId} onChange={scope.setCompanyId} />
      )}
      {scope.ready ? children : (
        <section className="wk-card">
          <EmptyState icon="domain" title={`Choose a company to see its ${what}`} />
        </section>
      )}
    </>
  );
}

// Shown instead of a page the person's company or role cannot use.
export function NotAvailable({ title, text, icon = "lock" }) {
  return (
    <section className="wk-card">
      <EmptyState icon={icon} title={title} text={text} />
    </section>
  );
}
