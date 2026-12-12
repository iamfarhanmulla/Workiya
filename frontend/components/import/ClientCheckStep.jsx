"use client";

import { useState } from "react";
import { downloadClientProblems } from "@/lib/clientSheet";

const NONE = "__none";
const SHOWN_ROWS = 100;
const num = (n) => n.toLocaleString("en-IN");
const needsLook = (r) => r.status === "problem" || r.status === "match";

function Summary({ summary, unknowns }) {
  return (
    <div className="wk-import-sum">
      <div className="ok"><b>{num(summary.ready)}</b><span>Ready to import</span></div>
      <div><b>{num(summary.newAreas)}</b><span>New areas to create</span></div>
      <div><b>{num(unknowns.length)}</b><span>Spellings to match</span></div>
      <div className="bad"><b>{num(summary.problems)}</b><span>Rows that need a look</span></div>
    </div>
  );
}

function MatchSelect({ u, matches, setMatch }) {
  let value = "";
  if (u.key in matches) value = matches[u.key] === null ? NONE : String(matches[u.key]);
  const pick = (raw) => {
    if (raw === "") setMatch(u.key, undefined);
    else if (raw === NONE) setMatch(u.key, null);
    else setMatch(u.key, u.kind.startsWith("category:") ? Number(raw) : raw);
  };
  return (
    <select
      className="wk-select"
      aria-label={`What "${u.text}" means`}
      value={value}
      onChange={(e) => pick(e.target.value)}
    >
      <option value="">Choose…</option>
      <option value={NONE}>Leave empty</option>
      {u.choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
    </select>
  );
}

// One line per value the file spells differently from your lists: choose what it means.
function Matches({ unknowns, matches, setMatch }) {
  if (unknowns.length === 0) return null;
  return (
    <>
      <p className="wk-import-q">Match these spellings to your lists</p>
      <div className="wk-import-table">
        <table className="wk-table">
          <thead>
            <tr><th>In the file</th><th>List</th><th className="num">Rows</th><th>Means</th></tr>
          </thead>
          <tbody>
            {unknowns.map((u) => (
              <tr key={u.key}>
                <td className="is-primary">{u.text}</td>
                <td>{u.label}</td>
                <td className="num">{u.count}</td>
                <td><MatchSelect u={u} matches={matches} setMatch={setMatch} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function checkText(r) {
  if (r.problem) return r.problem;
  return r.newArea ? `New area: ${r.newArea.name} (${r.newArea.branchName})` : "Ready";
}

function RowBar({
  filter, setFilter, bad,
}) {
  const choices = [["problems", `Need a look ${bad.length}`], ["new", "New areas"], ["all", "All"]];
  return (
    <div className="wk-import-bar">
      <div className="wk-segmented" role="group" aria-label="Show rows">
        {choices.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {bad.length > 0 && (
        <button
          type="button"
          className="wk-btn wk-btn--ghost wk-btn--sm"
          onClick={() => downloadClientProblems(bad)}
        >
          <span className="material-symbols-outlined" aria-hidden="true">download</span>
          Download rows that need a look
        </button>
      )}
    </div>
  );
}

function RowList({ rows }) {
  const [filter, setFilter] = useState("problems");
  const bad = rows.filter(needsLook);
  const keep = {
    problems: needsLook,
    new: (r) => r.status === "new",
    all: () => true,
  }[filter];
  const shown = rows.filter(keep);
  return (
    <>
      <RowBar filter={filter} setFilter={setFilter} bad={bad} />
      <div className="wk-import-table">
        <table className="wk-table">
          <thead><tr><th>Sheet · row</th><th>Name</th><th>Check</th></tr></thead>
          <tbody>
            {shown.slice(0, SHOWN_ROWS).map((r) => (
              <tr key={`${r.sheet}-${r.row}`} className={needsLook(r) ? "is-bad" : ""}>
                <td className="wk-muted">{`${r.sheet} · ${r.row}`}</td>
                <td>{r.name || "—"}</td>
                <td>{checkText(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length > SHOWN_ROWS && (
        <p className="wk-help">{`Showing ${SHOWN_ROWS} of ${num(shown.length)}.`}</p>
      )}
    </>
  );
}

// Step 2: what will happen, spellings to match, and the rows that will be skipped.
export default function ClientCheckStep({ flow }) {
  const { check } = flow;
  return (
    <>
      <Summary summary={check.summary} unknowns={check.unknowns} />
      <Matches unknowns={check.unknowns} matches={flow.matches} setMatch={flow.setMatch} />
      <RowList rows={check.rows} />
    </>
  );
}
