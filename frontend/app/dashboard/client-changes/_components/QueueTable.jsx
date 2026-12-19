"use client";

import Icon from "@/components/Icon";
import {
  RequestStatus, RequestTag, sourceLine, WhatLine,
} from "@/components/clientChanges/RequestBits";
import { sentText } from "@/lib/clientChanges";
import { checksText } from "@/lib/clientLocations";
import { canPick } from "./queueModel";

const OLD_DAYS = 3;

function CheckCell({ item, selection }) {
  const pickable = canPick(item);
  let label = item.possibleDuplicate
    ? `${item.client.name}: possible duplicate, open it first`
    : `Select ${item.client.name}`;
  if (item.needsLook) label = `${item.client.name}: needs a closer look, open it first`;
  return (
    <td className="col-check">
      <label className="wk-check" htmlFor={`cc-pick-${item.id}`}>
        <input
          id={`cc-pick-${item.id}`}
          type="checkbox"
          disabled={!pickable}
          checked={pickable && selection.ids.includes(item.id)}
          onChange={() => selection.toggle(item.id)}
        />
        <span className="wk-sr">{label}</span>
      </label>
    </td>
  );
}

// A location's checks: what earlier check-ins say, or the reason it needs a look.
function LocationChecks({ location }) {
  const { ok, text } = checksText(location);
  return (
    <span className={ok ? "wk-geo-ok" : "wk-cc-dupflag"}>
      <Icon name={ok ? "check_circle" : "warning"} size={14} />
      {text || "None"}
    </span>
  );
}

function ChecksCell({ item }) {
  if (item.type === "LOCATION") return <LocationChecks location={item.location} />;
  if (!item.possibleDuplicate) {
    return (
      <span className="wk-day-noflag">
        <Icon name="check_circle" size={15} />
        None
      </span>
    );
  }
  const first = item.candidates?.[0];
  return (
    <span className="wk-cc-dupflag">
      <Icon name="content_copy" size={14} />
      {first ? `Possible duplicate of ${first.name}` : "Possible duplicate"}
    </span>
  );
}

function ClientCell({ client }) {
  const meta = [client.clientTypeName, client.areaName].filter(Boolean).join(" · ");
  return (
    <div className="wk-field-name">
      <span className="wk-person-name">{client.name}</span>
      {meta && <span className="wk-person-meta">{meta}</span>}
    </div>
  );
}

function Row({
  item, selection, areaWord, onReview,
}) {
  const how = sourceLine(item);
  const picked = canPick(item) && selection.ids.includes(item.id);
  const waiting = item.status === "PENDING";
  return (
    <tr className={picked ? "is-selected" : undefined}>
      <CheckCell item={item} selection={selection} />
      <td><RequestTag type={item.type} kind={item.location?.kind} /></td>
      <td><ClientCell client={item.client} /></td>
      <td>
        <WhatLine request={item} areaWord={areaWord} />
        {how && <div className="wk-muted wk-cc-answer">{how}</div>}
      </td>
      <td>{item.requestedBy?.name || "—"}</td>
      <td>{waiting ? <ChecksCell item={item} /> : <RequestStatus status={item.status} />}</td>
      <td className={waiting && item.ageDays > OLD_DAYS ? "wk-cc-oldest" : undefined}>
        {sentText(item.sentAt)}
      </td>
      <td className="col-actions">
        <button
          type="button"
          className={`wk-btn ${waiting ? "wk-btn--secondary" : "wk-btn--ghost"} wk-btn--sm`}
          onClick={() => onReview(item)}
        >
          {waiting ? "Review" : "View"}
          <span className="wk-sr">{` ${item.client.name}`}</span>
        </button>
      </td>
    </tr>
  );
}

function AllCheck({ pickable, selection }) {
  const all = pickable.length > 0 && pickable.every((id) => selection.ids.includes(id));
  return (
    <th scope="col" className="col-check">
      <label className="wk-check" htmlFor="cc-pick-all">
        <input
          id="cc-pick-all"
          type="checkbox"
          disabled={pickable.length === 0}
          checked={all}
          onChange={() => selection.setAll(!all, pickable)}
        />
        <span className="wk-sr">Select every request on this page that can be approved</span>
      </label>
    </th>
  );
}

// One page of requests. Possible duplicates cannot be ticked: they are opened first.
// singular: the company's word for one client; onReview(item) opens the drawer.
export default function QueueTable({
  items, selection, pickable, singular, areaWord, onReview, done, locations,
}) {
  const what = locations ? "GPS" : "What's asked";
  const heads = ["Request", singular, what, "From", done ? "Status" : "Checks", "Sent"];
  return (
    <div className="wk-table-wrap">
      <table className="wk-table wk-cc-table">
        <thead>
          <tr>
            <AllCheck pickable={pickable} selection={selection} />
            {heads.map((h) => <th key={h} scope="col">{h}</th>)}
            <th scope="col" className="col-actions"><span className="wk-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <Row
              key={item.id}
              item={item}
              selection={selection}
              areaWord={areaWord}
              onReview={onReview}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
