"use client";

import { useMemo, useState } from "react";
import {
  areaStats, changeDiff, changeRequestBody, clientRows, compareBoxes, formChanged, initForm,
  moveTargets, saveBody,
} from "./planDayModel";

function toggle(list, id) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

// The change request part: reason, note, where removed clients go, and the body to send.
function useChange({
  program, day, body, changed, removed,
}) {
  const [change, setChange] = useState({ reasonCode: "", note: "", moveTo: "" });
  const ready = Boolean(changed && change.reasonCode
    && (change.reasonCode !== "OTHER" || change.note.trim()));
  return {
    change,
    setChange: (patch) => setChange((c) => ({ ...c, ...patch })),
    changeReady: ready,
    changeBody: changeRequestBody({
      month: program.month, date: day.date, body, change, removed,
    }),
  };
}

// The Plan a day form for one date: values, derived rows and chips, and the bodies to send.
// clientsData: { areas, clients } from the clients endpoint (null while loading).
export default function usePlanForm({
  program, day, dayTypes, clientsData, prefill,
}) {
  const [form, setForm] = useState(() => initForm(day, dayTypes, prefill));
  const type = dayTypes.find((t) => t.id === form.dayTypeId) || day.dayType || null;
  const field = Boolean(type?.visitsExpected);
  const clients = useMemo(() => clientsData?.clients || [], [clientsData]);
  const rows = useMemo(
    () => clientRows(clients, form.accountIds, day.date),
    [clients, form.accountIds, day.date],
  );
  const areas = clientsData?.areas || [];
  const chosenAreas = areas.filter((a) => form.areaIds.includes(a.id));
  const body = saveBody(form, field);
  const changed = formChanged(day, form, field);
  const diff = changeDiff(day, body.accountIds, new Map(clients.map((c) => [c.id, c])));
  return {
    form,
    set: (patch) => setForm((f) => ({ ...f, ...patch })),
    toggleClient: (id) => setForm((f) => ({ ...f, accountIds: toggle(f.accountIds, id) })),
    type,
    field,
    rows,
    stats: areaStats(areas, rows),
    chosenAreas,
    body,
    changed,
    diff,
    ...compareBoxes(day, type, chosenAreas, body.accountIds.length),
    targets: moveTargets(program, day.date),
    ...useChange({
      program, day, body, changed, removed: diff.removed.length,
    }),
  };
}
