// The review drawer's logic: the side-by-side compare with a possible duplicate, what can be
// copied onto the existing client, the decide bodies, the effect on visits and the history.
import {
  REQUEST_META, shortDate, STATUS_META, visitCount,
} from "@/lib/clientChanges";
import { metresText } from "@/lib/clientLocations";

const norm = (v) => String(v ?? "").trim().toLowerCase();
const digits = (v) => String(v ?? "").replace(/\D/g, "").slice(-10);
const dash = (v) => (v === null || v === undefined || v === "" ? "—" : String(v));

function tone(a, b, same) {
  if (a === "—" || b === "—") return "";
  return same(a, b) ? "same" : "new";
}

// Asked-for vs existing rows: [{ key, label, asked, existing, tone: same | new | "" }].
// client: the waiting client (detail.client); candidate: a possible duplicate (check shape).
export function compareRows(request, client, candidate, areaWord = "Area") {
  const byText = (a, b) => norm(a) === norm(b);
  const row = (key, label, a, b, same = byText) => ({
    key, label, asked: dash(a), existing: dash(b), tone: tone(dash(a), dash(b), same),
  });
  const rows = [
    row("name", "Name", client.name, candidate.name),
    row("phone", "Mobile", client.phoneNumber, candidate.phone, (a, b) => digits(a) === digits(b)),
    row("area", areaWord, client.areaName, candidate.area),
    row("category", "Category", client.categoryName, candidate.category),
  ];
  rows.push({
    key: "owner",
    label: "On whose list",
    asked: `${request.requestedBy?.name || "—"} (asked)`,
    existing: dash(candidate.ownerName),
    tone: "",
  });
  rows.push({
    key: "visits",
    label: "Visits",
    asked: request.visitCount ? visitCount(request.visitCount) : "None yet",
    existing: `${visitCount(candidate.visitsThisMonth || 0)} this month`,
    tone: "",
  });
  return rows;
}

// Details of the waiting client that can be copied onto the existing one when it is the same
// person: [{ field, label, value }] for the ones it has and the existing one lacks or differs.
export function copyChoices(client, candidate) {
  const out = [];
  if (client.categoryId && norm(client.categoryName) !== norm(candidate.category)) {
    out.push({ field: "categoryId", label: "Category", value: client.categoryName });
  }
  if (client.phoneNumber && digits(client.phoneNumber) !== digits(candidate.phone)) {
    out.push({ field: "phoneNumber", label: "Mobile", value: client.phoneNumber });
  }
  [["email", "Email"], ["address", "Address"], ["city", "City"]].forEach(([field, label]) => {
    if (client[field]) out.push({ field, label, value: client[field] });
  });
  return out;
}

const idOrNull = (v) => (v === "" || v === null || v === undefined ? null : Number(v));
const withNote = (body, note) => (note.trim() ? { ...body, note: note.trim() } : body);

// The decide body for a new client. choice: "SAME" (keep candidate) | "NEW" (add it).
// edits: { categoryId, areaId } as chosen in the drawer; base: the client's own values.
export function newClientBody({
  choice, candidate, copy = [], edits = {}, base = {}, note = "",
}) {
  if (choice === "SAME" && candidate) {
    return withNote({
      decision: "MERGE", mergeIntoAccountId: candidate.id, applyToExisting: copy,
    }, note);
  }
  const changed = Object.fromEntries(["categoryId", "areaId"]
    .filter((k) => idOrNull(edits[k]) !== idOrNull(base[k]))
    .map((k) => [k, idOrNull(edits[k])]));
  const body = { decision: "APPROVE" };
  if (Object.keys(changed).length) body.edits = changed;
  return withNote(body, note);
}

// Approve a change: every asked field, or only the ticked ones (fields).
export function approveBody(asked, fields, note = "") {
  const some = fields.length > 0 && fields.length < asked.length;
  return withNote(some ? { decision: "APPROVE", fields } : { decision: "APPROVE" }, note);
}

export function rejectBody(note) {
  return note.trim() ? { decision: "REJECT", note: note.trim() } : null;
}

// The effect on visits, in words ("" when there is none).
export function effectText(request, effect = {}) {
  const planned = effect.plannedVisitsAffected || [];
  if (request.type === "REMOVE") {
    if (!planned.length) return "No planned visits are affected.";
    const dates = planned.slice(0, 4).map((p) => shortDate(p.date)).join(", ");
    return `${planned.length} planned ${planned.length === 1 ? "visit is" : "visits are"}`
      + ` dropped from the plan (${dates}). Past visits stay in reports.`;
  }
  const from = effect.visitsNeededFrom;
  const to = effect.visitsNeededTo;
  if (from === null || from === undefined || to === null || to === undefined || from === to) {
    return "";
  }
  return `The new category needs ${to} visits a month instead of ${from}.`;
}

// The client's recent history as lines: [{ icon, text }].
export function historyLines(history = {}) {
  const lines = (history.requests || []).slice(0, 5).map((r) => {
    const status = STATUS_META[r.status]?.label.toLowerCase() || r.status;
    const by = r.requestedBy?.name ? ` asked by ${r.requestedBy.name}` : "";
    const decided = r.decidedBy?.name ? `, ${status} by ${r.decidedBy.name}` : `, ${status}`;
    const what = REQUEST_META[r.type]?.label || r.type;
    return { icon: "history", text: `${shortDate(r.sentAt)} · ${what}${by}${decided}` };
  });
  const visits = history.visitsLast6Months ?? 0;
  const months = history.monthsWithVisits ?? 0;
  lines.push({
    icon: "bar_chart",
    text: `${visitCount(visits)} in the last 6 months`
      + `${visits ? `, in ${months} ${months === 1 ? "month" : "months"}` : ""}`,
  });
  return lines;
}

// A location decision: Approve (with updateAddress when ticked) or Reject (null without a
// note: a reject needs one).
export function locationDecideBody(decision, note, updateAddress = false) {
  if (decision === "REJECT") return rejectBody(note);
  return withNote(updateAddress ? { decision, updateAddress: true } : { decision }, note);
}

function nearbyFact(loc) {
  const ev = loc.evidence || {};
  if (!ev.withGps) return { label: "Earlier check-ins nearby", value: "None yet" };
  return {
    label: "Earlier check-ins nearby",
    value: `${ev.near} of ${ev.withGps} within ${metresText(ev.maxNearM ?? 0)}`,
    tone: ev.near === ev.withGps ? "ok" : "warn",
  };
}

function last3Fact(loc) {
  const v = loc.evidence?.last3Near;
  if (v === null || v === undefined) return { label: "Last 3 check-ins", value: "Fewer than 3" };
  return v
    ? { label: "Last 3 check-ins", value: "All near the new spot", tone: "ok" }
    : { label: "Last 3 check-ins", value: "Not all near the new spot", tone: "warn" };
}

// The three fact tiles of a location review: [{ label, value, tone? }]. singular: the
// company's word for a client, lower case.
export function locationFacts(loc = {}, singular = "client") {
  const checks = loc.checks || [];
  const gps = {
    label: "GPS accuracy",
    value: loc.accuracyM == null ? "—" : `±${loc.accuracyM} m`,
    tone: checks.includes("WEAK_GPS") ? "warn" : "ok",
  };
  if (loc.kind === "MOVE") {
    return [
      { label: "Distance moved", value: metresText(loc.distanceFromSavedM) || "—" },
      gps,
      last3Fact(loc),
    ];
  }
  const near = loc.nearestClient;
  return [gps, nearbyFact(loc), {
    label: `Nearest other ${singular}`,
    value: near ? `${near.name}, ${metresText(near.distanceM)}` : "None nearby",
    tone: checks.includes("NEAR_CLIENT") ? "warn" : undefined,
  }];
}
