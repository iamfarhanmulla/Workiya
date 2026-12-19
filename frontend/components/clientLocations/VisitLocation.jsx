"use client";

import { useEffect, useRef, useState } from "react";
import FormError from "@/components/FormError";
import Icon from "@/components/Icon";
import useSend from "@/components/clientChanges/useSend";
import { useTerminology } from "@/hooks/useTerminology";
import { approverWord, capitalize } from "@/lib/clientChanges";
import {
  askLocation, distanceM, gpsGoodEnough, metresText,
} from "@/lib/clientLocations";
import GpsBar from "./GpsBar";
import MoveSheet from "./MoveSheet";
import useGpsWatch from "./useGpsWatch";

const sentToast = (request) => (request?.status === "APPROVED"
  ? "Location saved." : "Sent for approval.");

function tagHelp(rules, approver) {
  const after = "after that, every visit is checked against this spot.";
  return rules.firstTagNeedsApproval
    ? `Stand at the entrance and tag it. ${capitalize(approver)} approves it; ${after}`
    : `Stand at the entrance and tag it. It is saved straight away; ${after}`;
}

// After a 422 LOCATION_TAG_REQUIRED the card is scrolled to and focused.
function useFocusWhen(on) {
  const ref = useRef(null);
  useEffect(() => {
    if (!on) return;
    ref.current?.scrollIntoView?.({ block: "center", behavior: "smooth" });
    ref.current?.focus();
  }, [on]);
  return ref;
}

function TagHead({ loc, words }) {
  return (
    <>
      <h3 id="geo-tag-title">
        <Icon name="location_off" />
        {`No location saved for this ${words.client} yet`}
      </h3>
      <p>{tagHelp(loc.rules, approverWord(loc.rules))}</p>
      {loc.tagRequired && (
        <p className="wk-geo-must" role="alert">
          Tag the location here before sending the report.
        </p>
      )}
    </>
  );
}

// No saved location: the live GPS and "Tag location here" (only when the GPS is good enough).
function TagCard({
  activity, loc, words, onSent,
}) {
  const ref = useFocusWhen(loc.tagRequired);
  const gps = useGpsWatch(true);
  const send = useSend("Could not tag the location.");
  const limit = loc.rules.tagAccuracyM;
  const must = loc.rules.untaggedVisitMode === "MUST" || loc.tagRequired;
  const ok = gpsGoodEnough(gps.position?.accuracyM, limit);
  const tag = async () => {
    const done = await send.run(() => askLocation(activity, gps.position));
    if (done) onSent(done.request);
  };
  return (
    <section
      ref={ref}
      tabIndex={-1}
      className={`wk-geo-card${loc.tagRequired ? " is-required" : ""}`}
      aria-labelledby="geo-tag-title"
    >
      <TagHead loc={loc} words={words} />
      <GpsBar gps={gps} limit={limit} />
      <FormError message={send.error} />
      <button
        type="button"
        className="wk-btn wk-btn--primary"
        disabled={!ok || send.busy}
        onClick={tag}
      >
        <Icon name="add_location_alt" />
        {send.busy ? "Tagging…" : "Tag location here"}
      </button>
      {!must && (
        <button type="button" className="wk-btn wk-btn--ghost wk-btn--sm" onClick={loc.dismiss}>
          Not now
        </button>
      )}
      <p className="wk-help">
        {`The button stays off until your GPS is within ${limit} m. Moving outdoors usually helps.`}
      </p>
    </section>
  );
}

// Checked in far from the saved spot: say it has moved (a request) or carry on.
function FarCard({
  activity, checkIn, loc, words, onSent,
}) {
  const [moving, setMoving] = useState(false);
  const far = metresText(distanceM(checkIn, activity.accountLocation));
  const name = activity.accountName || `this ${words.client}`;
  return (
    <section className="wk-geo-card is-warn" aria-labelledby="geo-far-title">
      <h3 id="geo-far-title">
        <Icon name="map-pin-exclamation" />
        {`You are ${far} from the saved location`}
      </h3>
      <p>
        This visit will be flagged in your daily report.
        {loc.canAsk && loc.rules.allowTag
          && ` If the ${words.client} has moved, ask to move its location.`}
      </p>
      {loc.canAsk && loc.rules.allowTag && (
        <button type="button" className="wk-btn wk-btn--primary" onClick={() => setMoving(true)}>
          <Icon name="map-pin-share" />
          {`${words.Client} has moved`}
        </button>
      )}
      <button type="button" className="wk-btn wk-btn--secondary" onClick={loc.dismiss}>
        I met them somewhere else
      </button>
      {moving && (
        <MoveSheet
          activity={activity}
          name={name}
          limit={loc.rules.tagAccuracyM}
          approver={approverWord(loc.rules)}
          onClose={() => setMoving(false)}
          onSent={onSent}
        />
      )}
    </section>
  );
}

function StatusNote({ saved }) {
  return (
    <div className={`wk-geo-card${saved ? " is-ok" : ""}`} role="status">
      <h3>
        <Icon name={saved ? "map-pin-check" : "hourglass_top"} />
        {saved ? "Location saved" : "Location waiting for approval"}
      </h3>
      <p>
        {saved
          ? "Visits are now checked against this spot."
          : "Until it is approved, visits are checked against the saved location (if any)."}
      </p>
    </div>
  );
}

// The client's location on the visit screen: tag it, say it moved, or what is waiting.
// loc: useVisitLocation(); checkIn: the visit's check-in; showToast(message, type).
export default function VisitLocation({
  activity, checkIn, loc, showToast,
}) {
  const { t } = useTerminology();
  const Client = t("account.singular");
  const words = { Client, client: Client.toLowerCase() };
  const onSent = (request) => {
    loc.setSent({ status: request?.status || "PENDING" });
    showToast(sentToast(request), "success");
  };
  if (!loc.kind) return null;
  if (loc.kind === "SAVED" || loc.kind === "PENDING") {
    return <StatusNote saved={loc.kind === "SAVED"} />;
  }
  const Card = loc.kind === "TAG" ? TagCard : FarCard;
  return (
    <Card activity={activity} checkIn={checkIn} loc={loc} words={words} onSent={onSent} />
  );
}
