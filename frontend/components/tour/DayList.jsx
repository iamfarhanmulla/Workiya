import Icon from "@/components/Icon";
import {
  dayTone, firstName, fmtWeekday, inMonth, monthShort, monthWeeks,
} from "@/lib/tourPrograms";
import { dayLabel, hasDone } from "./tourModel";

function weekTitle(dates, index, month) {
  const own = dates.filter((d) => inMonth(d, month));
  const first = Number(own[0].slice(8));
  const last = Number(own[own.length - 1].slice(8));
  const range = first === last ? `${first}` : `${first} to ${last}`;
  return `Week ${index + 1} · ${range} ${monthShort(month)}`;
}

function lineText(day) {
  if (day.weekOff) return "Week off";
  if (!day.planned) return "Not planned";
  if (day.dayType?.visitsExpected && day.areas?.length) {
    return day.areas.map((a) => a.name).join(" · ");
  }
  return day.note || day.dayType?.name;
}

function Right({ day }) {
  if (!day.planned || !day.dayType?.visitsExpected) return null;
  if (hasDone(day)) return <span><b>{`${day.done}/${day.visits}`}</b>{" done"}</span>;
  return <span><b>{day.visits}</b>{" clients"}</span>;
}

function Tags({ day }) {
  return (
    <span className="wk-tp-row-tags" aria-hidden="true">
      <span className="wk-tp-type">{day.planned ? day.dayType?.name : "Not planned"}</span>
      {day.today && <span className="wk-tp-today-tag">Today</span>}
      {(day.joint || day.teamJoint?.length > 0) && (
        <span className="wk-tp-ic wk-tp-ic--joint"><Icon name="group" size={13} /></span>
      )}
      {day.warnings?.length > 0 && (
        <span className="wk-tp-ic wk-tp-ic--warn"><Icon name="warning" size={13} /></span>
      )}
      {day.changeRequest?.status === "PENDING" && (
        <span className="wk-tp-chg"><Icon name="sync_alt" size={13} />Waiting</span>
      )}
    </span>
  );
}

function Row({
  day, mode, selected, onOpen,
}) {
  const comment = day.comments?.[0];
  const cls = ["wk-tp-row"];
  if (day.weekOff) cls.push("is-off");
  if (comment) cls.push("is-cmt");
  if (selected) cls.push("is-sel");
  const tone = dayTone(day.planned ? day.dayType : null);
  return (
    <button
      type="button"
      className={cls.join(" ")}
      aria-label={dayLabel(day)}
      disabled={!mode || !onOpen}
      onClick={(e) => onOpen(day.date, e.currentTarget)}
    >
      <span className="wk-tp-row-date" aria-hidden="true">
        <small>{fmtWeekday(day.date)}</small>
        <b>{Number(day.date.slice(8))}</b>
      </span>
      <span className={`wk-tp-row-main wk-tp-day--${tone}`}>
        {!day.weekOff && <Tags day={day} />}
        <span className="wk-tp-row-line">{lineText(day)}</span>
        {comment && (
          <span className="wk-tp-row-cmt">
            <Icon name="chat_bubble" size={13} />
            {`${firstName(comment.by?.name)}: ${comment.body}`}
          </span>
        )}
      </span>
      <span className="wk-tp-row-right" aria-hidden="true">
        <Right day={day} />
        {mode && onOpen && <Icon name="chevron_right" size={16} />}
      </span>
    </button>
  );
}

// The month as a list of days grouped by week (phones, and the List toggle).
// modeOf(day): what clicking a day does; onOpen(date, element).
export default function DayList({
  program, modeOf, selected, highlight, onOpen,
}) {
  const byDate = new Map(program.days.map((d) => [d.date, d]));
  return (
    <div className="wk-tp-list">
      {monthWeeks(program.month).map((dates, i) => (
        <div key={dates[0]} role="group" aria-label={weekTitle(dates, i, program.month)}>
          <div className="wk-tp-wk" aria-hidden="true">{weekTitle(dates, i, program.month)}</div>
          {dates.filter((d) => byDate.has(d)).map((d) => (
            <Row
              key={d}
              day={byDate.get(d)}
              mode={modeOf(byDate.get(d))}
              selected={selected === d || Boolean(highlight?.has(d))}
              onOpen={onOpen}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
