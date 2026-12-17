import StatTile from "@/components/StatTile";
import { kpiValues, visitsNote, whoWasMet } from "./detailModel";

const withUnit = (value, unit) => (
  <>
    {value}
    {unit && <small>{unit}</small>}
  </>
);

// Worked, visits, who was met (by client type) and travel.
export default function DetailKpis({ day }) {
  const k = kpiValues(day);
  const met = whoWasMet(day.visits?.byType);
  return (
    <div className="wk-kpis wk-day-kpis">
      <StatTile icon="timer" label="Worked" value={k.worked} note={k.span} />
      <StatTile
        icon="how_to_reg"
        label="Visits"
        value={day.visits?.done ?? 0}
        note={visitsNote(day.visits)}
      />
      <StatTile
        icon="groups"
        label="Who was met"
        value={withUnit(met.value, met.unit)}
        note={met.note}
      />
      <StatTile
        icon="route"
        label="Travel"
        value={day.km == null ? "—" : withUnit(Number(day.km).toFixed(1), "km")}
        note={k.travelNote}
      />
    </div>
  );
}
