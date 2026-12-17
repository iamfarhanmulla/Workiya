"use client";

import { useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";
import { readPeopleFile } from "@/lib/peopleSheet";
import { rowProblem } from "@/components/people/takenErrors";

export const CHUNK_ROWS = 25;
export const ACCESS = Object.freeze({ INVITE: "INVITE", PASSWORDS: "PASSWORDS" });

const isManagerRow = (r) => String(r.role).trim().toLowerCase() === "manager";

// Managers first, so employees can report to managers added earlier in the same import.
export function importOrder(rows) {
  return [...rows.filter(isManagerRow), ...rows.filter((r) => !isManagerRow(r))];
}

export function chunk(rows, size = CHUNK_ROWS) {
  return Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => (
    rows.slice(i * size, (i + 1) * size)
  ));
}

function personName(r) {
  return [r.firstName, r.lastName].filter(Boolean).join(" ");
}

// Imports the ready rows batch by batch; progress(done, total) after each one.
async function importRows({
  rows, access, companyId, progress,
}) {
  const results = [];
  const batches = chunk(importOrder(rows));
  await batches.reduce(async (previous, batch) => {
    await previous;
    const res = await api.post("/invites/import", { companyId, access, rows: batch });
    results.push(...res.data.data.results);
    progress(results.length, rows.length);
  }, Promise.resolve());
  return results;
}

// Sends saved invites batch by batch until none are left, the daily limit is reached, or a
// batch sends nothing (for example email is not set up).
async function sendAll(total, progress) {
  let sent = 0;
  let last = { notSent: total, quotaLeft: 1 };
  /* eslint-disable no-await-in-loop -- each batch must finish before the next one */
  while (last.notSent > 0 && last.quotaLeft > 0) {
    const res = await api.post("/invites/send-pending");
    last = res.data.data;
    sent += last.sent;
    progress(sent, total);
    if (last.sent === 0) break;
  }
  /* eslint-enable no-await-in-loop */
  return { sent, notSent: last.notSent, quotaReached: last.quotaLeft === 0 && last.notSent > 0 };
}

function summarizeOutcome(fileRows, checkRows, results) {
  const byRow = new Map(fileRows.map((r) => [r.row, r]));
  const problems = new Map(checkRows.filter((r) => r.status === "problem")
    .map((r) => [r.row, rowProblem(r)]));
  results.filter((r) => rowProblem(r)).forEach((r) => problems.set(r.row, rowProblem(r)));
  const created = results.filter((r) => r.id).map((r) => ({ ...r, source: byRow.get(r.row) }));
  return {
    problems,
    managers: created.filter((c) => isManagerRow(c.source)).length,
    employees: created.filter((c) => !isManagerRow(c.source)).length,
    passwords: created.filter((c) => c.password).map((c) => ({
      name: personName(c.source),
      email: c.source.email,
      role: isManagerRow(c.source) ? "Manager" : "Employee",
      reportsTo: c.source.managerEmail || "",
      password: c.password,
    })),
  };
}

// Adds the ready rows, then (invites, "send now") sends their emails. Returns the outcome.
export async function performImport({
  file, checked, choice, setProgress,
}) {
  const readyRows = new Set(checked.rows.filter((r) => r.status === "ready").map((r) => r.row));
  const rows = file.rows.filter((r) => readyRows.has(r.row));
  const report = (label) => (done, total) => setProgress({ label, done, total });
  report("Adding people")(0, rows.length);
  const results = await importRows({
    rows, access: choice.access, companyId: choice.companyId, progress: report("Adding people"),
  });
  const summary = summarizeOutcome(file.rows, checked.rows, results);
  const created = summary.managers + summary.employees;
  const sending = choice.access === ACCESS.INVITE && choice.sendNow && created > 0
    ? await sendAll(created, report("Sending invites"))
    : null;
  return { ...summary, sending, access: choice.access };
}

// The three steps of "Import people from Excel": upload -> check -> working -> done.
export default function usePeopleImport() {
  const [state, setState] = useState({ step: "upload", error: "", busy: false });
  const [file, setFile] = useState(null);
  const [checked, setChecked] = useState(null);
  const [choice, setChoice] = useState({ access: ACCESS.INVITE, sendNow: true, companyId: "" });
  const [progress, setProgress] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const fail = (err, fallback) => setState((s) => ({
    ...s, busy: false, error: getErrorMessage(err, fallback),
  }));

  async function chooseFile(picked) {
    setState({ step: "upload", error: "", busy: true });
    const read = await readPeopleFile(picked);
    setFile(read.error ? null : { name: picked.name, rows: read.rows });
    setState({ step: "upload", error: read.error, busy: false });
  }

  async function check() {
    setState((s) => ({ ...s, busy: true, error: "" }));
    try {
      const res = await api.post("/invites/import/check", {
        companyId: choice.companyId, rows: file.rows,
      });
      setChecked(res.data.data);
      setState({ step: "check", error: "", busy: false });
    } catch (err) {
      fail(err, "Could not check the file.");
    }
  }

  async function run() {
    setState({ step: "working", error: "", busy: true });
    try {
      setOutcome(await performImport({
        file, checked, choice, setProgress,
      }));
      setState({ step: "done", error: "", busy: false });
    } catch (err) {
      setState({ step: "check", busy: false, error: getErrorMessage(err, "The import stopped.") });
    }
  }

  return {
    ...state,
    file,
    checked,
    choice,
    setChoice: (key) => (value) => setChoice((c) => ({ ...c, [key]: value })),
    progress,
    outcome,
    chooseFile,
    check,
    run,
    back: () => setState({ step: "upload", error: "", busy: false }),
    restart: () => {
      setFile(null);
      setOutcome(null);
      setState({ step: "upload", error: "", busy: false });
    },
  };
}
