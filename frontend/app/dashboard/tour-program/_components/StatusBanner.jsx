import Icon from "@/components/Icon";
import { sentLabel } from "@/components/days/dayFormat";
import {
  firstName, fmtShortDate, monthLabel,
} from "@/lib/tourPrograms";
import { commentCount } from "@/components/tour/tourModel";

function DaysMeter({ totals }) {
  const pct = totals.workingDays
    ? Math.min(100, Math.round((100 * totals.plannedDays) / totals.workingDays)) : 0;
  return (
    <div className="wk-tp-status-meter">
      <div>
        <span>Days planned</span>
        <b>{`${totals.plannedDays} of ${totals.workingDays}`}</b>
      </div>
      <div className="wk-meter" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

function deadlineText(p) {
  if (p.daysLeft > 1) return `${p.daysLeft} days left.`;
  if (p.daysLeft === 1) return "1 day left.";
  if (p.daysLeft === 0) return "Due today.";
  return "The send-by date has passed; it will be marked late.";
}

function draftBanner(p, rules, who) {
  const month = monthLabel(p.month, true);
  const empty = p.totals.workingDays - p.totals.plannedDays;
  const todo = empty > 0 ? `Plan the ${empty} empty day${empty === 1 ? "" : "s"}, look` : "Look";
  const after = rules?.approvalRequired === false
    ? `Sending makes it your plan for ${month} straight away.`
    : `Until it is approved, ${month} stays a draft and nothing shows in Today's plan.`;
  const start = p.status === "NOT_STARTED"
    ? "Start from Copy last month or Auto-fill month, or plan day by day. " : "";
  return {
    tone: "warning",
    icon: "edit_document",
    title: `${p.status === "NOT_STARTED" ? "Not started" : "Draft"}`
      + ` · send by ${fmtShortDate(p.deadline)}`,
    text: `${deadlineText(p)} ${start}${todo} at the warnings, then send it to ${who}. ${after}`,
    meter: true,
  };
}

function waitingBanner(p) {
  const first = p.reviewer ? firstName(p.reviewer.name) : "they";
  const back = p.reviewOpenedAt
    ? `${p.reviewer ? first : "Your reviewer"} has opened it, so it can no longer be taken back.`
    : `You can take it back to make changes until ${first} opens it.`;
  return {
    tone: "info",
    icon: "hourglass_top",
    title: p.reviewer ? `Waiting for ${p.reviewer.name}'s review` : "Waiting for review",
    text: `Sent ${sentLabel(p.submittedAt)}. ${back}`,
    meter: true,
  };
}

function approvedText(p, rules, who) {
  const month = monthLabel(p.month, true);
  const base = rules?.createPlannedVisits === false
    ? `This is your approved plan for ${month}.`
    : `These days are now your planned visits for ${month}.`
      + " Each morning they show as Today's plan.";
  if (p.canEditApprovedFreely) return `${base} You can still change future days.`;
  if (p.canRequestChange) return `${base} To change a day, ask ${who} with a reason.`;
  return base;
}

// The banner text for each status: { tone, icon, title, text, quote?, meter }.
export function bannerFor(program, rules) {
  const p = program;
  const who = p.reviewer?.name || "a company admin";
  const by = p.reviewedBy?.name ? ` by ${p.reviewedBy.name}` : "";
  if (p.status === "SUBMITTED") return waitingBanner(p);
  if (p.status === "SENT_BACK") {
    const comments = commentCount(p) ? " Comments are on the days too." : "";
    return {
      tone: "danger",
      icon: "undo",
      title: `Sent back${by} · ${sentLabel(p.reviewedAt)}`,
      quote: p.reviewNote,
      text: `Fix it and send again by ${fmtShortDate(p.deadline)}.${comments}`,
    };
  }
  if (p.status === "APPROVED") {
    return {
      tone: "success",
      icon: "check_circle",
      title: `Approved${by}${p.reviewedAt ? ` · ${sentLabel(p.reviewedAt)}` : ""}`,
      text: approvedText(p, rules, p.reviewer ? firstName(p.reviewer.name) : who),
    };
  }
  return draftBanner(p, rules, who);
}

const TILE = {
  warning: "or", info: "bl", danger: "rd", success: "ok",
};

// The status banner above the KPIs: what state the plan is in and what to do next.
export default function StatusBanner({ program, rules }) {
  const b = bannerFor(program, rules);
  return (
    <div className={`wk-banner wk-banner--${b.tone} wk-tp-status`} role="status">
      <span className={`wk-tile wk-tile--${TILE[b.tone]}`} aria-hidden="true">
        <Icon name={b.icon} />
      </span>
      <div className="wk-tp-status-main">
        <strong>{b.title}</strong>
        {b.quote && <div className="wk-tp-quote">{`"${b.quote}"`}</div>}
        <p>{b.text}</p>
      </div>
      {b.meter && <DaysMeter totals={program.totals} />}
    </div>
  );
}
