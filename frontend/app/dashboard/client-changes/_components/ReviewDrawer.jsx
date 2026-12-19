"use client";

import Drawer from "@/components/clientChanges/Drawer";
import useSend from "@/components/clientChanges/useSend";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import useLoad from "@/hooks/useLoad";
import {
  announceChange, decideRequest, getClientChange, sentText,
} from "@/lib/clientChanges";
import ReviewChange from "./ReviewChange";
import ReviewLocation from "./ReviewLocation";
import ReviewNew from "./ReviewNew";

const TITLES = {
  NEW: "New", EDIT: "Change", REMOVE: "Removal", FIRST: "First tag", MOVE: "Move location",
};
const DONE_TEXT = {
  APPROVE: "Approved.", REJECT: "Rejected.", MERGE: "Kept the existing one.",
};

function subLine(request) {
  const how = request.type === "NEW"
    ? ` · ${request.source === "VISIT" ? "added during a visit" : "from Clients"}` : "";
  if (request.type === "LOCATION") {
    const verb = request.location?.kind === "MOVE" ? "Asked" : "Tagged";
    return `${verb} by ${request.requestedBy?.name || "—"} during a visit`
      + ` · ${sentText(request.sentAt)}`;
  }
  return `Asked by ${request.requestedBy?.name || "—"} · ${sentText(request.sentAt)}${how}`;
}

// Sends one decision; on success tells the menu count and the list, then closes.
function useDecide(id, companyId, notify, onDone) {
  const send = useSend("Could not save the decision.");
  const decide = async (body) => {
    const done = await send.run(() => decideRequest(id, body, companyId));
    if (!done) return;
    notify(`${DONE_TEXT[body.decision]} ${done.client?.name || ""}`.trim(), "success");
    announceChange();
    onDone();
  };
  return { ...send, decide };
}

// The review drawer for one request: it loads the details, then shows the compare for a new
// client or the Now / Asked for table for a change or removal. item: the list row.
// words: { singular, area }; onDone: after a decision (reloads the list).
export default function ReviewDrawer({
  item, companyId, words, notify, onClose, onDone,
}) {
  const load = useLoad(() => getClientChange(item.id, companyId), `cc-${item.id}`);
  const decide = useDecide(item.id, companyId, notify, onDone);
  const head = {
    title: `${item.type === "NEW" ? `New ${words.singular.toLowerCase()}`
      : TITLES[item.location?.kind] || TITLES[item.type]}`
      + ` · ${item.client.name}`,
    sub: subLine(item),
    labelId: "cc-review-title",
    onClose,
  };
  if (!load.data) {
    return (
      <Drawer {...head}>
        {load.error
          ? <LoadError what="this request" detail="" onRetry={load.reload} />
          : <SkeletonRows rows={6} />}
      </Drawer>
    );
  }
  const BODIES = { NEW: ReviewNew, LOCATION: ReviewLocation };
  const Body = BODIES[item.type] || ReviewChange;
  return (
    <Body
      head={head}
      detail={load.data}
      words={words}
      decide={decide}
      companyId={companyId}
    />
  );
}
