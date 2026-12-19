"use client";

import { useState } from "react";
import Drawer from "@/components/clientChanges/Drawer";
import FormError from "@/components/FormError";
import Icon from "@/components/Icon";
import GeoDiagram from "@/components/clientLocations/GeoDiagram";
import { coordsText } from "@/lib/clientLocations";
import {
  CloseFooter, Decided, DecideFooter, NoteField, ReasonBlock,
} from "./ReviewParts";
import { locationFacts, locationDecideBody } from "./reviewModel";

function Facts({ location, singular }) {
  return (
    <div className="wk-geo-facts">
      {locationFacts(location, singular).map((f) => (
        <div key={f.label} className={`wk-geo-fact${f.tone ? ` is-${f.tone}` : ""}`}>
          <small>{f.label}</small>
          <b>{f.value}</b>
        </div>
      ))}
    </div>
  );
}

function ClientFacts({ client, location }) {
  const rows = [
    ["Address", [client?.address, client?.city].filter(Boolean).join(", ")],
    [location.kind === "MOVE" ? "Asked-for spot" : "Coordinates", coordsText(location)],
    ["Saved spot", location.kind === "MOVE" ? coordsText(location.from) : ""],
  ].filter(([, v]) => v);
  return (
    <dl className="wk-cc-cmp wk-cc-details">
      {rows.map(([k, v], i) => [
        <dt key={`${k}-k`} className={`k${i === rows.length - 1 ? " is-last" : ""}`}>{k}</dt>,
        <dd key={`${k}-v`} className={i === rows.length - 1 ? "is-last" : undefined}>{v}</dd>,
      ])}
    </dl>
  );
}

function MoveNote() {
  return (
    <div className="wk-cc-note">
      <Icon name="info" size={16} />
      <span>
        After approval, visits are checked against the new spot. Past daily reports and their
        flags stay as they were.
      </span>
    </div>
  );
}

function AddressBox({ address, value, onChange }) {
  return (
    <label className="wk-check wk-geo-addr" htmlFor="cc-geo-address">
      <input
        id="cc-geo-address"
        type="checkbox"
        checked={value}
        onChange={(e) => onChange(e.target.checked)}
      />
      {` Also update the address to "${address}"`}
    </label>
  );
}

// A location request (a first tag or a move): the to-scale diagram with the Google Maps link,
// the facts, for a move the reason and "Also update the address", then Approve or Reject (a
// note is needed to reject).
export default function ReviewLocation({
  head, detail, words, decide,
}) {
  const { request } = detail;
  const location = request.location || {};
  const move = location.kind === "MOVE";
  const [note, setNote] = useState("");
  const [updateAddress, setUpdateAddress] = useState(Boolean(location.address));
  const send = (decision) => {
    const body = locationDecideBody(decision, note, move && location.address && updateAddress);
    if (!body) return decide.setError("Add a note saying why.");
    return decide.decide(body);
  };
  const footer = detail.mayDecide ? (
    <DecideFooter busy={decide.busy} onReject={() => send("REJECT")} onCancel={head.onClose}>
      <button
        type="button"
        className="wk-btn wk-btn--primary"
        disabled={decide.busy}
        onClick={() => send("APPROVE")}
      >
        <Icon name="check" />
        {move ? "Approve move" : "Approve location"}
      </button>
    </DecideFooter>
  ) : <CloseFooter onClose={head.onClose} />;
  return (
    <Drawer {...head} footer={footer}>
      {move && <ReasonBlock request={request} />}
      {location.latitude != null && (
        <GeoDiagram location={location} checkIns={detail.checkIns || []} />
      )}
      <Facts location={location} singular={words.singular.toLowerCase()} />
      {move && <MoveNote />}
      <ClientFacts client={detail.client} location={location} />
      {move && location.address && detail.mayDecide && (
        <AddressBox address={location.address} value={updateAddress} onChange={setUpdateAddress} />
      )}
      {detail.mayDecide
        ? <NoteField request={request} value={note} onChange={setNote} />
        : <Decided request={request} />}
      <FormError message={decide.error} />
    </Drawer>
  );
}
