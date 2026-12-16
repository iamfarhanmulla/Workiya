"use client";

import Link from "next/link";
import StatTile from "@/components/StatTile";
import { Meter } from "@/components/DataStates";
import { completionTone } from "../dashboardStats";

// Icon tile tints (StatTile iconTone).
const TILE = Object.freeze({ done: "ok", review: "or", missed: "rd" });

// The four KPI cards every Admin and Manager sees: today's plan, done, waiting and missed.
export default function StaffKpis({
  stats, people, reviewsTotal,
}) {
  const { byStatus, planned, completion } = stats;
  return (
    <>
      <StatTile
        icon="event_note"
        label="Planned today"
        value={planned}
        delta={{ value: `${people} ${people === 1 ? "person" : "people"}`, dir: "flat" }}
        note={`${byStatus.Pending} pending · ${byStatus.InProgress} in progress`}
      />
      <StatTile
        icon="task_alt"
        iconTone={TILE.done}
        label="Completed"
        value={byStatus.Completed}
        total={planned}
      >
        <Meter
          pct={completion}
          tone={completionTone(completion)}
          label={`${completion}% complete`}
        />
      </StatTile>
      <StatTile
        icon="rate_review"
        iconTone={TILE.review}
        label="Waiting for review"
        value={reviewsTotal}
        note={<Link className="wk-lnk" href="/dashboard/activities">Review now</Link>}
      />
      <StatTile
        icon="location_off"
        iconTone={TILE.missed}
        label="Missed today"
        value={byStatus.Missed}
        tone={byStatus.Missed ? "danger" : undefined}
        note="Due today and not done"
      />
    </>
  );
}
