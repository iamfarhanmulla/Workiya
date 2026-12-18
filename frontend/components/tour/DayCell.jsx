import Icon from "@/components/Icon";
import { dayTone } from "@/lib/tourPrograms";
import { dayLabel, hasDone } from "./tourModel";

// The small icons in a day's corner: today, joint working, a reviewer's comment, a warning.
function DayIcons({ day }) {
  const joint = day.joint || day.teamJoint?.length;
  return (
    <span className="wk-tp-day-ic" aria-hidden="true">
      {day.today && <span className="wk-tp-today-tag">Today</span>}
      {joint ? (
        <span className="wk-tp-ic wk-tp-ic--joint"><Icon name="group" size={13} /></span>
      ) : null}
      {day.comments?.length > 0 && (
        <span className="wk-tp-ic wk-tp-ic--cmt"><Icon name="chat_bubble" size={13} /></span>
      )}
      {day.warnings?.length > 0 && (
        <span className="wk-tp-ic wk-tp-ic--warn"><Icon name="warning" size={13} /></span>
      )}
    </span>
  );
}

// Up to two areas, then "+n".
function Areas({ areas }) {
  const shown = areas.slice(0, 2);
  const more = areas.length - shown.length;
  return (
    <span className="wk-tp-areas">
      {shown.map((a, i) => (
        <span key={a.id}>
          {a.name}
          {more > 0 && i === shown.length - 1 && <em>{` +${more}`}</em>}
        </span>
      ))}
    </span>
  );
}

function Footer({ day, canPlan }) {
  if (day.changeRequest?.status === "PENDING") {
    return (
      <span className="wk-tp-day-ft">
        <span className="wk-tp-chg"><Icon name="sync_alt" size={13} />Waiting</span>
      </span>
    );
  }
  if (!day.planned) {
    return canPlan ? <span className="wk-tp-day-ft"><Icon name="add" size={14} />Plan</span> : null;
  }
  if (!day.dayType?.visitsExpected) return null;
  if (hasDone(day)) {
    return (
      <span className="wk-tp-day-ft">
        <span className="wk-tp-done">
          <Icon name="check" size={13} />
          {`${day.done}/${day.visits}`}
        </span>
        done
      </span>
    );
  }
  return <span className="wk-tp-day-ft"><b>{day.visits}</b>clients</span>;
}

function cellClass(day, { selected, highlighted }) {
  const tone = day.weekOff ? "off" : dayTone(day.planned ? day.dayType : null);
  const cls = ["wk-tp-day", `wk-tp-day--${tone}`];
  if (day.warnings?.length) cls.push("is-warn");
  if (day.past && !day.weekOff) cls.push("is-past");
  if (day.today) cls.push("is-today");
  if (selected || highlighted) cls.push("is-sel");
  return cls.join(" ");
}

function typeText(day) {
  if (day.weekOff) return "Week off";
  return day.planned ? day.dayType?.name : "Not planned";
}

// One date of the month calendar. mode: what clicking it does (tourModel dayMode); null
// makes it a disabled button. onOpen(date, element).
export default function DayCell({
  day, mode, selected = false, highlighted = false, onOpen,
}) {
  const field = day.planned && day.dayType?.visitsExpected;
  const disabled = !mode || !onOpen;
  return (
    <button
      type="button"
      className={cellClass(day, { selected, highlighted })}
      aria-label={dayLabel(day)}
      aria-pressed={selected || undefined}
      disabled={disabled}
      onClick={(e) => onOpen(day.date, e.currentTarget)}
    >
      <span className="wk-tp-day-top">
        <span className="wk-tp-day-n">{Number(day.date.slice(8))}</span>
        {!day.weekOff && <DayIcons day={day} />}
      </span>
      <span className="wk-tp-type">{typeText(day)}</span>
      {field && day.areas?.length > 0 && <Areas areas={day.areas} />}
      {day.planned && !field && day.note && <span className="wk-tp-note">{day.note}</span>}
      {!day.weekOff && <Footer day={day} canPlan={mode === "edit"} />}
    </button>
  );
}
