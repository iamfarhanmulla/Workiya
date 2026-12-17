"use client";

import Link from "next/link";
import { MARK_META, fmtDay } from "@/lib/workDays";
import { reportHref } from "@/components/days/reportNav";
import { cellTitle, markLabel } from "./attendanceModel";

function Badge({ mark }) {
  const meta = MARK_META[mark.mark];
  return (
    <span className={`wk-att-mark wk-att-mark--${meta.tone}`} aria-hidden="true">
      {meta.short}
      {mark.late && <span className="wk-att-late" />}
    </span>
  );
}

// One person-day: the mark badge with a late dot; opens the report when there is one.
export default function MarkCell({ mark, person, today }) {
  const cls = `wk-att-cell${today ? " is-today" : ""}`;
  if (!mark || !MARK_META[mark.mark]) {
    return <td className={cls}><span className="wk-sr">No mark</span></td>;
  }
  const spoken = `${person}, ${fmtDay(mark.date, true)}: ${markLabel(mark)}`;
  const title = cellTitle(mark);
  if (mark.dayId) {
    return (
      <td className={cls}>
        <Link
          href={reportHref(mark.dayId)}
          className="wk-att-link"
          title={title}
          aria-label={spoken}
        >
          <Badge mark={mark} />
        </Link>
      </td>
    );
  }
  return (
    <td className={cls} title={title}>
      <Badge mark={mark} />
      <span className="wk-sr">{spoken}</span>
    </td>
  );
}
