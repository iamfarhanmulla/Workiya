import { fmtKm, fmtTime } from "@/lib/workDays";
import { dayKind, lowerWord } from "./dayCardModel";

const join = (parts) => parts.filter(Boolean).join(" · ");

function visitsStep(day, labels) {
  const v = day.visits || {};
  const word = v.done === 1 ? labels.activity : labels.activities;
  const missed = v.missed ? `${v.missed} missed with reason` : null;
  return {
    key: "visits",
    done: true,
    title: join([`${v.done ?? 0} ${lowerWord(word)}`, day.km !== null && day.km !== undefined
      ? fmtKm(day.km) : null]),
    sub: join([v.planned ? `${v.plannedDone ?? 0} of ${v.planned} planned` : null,
      v.extra ? `${v.extra} extra` : null, missed]),
  };
}

function reviewStep(day, reviewer) {
  if (day.status === "APPROVED") {
    return {
      key: "review",
      done: true,
      title: `Approved${day.reviewedBy ? ` by ${day.reviewedBy.name}` : ""}`,
      sub: fmtTime(day.reviewedAt),
    };
  }
  return {
    key: "review",
    done: false,
    title: `Waiting for ${reviewer ? `${reviewer}'s` : "your manager's"} review`,
    sub: "It will be approved or sent back with a note.",
  };
}

// The steps of a sent day, oldest first: [{ key, done, title, sub }]. Only what the day
// really holds is shown (a leave day has no start, visits or end).
export default function dayTimeline(day, reviewer, labels) {
  const steps = [];
  if (dayKind(day.dayType) === "AWAY") {
    steps.push({
      key: "sent",
      done: true,
      title: `${day.dayType.name} sent`,
      sub: join([fmtTime(day.submittedAt), day.leaveReason]),
    });
    return [...steps, reviewStep(day, reviewer)];
  }
  steps.push({
    key: "start",
    done: true,
    title: "Day started",
    sub: join([fmtTime(day.startedAt), day.start?.address]),
  });
  if (dayKind(day.dayType) === "FIELD") steps.push(visitsStep(day, labels));
  steps.push({
    key: "end",
    done: true,
    title: day.autoClosed ? "Day closed automatically, then sent" : "Day ended and sent",
    sub: join([fmtTime(day.endedAt), day.end?.address]),
  });
  return [...steps, reviewStep(day, reviewer)];
}
