import { whenLabel } from "@/lib/auditLog";

// Tile and pill tones for a health state (OK / WARN / DOWN).
export const STATE_TONES = Object.freeze({
  OK: { tile: "ok", pill: "ok" },
  WARN: { tile: "or", pill: "warn" },
  DOWN: { tile: "rd", pill: "bad" },
});

const time = (iso) => new Date(iso).toLocaleTimeString("en-IN", {
  hour: "2-digit", minute: "2-digit", hour12: false,
});

function databaseCard(db) {
  const down = db.state === "DOWN";
  return {
    key: "database",
    title: "Database",
    icon: "database",
    state: db.state,
    value: down ? "—" : db.ms,
    unit: down ? null : "ms",
    status: { OK: "Healthy", WARN: "Slow", DOWN: "Down" }[db.state] || db.state,
    text: down ? "Not answering" : `Answered in ${db.ms} ms`,
  };
}

function emailsCard(emails) {
  const known = emails.failed24h !== null && emails.failed24h !== undefined;
  return {
    key: "emails",
    title: "Emails",
    icon: "mail",
    state: emails.state,
    value: known ? emails.failed24h : "—",
    unit: known ? "failed" : null,
    status: emails.state === "OK" ? "Sending" : "Some failed",
    text: emails.failed24h
      ? `${emails.failed24h} failed in the last 24 h` : "None failed in the last 24 h",
  };
}

function nightlyCard(nightly) {
  const ran = Boolean(nightly.lastRun);
  return {
    key: "nightly",
    title: "Nightly jobs",
    icon: "bedtime",
    state: nightly.state,
    value: ran ? time(nightly.lastRun) : "—",
    unit: null,
    status: nightly.state === "OK" ? "Ran on time" : (ran && "Late") || "No run yet",
    text: ran ? `Missed visits ran ${whenLabel(nightly.lastRun)}` : "No run recorded yet",
  };
}

// The four health KPI cards (prototype #sa-sys .kpi), all from GET /system/health.
export default function healthCards(health) {
  return [
    {
      key: "api",
      title: "API",
      icon: "dns",
      state: health.api.state,
      value: "Up",
      unit: null,
      status: "Running",
      text: "Answered this check",
    },
    databaseCard(health.database),
    emailsCard(health.emails),
    nightlyCard(health.nightly),
  ];
}
