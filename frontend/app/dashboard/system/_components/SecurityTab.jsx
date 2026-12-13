"use client";

import { useState } from "react";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import useLoad from "@/hooks/useLoad";
import { getErrorMessage } from "@/lib/apiClient";
import { whenLabel } from "@/lib/auditLog";
import {
  getSecurity, getSessions, revokeOtherSessions, unlockUser,
} from "@/lib/system";

function Card({
  title, sub, action, children,
}) {
  return (
    <section className="wk-card" aria-label={title}>
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title">{title}</h2>
          {sub && <span className="wk-card-sub">{sub}</span>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Table({ head, rows }) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table">
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
  );
}

function Locked({ list, onUnlock, busyId }) {
  if (list.length === 0) return <EmptyState icon="lock_open" title="Nobody is locked out" />;
  return (
    <Table
      head={["Person", "Company", "Wrong passwords", "Locked until", ""]}
      rows={list.map((p) => (
        <tr key={p.userId}>
          <td><b>{p.name}</b><div className="wk-muted">{p.email}</div></td>
          <td>{p.companyName || "—"}</td>
          <td>{p.failedCount}</td>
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
    />
  );
}

function FailedSignIns({ list }) {
  if (list.length === 0) {
    return <EmptyState icon="verified_user" title="No failed sign-ins this week" />;
  }
  return (
    <Table
      head={["Person", "Company", "Attempts", "Last try", "From IP"]}
      rows={list.map((p) => (
        <tr key={p.userId ?? "unknown"}>
          <td><b>{p.name}</b>{p.email && <div className="wk-muted">{p.email}</div>}</td>
          <td>{p.companyName || "—"}</td>
          <td>{p.attempts}</td>
          <td className="wk-nowrap">{whenLabel(p.lastAt)}</td>
          <td className="wk-muted">{p.lastIp || "—"}</td>
        </tr>
      ))}
    />
  );
}

function Sessions({ list }) {
  return (
    <Table
      head={["Signed in", "Browser", "IP", ""]}
      rows={list.map((s) => (
        <tr key={s.id}>
          <td className="wk-nowrap">{whenLabel(s.signedInAt)}</td>
          <td className="wk-audit-details">{s.userAgent || "—"}</td>
          <td className="wk-muted">{s.ip || "—"}</td>
          <td>{s.current && <span className="wk-pill wk-pill--primary">This browser</span>}</td>
        </tr>
      ))}
    />
  );
}

// Your sessions, and signing out every other one.
function SessionsCard({ list, busy, onSignOutOthers }) {
  const others = list.filter((s) => !s.current).length;
  return (
    <Card
      title="Your sessions"
      sub="where your Super Admin account is signed in"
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
      <Sessions list={list} />
    </Card>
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
export default function SecurityTab({ notify }) {
  const security = useLoad(getSecurity, "security", "Could not load sign-in problems.");
  const sessions = useLoad(getSessions, "sessions", "Could not load your sessions.");
  const action = useAction(notify, () => {
    security.reload();
    sessions.reload();
  });
  if (security.error) {
    return (
      <LoadError
        what="sign-in problems"
        detail={` ${security.error}`}
        onRetry={security.reload}
      />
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
      <Card title="Locked accounts" sub="too many wrong passwords">
        <Locked list={security.data.lockedAccounts} onUnlock={unlock} busyId={action.busyId} />
      </Card>
      <Card title="Failed sign-ins" sub="last 7 days, most attempts first">
        <FailedSignIns list={security.data.failedSignIns} />
      </Card>
      <SessionsCard
        list={sessions.data}
        busy={action.busyId === "sessions"}
        onSignOutOthers={signOutOthers}
      />
    </>
  );
}
