import StatTile from "@/components/StatTile";
import { LoadError } from "@/components/DataStates";
import { changePct, lastMonthName } from "./myDayStats";

const WAIT = <span className="wk-skel wk-myday-skel" />;

function doneDelta(done, donePrev) {
  const pct = changePct(done, donePrev);
  if (pct === null) return null;
  let dir = "flat";
  if (pct > 0) dir = "up";
  if (pct < 0) dir = "down";
  const word = pct < 0 ? "fewer" : "more";
  return {
    value: `${Math.abs(pct)}%`,
    dir,
    label: `${Math.abs(pct)}% ${word} than by this day last month`,
  };
}

function tiles(data, plural) {
  const month = lastMonthName();
  return [
    {
      key: "done",
      icon: "map-pin-check",
      label: "Done this month",
      value: data?.done,
      delta: data ? doneDelta(data.done, data.donePrev) : null,
      note: data ? `vs ${data.donePrev} by this day in ${month}` : null,
    },
    {
      key: "missed",
      icon: "location_off",
      tileTone: "rd",
      label: "Missed this month",
      value: data?.missed,
      tone: data?.missed ? "danger" : undefined,
      note: `${plural} due this month and not done`,
    },
    {
      key: "waiting",
      icon: "hourglass_top",
      tileTone: "or",
      label: "Waiting for review",
      value: data?.waiting,
      note: "Reports your manager has not checked yet",
    },
    {
      key: "sentBack",
      icon: "undo",
      tileTone: "or",
      label: "Sent back",
      value: data?.sentBack,
      tone: data?.sentBack ? "warning" : undefined,
      note: "Reports sent back to fix (all time)",
    },
  ];
}

// Four KPI cards from the person's own month and review totals.
export default function MyDayKpis({ stats, labels }) {
  const plural = labels.activities;
  if (stats.error) {
    return (
      <div className="wk-myday-kpis">
        <div className="wk-myday-span">
          <LoadError what="your numbers" onRetry={stats.reload} />
        </div>
      </div>
    );
  }
  return (
    <div className="wk-myday-kpis" aria-busy={stats.loading || undefined}>
      {tiles(stats.data, plural).map((tile) => (
        <StatTile
          key={tile.key}
          icon={tile.icon}
          iconTone={tile.tileTone}
          label={tile.label}
          value={stats.data ? tile.value : WAIT}
          tone={tile.tone}
          delta={tile.delta}
          note={tile.note}
        />
      ))}
    </div>
  );
}
