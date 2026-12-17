"use client";

import { useState } from "react";
import PersonCell from "@/components/PersonCell";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import useLoad from "@/hooks/useLoad";
import { getErrorMessage } from "@/lib/apiClient";
import { whenLabel } from "@/lib/auditLog";
import { getSessions, revokeOtherSessions, unlockUser } from "@/lib/system";

// A shared card (wk-card + header) holding one shared table (wk-table).
function TableCard({
  id, title, sub, action, head, children,
}) {
  return (
    <section className="wk-card wk-ctl-card" aria-labelledby={id}>
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id={id}>{title}</h2>
          {sub && <p className="wk-card-sub">{sub}</p>}
        </div>
        {action}
      </div>
      {head ? (
        <div className="wk-table-wrap">
          <table className="wk-table">
            <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{children}</tbody>
          </table>
        </div>
      ) : children}
    </section>
  );
}

function Locked({ list, onUnlock, busyId }) {
  const empty = list.length === 0;
  return (
    <TableCard
      id="locked-title"
      title="Locked accounts"
      sub="Too many wrong passwords"
      head={empty ? null : ["Person", "Company", "Wrong passwords", "Locked until", ""]}
    >
      {empty && <EmptyState icon="lock_open" title="Nobody is locked out" />}
      {list.map((p) => (
        <tr key={p.userId}>
          <td><PersonCell name={p.name} sub={p.email} /></td>
          <td>{p.companyName || "—"}</td>
          <td><span className="wk-pill wk-pill--bad">{p.failedCount}</span></td>
          <td className="wk-nowrap">{whenLabel(p.lockedUntil)}</td>
          <td className="col-actions">
            <button
              type="button"
              className="wk-btn wk-btn--secondary wk-btn--sm"
              disabled={busyId === p.userId}
              onClick={() => onUnlock(p)}
            >
              Unlock
            </button>
          </td>
        </tr>
      ))}
    </TableCard>
  );
}

function FailedSignIns({ list }) {
  const empty = list.length === 0;
  return (
    <TableCard
      id="failed-sign-ins-title"
      title="Failed sign-ins"
      sub="Last 7 days, most attempts first"
      head={empty ? null : ["Person", "Company", "Attempts", "Last try", "From IP"]}
    >
      {empty && <EmptyState icon="verified_user" title="No failed sign-ins this week" />}
      {list.map((p) => (
        <tr key={p.userId ?? "unknown"}>
          <td><PersonCell name={p.name} sub={p.email} /></td>
          <td>{p.companyName || "—"}</td>
          <td><span className="wk-pill wk-pill--warn">{p.attempts}</span></td>
          <td className="wk-nowrap">{whenLabel(p.lastAt)}</td>
          <td className="wk-mono wk-muted">{p.lastIp || "—"}</td>
        </tr>
      ))}
    </TableCard>
  );
}

// Your sessions, and signing out every other one.
function Sessions({ list, busy, onSignOutOthers }) {
  const others = list.filter((s) => !s.current).length;
  return (
    <TableCard
      id="sessions-title"
      title="Your sessions"
      sub="Where your Super Admin account is signed in"
      head={["Signed in", "Browser", "IP", ""]}
      action={(
        <button
          type="button"
          className="wk-btn wk-btn--secondary wk-btn--sm"
          disabled={others === 0 || busy}
          onClick={onSignOutOthers}
        >
          Sign out other sessions
        </button>
      )}
    >
      {list.map((s) => (
        <tr key={s.id}>
          <td className="wk-nowrap">{whenLabel(s.signedInAt)}</td>
          <td className="wk-ctl-wrap">{s.userAgent || "—"}</td>
          <td className="wk-mono wk-muted">{s.ip || "—"}</td>
          <td>{s.current && <span className="wk-pill wk-pill--primary">This browser</span>}</td>
        </tr>
      ))}
    </TableCard>
  );
}

// Runs one action, telling how it went, then reloads.
function useAction(notify, reload) {
  const [busyId, setBusyId] = useState(null);
  const run = async (id, work, fail) => {
    setBusyId(id);
    try {
      notify(await work(), "success");
      reload();
    } catch (err) {
      notify(getErrorMessage(err, fail), "error");
    } finally {
      setBusyId(null);
    }
  };
  return { busyId, run };
}

// Sign-in problems (unlock), and the Super Admin's own sessions (sign out the others).
// security: the page's useLoad of /system/security (useSystemData).
export default function SecurityTab({ security, notify }) {
  const sessions = useLoad(getSessions, "sessions", "Could not load your sessions.");
  const action = useAction(notify, () => {
    security.reload();
    sessions.reload();
  });
  if (security.error) {
    return (
      <LoadError what="sign-in problems" detail={` ${security.error}`} onRetry={security.reload} />
    );
  }
  if (!security.data || !sessions.data) return <SkeletonRows rows={5} />;
  const unlock = (p) => action.run(p.userId, async () => {
    await unlockUser(p.userId);
    return `${p.name} can sign in again.`;
  }, "Could not unlock the account.");
  const signOutOthers = () => action.run(
    "sessions",
    async () => (await revokeOtherSessions()).message,
    "Could not sign out the other sessions.",
  );
  return (
    <>
      <Locked list={security.data.lockedAccounts} onUnlock={unlock} busyId={action.busyId} />
      <FailedSignIns list={security.data.failedSignIns} />
      <Sessions
        list={sessions.data}
        busy={action.busyId === "sessions"}
        onSignOutOthers={signOutOthers}
      />
    </>
  );
}
