"use client";

import Icon from "@/components/Icon";
import PersonCell from "@/components/PersonCell";
import ChartTip, { boxClass, markClass } from "@/components/charts/ChartTip";
import useChartTip from "@/components/charts/useChartTip";
import { ACTIVITY_STATUS } from "@/components/status";
import { avatarTone, hourLabel } from "../dashboardStats";
import {
  blockBox, nowPosition, timelineRows, timelineSpan,
} from "./timeline";

// How many people the card lists; the team table below has everyone.
export const TIMELINE_PEOPLE = 10;

const LEGEND = ["Completed", "InProgress", "Pending", "Missed"];
const timeOf = (date) => date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
// A half-hour block is too narrow for words, so a single one shows its status as an icon.
const STATUS_ICON = Object.freeze({
  Completed: "check", Missed: "close", Pending: "schedule", InProgress: "hourglass_top",
});

export function TimelineLegend() {
  return (
    <ul className="wk-sd-legend" aria-label="Key">
      {LEGEND.map((s) => (
        <li key={s}>
          <i className={`wk-sd-blk--${s.toLowerCase()}`} aria-hidden="true" />
          {ACTIVITY_STATUS[s].label}
        </li>
      ))}
    </ul>
  );
}

// What a block's tooltip says: its time and status, then each name in it.
function blockTip(block, status) {
  const many = block.names.length > 1;
  return {
    title: `${timeOf(block.at)} · ${many ? `${block.names.length} ` : ""}${status.toLowerCase()}`,
    rows: [...new Set(block.names)].map((name) => ({ value: name })),
  };
}

function Block({
  block, span, tipKey, chart,
}) {
  const { left, width } = blockBox(block.hour, span);
  const status = ACTIVITY_STATUS[block.status]?.label || block.status;
  const many = block.names.length > 1;
  const text = many ? `${block.names.length} ${status.toLowerCase()}` : block.names[0];
  const spoken = `${many ? block.names.join(", ") : text}: ${status}, ${timeOf(block.at)}`;
  // The tooltip and the hidden text carry the names and the time.
  const mark = many
    ? `×${block.names.length}`
    : <Icon name={STATUS_ICON[block.status] || "schedule"} size={13} />;
  return (
    <li
      className={markClass(
        `wk-sd-blk wk-sd-blk--${block.status.toLowerCase()}`,
        tipKey,
        chart.active,
      )}
      style={{ left: `${left}%`, width: `${width}%` }}
      {...chart.mark(tipKey, blockTip(block, status))}
    >
      <span aria-hidden="true">{mark}</span>
      <span className="wk-sr">{spoken}</span>
    </li>
  );
}

function Row({
  row, span, words, chart,
}) {
  const count = row.blocks.reduce((total, b) => total + b.names.length, 0);
  const sub = `${count} ${count === 1 ? words.singular : words.plural}`;
  return (
    <li className="wk-sd-gr">
      <PersonCell name={row.name} sub={sub} tone={avatarTone(row.id)} />
      <ul className="wk-sd-lane" aria-label={`${row.name}'s day`}>
        {row.blocks.map((b) => (
          <Block key={b.key} block={b} span={span} tipKey={`${row.id}:${b.key}`} chart={chart} />
        ))}
      </ul>
    </li>
  );
}

function NowLine({ span, now }) {
  const at = nowPosition(span, now);
  if (at == null) return null;
  return (
    <div className="wk-sd-now" style={{ "--wk-sd-at": at }} aria-hidden="true">
      <span>{`Now ${timeOf(now)}`}</span>
    </div>
  );
}

// Today's activities on a line per person: a block where each was done (or is due),
// coloured by status, with a red line at the current time. Hovering a block shows its
// time, status and names; the tooltip lives outside the scrolling area so it is not cut off.
export default function FieldTimeline({
  items, words, now = new Date(),
}) {
  const { setBox, ...chart } = useChartTip();
  const all = timelineRows(items, now);
  const rows = all.slice(0, TIMELINE_PEOPLE);
  const span = timelineSpan(rows);
  const hours = Array.from({ length: span.end - span.start }, (_, i) => span.start + i);
  return (
    <div className={boxClass("", chart.active)} ref={setBox}>
      <div className="wk-sd-gantt-wrap">
        <div className="wk-sd-gantt" style={{ "--wk-sd-hours": hours.length }}>
          <div className="wk-sd-gh" aria-hidden="true">
            <span />
            {hours.map((h) => <span key={h}>{hourLabel(h)}</span>)}
          </div>
          <ul className="wk-sd-rows">
            {rows.map((row) => (
              <Row key={row.id} row={row} span={span} words={words} chart={chart} />
            ))}
          </ul>
          <NowLine span={span} now={now} />
        </div>
      </div>
      {all.length > rows.length && (
        <p className="wk-sd-more">
          {`Showing ${rows.length} of ${all.length} people; the table below lists everyone.`}
        </p>
      )}
      <ChartTip tip={chart.tip} />
    </div>
  );
}
