"use client";

import { useEffect, useRef, useState } from "react";
import FormError from "@/components/FormError";
import Icon from "@/components/Icon";
import useSend from "@/components/clientChanges/useSend";
import { askLocation, gpsGoodEnough } from "@/lib/clientLocations";
import GpsBar from "./GpsBar";
import useGpsWatch from "./useGpsWatch";

// Escape closes only the sheet (it listens before the dialog under it does).
function useSheetKeys(ref, onClose) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      e.preventDefault();
      closeRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [ref]);
}

function Fields({
  reason, setReason, address, setAddress,
}) {
  return (
    <>
      <div className="wk-field">
        <label className="wk-label" htmlFor="geo-move-reason">
          What changed?
          <span className="wk-req" aria-hidden="true">*</span>
        </label>
        <textarea
          id="geo-move-reason"
          className="wk-textarea"
          rows={2}
          maxLength={500}
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      <div className="wk-field">
        <label className="wk-label" htmlFor="geo-move-address">
          New address
          <span className="wk-muted"> (optional)</span>
        </label>
        <input
          id="geo-move-address"
          className="wk-input"
          maxLength={500}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
      </div>
    </>
  );
}

function SheetButtons({
  ready, busy, onClose, onSend,
}) {
  return (
    <div className="wk-geo-sheet-btns">
      <button type="button" className="wk-btn wk-btn--secondary" onClick={onClose}>
        Cancel
      </button>
      <button type="button" className="wk-btn wk-btn--primary" disabled={!ready} onClick={onSend}>
        <Icon name="send" />
        {busy ? "Sending…" : "Send for approval"}
      </button>
    </div>
  );
}

// The bottom sheet for "has moved": the live GPS, a reason (required) and an optional new
// address, sent for approval as a LOCATION request (a move). onSent(request) after it is sent.
export default function MoveSheet({
  activity, name, limit, approver, onClose, onSent,
}) {
  const ref = useRef(null);
  useSheetKeys(ref, onClose);
  const gps = useGpsWatch(true);
  const send = useSend("Could not send the new location.");
  const [reason, setReason] = useState("");
  const [address, setAddress] = useState("");
  const ready = gpsGoodEnough(gps.position?.accuracyM, limit) && reason.trim() && !send.busy;
  const submit = async () => {
    const done = await send.run(() => askLocation(activity, gps.position, { reason, address }));
    if (done) onSent(done.request);
  };
  return (
    <>
      <div className="wk-geo-dim" aria-hidden="true" onClick={onClose} />
      <div
        ref={ref}
        className="wk-geo-sheet"
        role="group"
        aria-labelledby="geo-move-title"
        tabIndex={-1}
      >
        <span className="wk-geo-grab" aria-hidden="true" />
        <h3 id="geo-move-title">{`Ask to move ${name}'s location`}</h3>
        <GpsBar label="New spot: your GPS" gps={gps} limit={limit} />
        <Fields reason={reason} setReason={setReason} address={address} setAddress={setAddress} />
        <div className="wk-cc-note">
          <Icon name="info" size={16} />
          <span>
            {`The saved location stays in use until ${approver} approves.`}
            {" Your past reports are not changed."}
          </span>
        </div>
        <FormError message={send.error} />
        <SheetButtons ready={ready} busy={send.busy} onClose={onClose} onSend={submit} />
      </div>
    </>
  );
}
