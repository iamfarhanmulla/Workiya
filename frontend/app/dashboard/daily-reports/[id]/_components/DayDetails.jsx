import { fmtKm, fmtTime, mapLink } from "@/lib/workDays";
import { STAY } from "./detailModel";

function PlaceTime({ at, place, extra }) {
  const link = mapLink(place);
  return (
    <>
      <div>{fmtTime(at)}</div>
      {(place?.address || link || extra) && (
        <div className="wk-person-meta wk-dr-place">
          {[extra, place?.address].filter(Boolean).join(" · ")}
          {link && (
            <>
              {place?.address || extra ? " · " : ""}
              <a className="wk-lnk" href={link} target="_blank" rel="noopener noreferrer">map</a>
            </>
          )}
        </div>
      )}
    </>
  );
}

function travelText(day) {
  const km = day.km == null ? null : fmtKm(day.km);
  const edited = day.kmEdited ? `changed by hand, worked out ${fmtKm(day.kmAuto)}` : null;
  return [day.travelMode?.name, km, edited].filter(Boolean).join(" · ") || null;
}

// [label, content] rows of the day, leaving out what the day does not have.
function detailRows(day) {
  return [
    ["Day type", day.dayType?.name],
    ["Started", day.startedAt && <PlaceTime at={day.startedAt} place={day.start} />],
    ["Ended", day.endedAt && (
      <PlaceTime
        at={day.endedAt}
        place={day.end}
        extra={day.autoClosed ? "closed automatically" : null}
      />
    )],
    ["Travel", travelText(day)],
    ["Areas", day.areas?.length > 0 && (
      <span className="wk-dr-tags">
        {day.areas.map((a) => <span key={a.id} className="wk-tag">{a.name}</span>)}
      </span>
    )],
    ["Stay", STAY[day.stay]],
    ["Working with", day.companions?.length > 0 && day.companions
      .map((p) => (p.designation ? `${p.name} (${p.designation})` : p.name)).join(", ")],
    ["Highlight", day.highlight],
    ["Meeting", day.meetingNote],
    ["Leave reason", day.leaveReason],
    ["Note", day.note],
  ].filter(([, value]) => value);
}

// Day type, start and end with map links, travel, areas, stay, companions and notes.
export default function DayDetails({ day }) {
  return (
    <section className="wk-card" aria-labelledby="dr-details-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="dr-details-title">Day details</h2>
      </div>
      <dl className="wk-card-bd wk-dr-dl">
        {detailRows(day).map(([label, value]) => (
          <div key={label} className="wk-dr-dl-row">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
