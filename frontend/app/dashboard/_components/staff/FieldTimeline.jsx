"use client";

import PersonCell from "@/components/PersonCell";
import { ACTIVITY_STATUS } from "@/components/status";
import { avatarTone, hourLabel } from "../dashboardStats";
import {
  blockBox, nowPosition, timelineRows, timelineSpan,
} from "./timeline";

// How many people the card lists; the team table below has everyone.
export const TIMELINE_PEOPLE = 10;

const LEGEND = ["Completed", "InProgress", "Pending", "Missed"];
const timeOf = (date) => date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
// "9:25" (12-hour, no am/pm): fits an hour-wide block.
const shortTime = (date) => {
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${date.getHours() % 12 || 12}:${minutes}`;
};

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

function Block({ block, span }) {
  const { left, width } = blockBox(block.hour, span);
  const status = ACTIVITY_STATUS[block.status]?.label || block.status;
  const many = block.names.length > 1;
  const text = many ? `${block.names.length} ${status.toLowerCase()}` : block.names[0];
  const spoken = `${many ? block.names.join(", ") : text}: ${status}, ${timeOf(block.at)}`;
  // An hour-wide block cannot fit a name, so it shows the time (or the count); the
  // tooltip and the hidden text carry the names.
  const short = many ? `×${block.names.length}` : shortTime(block.at);
  return (
    <li
      className={`wk-sd-blk wk-sd-blk--${block.status.toLowerCase()}`}
      style={{ left: `${left}%`, width: `${width}%` }}
      title={spoken}
    >
      <span aria-hidden="true">{short}</span>
      <span className="wk-sr">{spoken}</span>
    </li>
  );
}

function Row({ row, span, words }) {
  const count = row.blocks.reduce((total, b) => total + b.names.length, 0);
  const sub = `${count} ${count === 1 ? words.singular : words.plural}`;
  return (
    <li className="wk-sd-gr">
      <PersonCell name={row.name} sub={sub} tone={avatarTone(row.id)} />
      <ul className="wk-sd-lane" aria-label={`${row.name}'s day`}>
        {row.blocks.map((b) => <Block key={b.key} block={b} span={span} />)}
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
// coloured by status, with a red line at the current time.
export default function FieldTimeline({
  items, words, now = new Date(),
}) {
  const all = timelineRows(items, now);
  const rows = all.slice(0, TIMELINE_PEOPLE);
  const span = timelineSpan(rows);
  const hours = Array.from({ length: span.end - span.start }, (_, i) => span.start + i);
  return (
    <div className="wk-sd-gantt-wrap">
      <div className="wk-sd-gantt" style={{ "--wk-sd-hours": hours.length }}>
        <div className="wk-sd-gh" aria-hidden="true">
          <span />
          {hours.map((h) => <span key={h}>{hourLabel(h)}</span>)}
        </div>
        <ul className="wk-sd-rows">
          {rows.map((row) => <Row key={row.id} row={row} span={span} words={words} />)}
        </ul>
        <NowLine span={span} now={now} />
      </div>
      {all.length > rows.length && (
        <p className="wk-sd-more">
          {`Showing ${rows.length} of ${all.length} people; the table below lists everyone.`}
        </p>
      )}
    </div>
  );
}
