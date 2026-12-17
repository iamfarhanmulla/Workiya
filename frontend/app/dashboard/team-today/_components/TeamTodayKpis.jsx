import StatTile from "@/components/StatTile";
import { kpiTiles } from "./teamTodayModel";

// The five KPI tiles above the list. plural: the company's word for daily reports.
export default function TeamTodayKpis({ kpis, plural }) {
  return (
    <div className="wk-kpis wk-day-kpis wk-day-kpis--5">
      {kpiTiles(kpis, plural).map(({ key, ...tile }) => <StatTile key={key} {...tile} />)}
    </div>
  );
}
