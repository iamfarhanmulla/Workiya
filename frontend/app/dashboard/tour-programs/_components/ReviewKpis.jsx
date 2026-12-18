import StatTile from "@/components/StatTile";
import { kpiTiles } from "./reviewModel";

// Sent for approval, approved, sent back and not sent yet, from the API's numbers.
export default function ReviewKpis({ kpis, daysLeft }) {
  return (
    <div className="wk-kpis wk-day-kpis wk-tpr-kpis">
      {kpiTiles(kpis, daysLeft).map(({ key, ...tile }) => <StatTile key={key} {...tile} />)}
    </div>
  );
}
