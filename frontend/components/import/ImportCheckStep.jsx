"use client";

import { useState } from "react";
import { downloadProblems } from "@/lib/peopleSheet";
import Icon from "@/components/Icon";
import { rowProblem } from "@/components/people/takenErrors";
import { ACCESS } from "./usePeopleImport";

const VIEWS = [["all", "All"], ["problem", "Problems"], ["ready", "Ready"]];
const PASSWORDS_TEXT = "No emails. Each person gets a different password that you share "
  + "yourself. They must change it at first sign-in.";

function Summary({ summary }) {
  const tiles = [
    ["ok", summary.ready, "Ready to import"],
    ["", `${summary.managers} + ${summary.employees}`, "Managers + employees"],
    ["bad", summary.problems, "Rows with problems (skipped)"],
    ["", summary.total, "Rows in the file"],
  ];
  return (
    <div className="wk-import-sum">
      {tiles.map(([tone, value, label]) => (
        <div key={label} className={tone}><b>{value}</b><span>{label}</span></div>
      ))}
    </div>
  );
}

function CheckCell({ result }) {
  const ready = result.status === "ready";
  return (
    <span className={ready ? "wk-import-ok" : "wk-import-problem"}>
      <Icon name={ready ? "check_circle" : "error"} size={16} />
      {ready ? "Ready" : rowProblem(result)}
    </span>
  );
}

function RowsTable({ rows, results }) {
  const byRow = new Map(rows.map((r) => [r.row, r]));
  return (
    <div className="wk-import-table">
      <table className="wk-table">
        <thead>
          <tr>
            <th scope="col">Row</th>
            <th scope="col">Name</th>
            <th scope="col">Email</th>
            <th scope="col">Role</th>
            <th scope="col">Reports to</th>
            <th scope="col">Check</th>
          </tr>
        </thead>
        <tbody>
          {results.map((result) => {
            const r = byRow.get(result.row) || {};
            return (
              <tr key={result.row} className={result.status === "problem" ? "is-bad" : ""}>
                <td>{result.row}</td>
                <td>{[r.firstName, r.lastName].filter(Boolean).join(" ") || "—"}</td>
                <td className={result.errorCode === "EMAIL_TAKEN" ? "wk-import-taken" : undefined}>
                  {r.email || "—"}
                </td>
                <td>{r.role || "—"}</td>
                <td>{r.managerEmail || "—"}</td>
                <td><CheckCell result={result} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function AccessOption({
  value, choice, onPick, icon, title, text, children,
}) {
  const on = choice.access === value;
  return (
    <div className={`wk-import-opt${on ? " is-on" : ""}`}>
      <label className="top">
        <input type="radio" name="import-access" checked={on} onChange={() => onPick(value)} />
        <Icon name={icon} />
        <span><b>{title}</b><small>{text}</small></span>
      </label>
      {on && children}
    </div>
  );
}

function SendWhen({ choice, setChoice }) {
  const pick = (sendNow) => () => setChoice("sendNow")(sendNow);
  return (
    <div className="wk-import-sub">
      <label>
        <input type="radio" name="import-send" checked={choice.sendNow} onChange={pick(true)} />
        Send now (up to today&apos;s email limit)
      </label>
      <label>
        <input type="radio" name="import-send" checked={!choice.sendNow} onChange={pick(false)} />
        Save now, send later from the list
      </label>
    </div>
  );
}

function AccessChoice({ flow, count }) {
  const { choice, setChoice } = flow;
  const pick = setChoice("access");
  return (
    <>
      <p className="wk-import-q">{`How should these ${count} people get access?`}</p>
      <div className="wk-import-access">
        <AccessOption
          value={ACCESS.INVITE}
          choice={choice}
          onPick={pick}
          icon="forward_to_inbox"
          title="Send invite emails"
          text="Each person gets an email and sets their own password."
        >
          <SendWhen choice={choice} setChoice={setChoice} />
        </AccessOption>
        <AccessOption
          value={ACCESS.PASSWORDS}
          choice={choice}
          onPick={pick}
          icon="key"
          title="Give temporary passwords"
          text={PASSWORDS_TEXT}
        >
          <div className="wk-import-sub">You download the passwords once, on the next step.</div>
        </AccessOption>
      </div>
    </>
  );
}

function ViewSwitch({ view, setView, counts }) {
  return (
    <div className="wk-seg" role="group" aria-label="Show rows">
      {VIEWS.map(([key, label]) => (
        <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}>
          {`${label} ${counts[key]}`}
        </button>
      ))}
    </div>
  );
}

// Step 2: every row checked; choose how the ready people get access.
export default function ImportCheckStep({ flow }) {
  const [view, setView] = useState("all");
  const { checked, file } = flow;
  const shown = checked.rows.filter((r) => view === "all" || r.status === view);
  const problems = new Map(checked.rows.filter((r) => r.status === "problem")
    .map((r) => [r.row, rowProblem(r)]));
  const counts = { all: checked.rows.length, problem: problems.size, ready: checked.summary.ready };
  return (
    <>
      <Summary summary={checked.summary} />
      <div className="wk-import-bar">
        <ViewSwitch view={view} setView={setView} counts={counts} />
        {problems.size > 0 && (
          <button
            type="button"
            className="wk-btn wk-btn--ghost wk-btn--sm"
            onClick={() => downloadProblems(file.rows, problems)}
          >
            <Icon name="download" />
            Download problem rows
          </button>
        )}
      </div>
      <RowsTable rows={file.rows} results={shown} />
      {checked.summary.ready > 0 && <AccessChoice flow={flow} count={checked.summary.ready} />}
    </>
  );
}
