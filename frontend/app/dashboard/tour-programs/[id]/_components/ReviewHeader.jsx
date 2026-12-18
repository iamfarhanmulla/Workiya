"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import { personTone } from "@/components/PersonCell";
import { initials } from "@/lib/format";
import { personSub, sentLabel } from "@/components/days/dayFormat";
import { monthLabel, TOUR_STATUS } from "@/lib/tourPrograms";
import { reviewHref } from "./useTourReview";

function Crumbs({ program, plural }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="wk-crumbs">
        <li className="wk-crumbs-item">
          <Link href="/dashboard/tour-programs">{plural}</Link>
        </li>
        <li className="wk-crumbs-item" aria-current="page">
          <Icon name="chevron_right" size={14} />
          {`${program.user.name} · ${monthLabel(program.month)}`}
        </li>
      </ol>
    </nav>
  );
}

function Step({
  id, label, icon, after,
}) {
  const body = (
    <>
      {!after && <Icon name={icon} />}
      {label}
      {after && <Icon name={icon} />}
    </>
  );
  if (!id) {
    return <span className="wk-btn wk-btn--secondary wk-btn--sm" aria-disabled="true">{body}</span>;
  }
  return <Link href={reviewHref(id)} className="wk-btn wk-btn--secondary wk-btn--sm">{body}</Link>;
}

// "Previous · 2 of 4 to review · Next" among the plans waiting in my scope.
function PrevNext({ nav }) {
  if (!nav || !nav.total) return null;
  const at = typeof nav.index === "number" && nav.index >= 0 ? `${nav.index + 1} of ` : "";
  return (
    <div className="wk-dr-steps" role="group" aria-label="Other plans to review">
      <Step id={nav.prevId} label="Previous" icon="chevron_left" />
      <span className="wk-muted">{`${at}${nav.total} to review`}</span>
      <Step id={nav.nextId} label="Next" icon="chevron_right" after />
    </div>
  );
}

function lastMonthText(last) {
  if (!last) return null;
  const planned = last.planned ?? last.visits;
  const bits = [];
  if (planned !== null && planned !== undefined) bits.push(`${planned} visits planned`);
  if (last.donePct !== null && last.donePct !== undefined) bits.push(`${last.donePct}% done`);
  return bits.length ? `last month: ${bits.join(", ")}` : null;
}

function subText(p) {
  const sent = p.submittedAt ? `sent ${sentLabel(p.submittedAt).toLowerCase()}` : "not sent";
  return [personSub(p.user), monthLabel(p.month), sent, lastMonthText(p.lastMonth)]
    .filter(Boolean).join(" · ");
}

function statusLabel(p) {
  if (p.status === "SUBMITTED" && p.canReview) return "Waiting for your review";
  return TOUR_STATUS[p.status]?.label || p.status;
}

// Breadcrumb, the person with the plan's status, the sent line and previous / next.
export default function ReviewHeader({ program, plural }) {
  const tone = personTone(program.user.name);
  const avatarCls = `wk-avatar wk-avatar--lg${tone ? ` wk-avatar--${tone}` : ""}`;
  const pill = TOUR_STATUS[program.status]?.pill || "wk-pill";
  return (
    <div className="wk-page-hd wk-dr-head">
      <div>
        <Crumbs program={program} plural={plural} />
        <div className="wk-dr-title">
          <span className={avatarCls} aria-hidden="true">
            {initials(program.user.name)}
          </span>
          <h1 className="wk-page-title">{program.user.name}</h1>
          <span className={pill}>{statusLabel(program)}</span>
          {program.sentLate && <span className="wk-pill wk-pill--bad">Sent late</span>}
        </div>
        <p className="wk-page-sub">{subText(program)}</p>
      </div>
      <div className="wk-actions">
        <PrevNext nav={program.nav} />
      </div>
    </div>
  );
}
