import StatTile from "@/components/StatTile";
import {
  allWarnings, emptyDaysNote, otherTypesNote, visitsNote,
} from "./tourModel";

const pctOf = (part, whole) => (whole ? Math.min(100, Math.round((100 * part) / whole)) : 0);

function Meter({ pct, warn }) {
  return (
    <div className={`wk-meter${warn ? " wk-meter--orange" : ""}`} aria-hidden="true">
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

function coverageNote(coverage, reviewer) {
  if (reviewer) return `${coverage.counted} of ${coverage.needed} needed visits`;
  const missing = coverage.needed - coverage.counted;
  return missing > 0 ? `${missing} needed visits not planned` : "every needed visit is planned";
}

// The four tiles: days planned, field days, planned visits, coverage. reviewer: the review
// page's wording (with icons). Coverage is left out when no client has a visit target.
export default function TourKpis({ program, reviewer = false }) {
  const { totals, coverage } = program;
  const hasCoverage = coverage && coverage.pct !== null && coverage.pct !== undefined;
  const daysPct = pctOf(totals.plannedDays, totals.workingDays);
  const lowCoverage = allWarnings(program).some((w) => w.code === "LOW_COVERAGE");
  return (
    <div className="wk-tp-kpis">
      <StatTile
        label="Days planned"
        icon={reviewer ? "event_available" : undefined}
        value={totals.plannedDays}
        total={totals.workingDays}
        note={emptyDaysNote(program)}
      >
        {!reviewer && <Meter pct={daysPct} />}
      </StatTile>
      <StatTile
        label="Field days"
        icon={reviewer ? "location_on" : undefined}
        value={totals.fieldDays}
        note={otherTypesNote(program.days)}
      />
      <StatTile
        label="Planned visits"
        icon={reviewer ? "how_to_reg" : undefined}
        value={totals.plannedVisits}
        note={visitsNote(totals, program.month)}
      />
      {hasCoverage && (
        <StatTile
          label="Coverage"
          icon={reviewer ? "donut_large" : undefined}
          iconTone={coverage.pct < 100 ? "or" : "acc"}
          value={`${coverage.pct}%`}
          note={coverageNote(coverage, reviewer)}
        >
          {!reviewer && <Meter pct={Math.min(100, coverage.pct)} warn={lowCoverage} />}
        </StatTile>
      )}
    </div>
  );
}
