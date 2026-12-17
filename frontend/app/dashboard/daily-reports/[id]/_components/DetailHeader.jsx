"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import { personTone } from "@/components/PersonCell";
import { initials } from "@/lib/format";
import { DayStatusPill } from "@/components/days/DayBits";
import { personSub, sentLabel } from "@/components/days/dayFormat";
import { reportHref } from "@/components/days/reportNav";
import { fmtDay } from "@/lib/workDays";

function Crumbs({ day, plural }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="wk-crumbs">
        <li className="wk-crumbs-item">
          <Link href="/dashboard/daily-reports">{plural}</Link>
        </li>
        <li className="wk-crumbs-item" aria-current="page">
          <Icon name="chevron_right" size={14} />
          {`${day.user.name} · ${fmtDay(day.date)}`}
        </li>
      </ol>
    </nav>
  );
}

function StepLink({ id, label, icon }) {
  if (!id) {
    return (
      <span className="wk-btn wk-btn--secondary wk-btn--icon" aria-disabled="true" title={label}>
        <Icon name={icon} label={label} />
      </span>
    );
  }
  return (
    <Link href={reportHref(id)} className="wk-btn wk-btn--secondary wk-btn--icon" title={label}>
      <Icon name={icon} label={label} />
    </Link>
  );
}

// "2 of 9" with previous / next, only when the list the manager came from is known.
function PrevNext({ nav }) {
  if (!nav) return null;
  return (
    <div className="wk-dr-steps" role="group" aria-label="Other reports">
      <span className="wk-muted">{`${nav.index + 1} of ${nav.total}`}</span>
      <StepLink id={nav.prev} label="Previous report" icon="chevron_left" />
      <StepLink id={nav.next} label="Next report" icon="chevron_right" />
    </div>
  );
}

const toneClass = (name) => (personTone(name) ? `wk-avatar--${personTone(name)}` : "");

function subText(day) {
  const sent = day.submittedAt ? `sent ${sentLabel(day.submittedAt).toLowerCase()}` : "not sent";
  return [personSub(day.user), fmtDay(day.date, true), sent].filter(Boolean).join(" · ");
}

// Breadcrumb, person with status, the date and sent time, previous / next and Unlock.
export default function DetailHeader({
  day, plural, nav, onUnlock, busy,
}) {
  return (
    <div className="wk-page-hd wk-dr-head">
      <div>
        <Crumbs day={day} plural={plural} />
        <div className="wk-dr-title">
          <span
            className={`wk-avatar wk-avatar--lg ${toneClass(day.user.name)}`}
            aria-hidden="true"
          >
            {initials(day.user.name)}
          </span>
          <h1 className="wk-page-title">{day.user.name}</h1>
          <DayStatusPill status={day.status} />
          {day.locked && <span className="wk-pill wk-pill--neutral">Locked</span>}
        </div>
        <p className="wk-page-sub">{subText(day)}</p>
      </div>
      <div className="wk-actions">
        {onUnlock && (
          <button
            type="button"
            className="wk-btn wk-btn--secondary"
            disabled={busy}
            onClick={onUnlock}
          >
            <Icon name="lock_open" />
            Unlock
          </button>
        )}
        <PrevNext nav={nav} />
      </div>
    </div>
  );
}
