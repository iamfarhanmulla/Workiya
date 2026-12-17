import Link from "next/link";
import Icon from "@/components/Icon";
import { fmtDay, fmtTime } from "@/lib/workDays";
import { dayName, sendWindow } from "./dayCardModel";

const endHref = (id) => `/dashboard/daily-reports/end?id=${id}`;

function closedLine(day, when) {
  const base = `You didn't end your day on ${fmtDay(day.date, true)}.`;
  if (day.status === "AUTO_CLOSED" && day.endedAt) {
    return `${base} It was closed automatically at ${fmtTime(day.endedAt)}. Please check `
      + "the hours and send it.";
  }
  return `${base} Please end it and send ${when === "yesterday" ? "it" : "the report"}.`;
}

function Waiting({ pending, date, rules }) {
  return (
    <div className="wk-rd-sub">
      <h3 className="wk-rd-h3">Waiting to be sent</h3>
      <ul className="wk-rd-list">
        {pending.map((d) => (
          <li key={d.id}>
            <Link href={endHref(d.id)} className="wk-lnk">{fmtDay(d.date, true)}</Link>
            <span className="wk-rd-muted">{` · ${sendWindow(d, date, rules)}`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Unsent past days that can no longer be sent: they don't stop today from starting; the
// manager can unlock them.
export function LockedDays({ days }) {
  const one = days.length === 1;
  const title = one
    ? `${fmtDay(days[0].date, true)} wasn't sent` : `${days.length} days weren't sent`;
  return (
    <div className="wk-banner wk-banner--info wk-rd-body" role="status">
      <Icon name="lock" size={18} />
      <div className="wk-rd-grow">
        <strong>{title}</strong>
        <p>
          {one
            ? "It's locked now: the time to send it is over. Your manager can unlock it, then "
              + "you can send it."
            : "They're locked now: the time to send them is over. Your manager can unlock them, "
              + "then you can send them."}
        </p>
        {!one && (
          <ul className="wk-rd-list">
            {days.map((d) => <li key={d.id}>{fmtDay(d.date, true)}</li>)}
          </ul>
        )}
      </div>
    </div>
  );
}

// An unsent past day ("Yesterday isn't finished"): what it holds and a Check & send button.
// blocking: starting today waits for it (the company's "finish yesterday first" rule).
export default function PendingDay({
  pending, date, rules, labels, blocking,
}) {
  const day = pending[0];
  const when = dayName(day.date, date, fmtDay);
  const title = when === "yesterday"
    ? "Yesterday isn't finished" : `${fmtDay(day.date, true)} isn't finished`;
  return (
    <div className="wk-rd-body">
      <div className="wk-banner wk-banner--warning" role="status">
        <Icon name="warning" size={18} />
        <div className="wk-rd-grow">
          <strong>{title}</strong>
          <p>{closedLine(day, when)}</p>
          <div className="wk-rd-pair">
            <span><small>{labels.activities}</small><b>{day.visits?.done ?? 0}</b></span>
            <span><small>Last activity</small><b>{fmtTime(day.endedAt || day.startedAt)}</b></span>
          </div>
          <Link href={endHref(day.id)} className="wk-btn wk-btn--primary wk-btn--block">
            <Icon name="send" />
            {`Check & send ${when}`}
          </Link>
        </div>
      </div>
      {blocking && (
        <p className="wk-rd-muted">
          <b>Start today</b>
          {" · You can start today once this report is sent."}
        </p>
      )}
      {pending.length > 1 && <Waiting pending={pending} date={date} rules={rules} />}
    </div>
  );
}
