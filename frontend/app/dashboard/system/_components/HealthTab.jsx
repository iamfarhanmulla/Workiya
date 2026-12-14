"use client";

import { useState } from "react";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import useLoad from "@/hooks/useLoad";
import { getErrorMessage } from "@/lib/apiClient";
import { whenLabel } from "@/lib/auditLog";
import { resendInvite } from "@/lib/platform";
import { HEALTH_STATE, getFailedEmails, getHealth } from "@/lib/system";

function Card({
  icon, title, card, text,
}) {
  const look = HEALTH_STATE[card.state] || HEALTH_STATE.OK;
  return (
    <div className={`wk-card wk-health wk-health--${look.tone}`}>
      <span className="wk-tile-icon" aria-hidden="true">
        <span className="material-symbols-outlined">{icon}</span>
      </span>
      <div>
        <b>{title}</b>
        <span>{text}</span>
      </div>
      <span className="material-symbols-outlined wk-health-state" aria-label={card.state}>
        {look.icon}
      </span>
    </div>
  );
}

function Cards({ health }) {
  const { database, emails, nightly } = health;
  return (
    <div className="wk-kpis">
      <Card icon="dns" title="API" card={health.api} text="Running" />
      <Card
        icon="database"
        title="Database"
        card={database}
        text={database.state === "DOWN" ? "Not answering" : `Answered in ${database.ms} ms`}
      />
      <Card
        icon="mail"
        title="Emails"
        card={emails}
        text={emails.failed24h
          ? `${emails.failed24h} failed in the last 24 h` : "None failed in the last 24 h"}
      />
      <Card
        icon="schedule"
        title="Nightly jobs"
        card={nightly}
        text={nightly.lastRun
          ? `Missed visits ran ${whenLabel(nightly.lastRun)}` : "No run recorded yet"}
      />
    </div>
  );
}

const KIND_LABELS = Object.freeze({ INVITE: "Invite", PASSWORD_RESET: "Password reset" });

function FailedEmails({ list, onResend, busyId }) {
  if (list.length === 0) {
    return <EmptyState icon="mark_email_read" title="No failed emails this week" />;
  }
  return (
    <div className="wk-table-wrap">
      <table className="wk-table">
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Company</th>
            <th scope="col">To</th>
            <th scope="col">Type</th>
            <th scope="col" className="col-actions"><span className="wk-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {list.map((row) => (
            <tr key={row.id}>
              <td className="wk-nowrap">{whenLabel(row.failedAt)}</td>
              <td>{row.companyName || "—"}</td>
              <td>{row.email}</td>
              <td>{KIND_LABELS[row.kind] || row.kind}</td>
              <td className="col-actions">
                {row.kind === "INVITE" && (
                  <button
                    type="button"
                    className="wk-btn wk-btn--secondary wk-btn--sm"
                    disabled={busyId === row.id}
                    onClick={() => onResend(row)}
                  >
                    {busyId === row.id ? "Sending…" : "Resend"}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Health cards and the emails that did not go out this week.
export default function HealthTab({ notify }) {
  const health = useLoad(getHealth, "health", "Could not check the health.");
  const emails = useLoad(getFailedEmails, "emails", "Could not load the failed emails.");
  const [busyId, setBusyId] = useState(null);
  const resend = async (row) => {
    setBusyId(row.id);
    try {
      await resendInvite(row.userId);
      notify(`Invite sent again to ${row.email}.`, "success");
      emails.reload();
      health.reload();
    } catch (err) {
      notify(getErrorMessage(err, "Could not resend the invite."), "error");
    } finally {
      setBusyId(null);
    }
  };
  if (health.error) {
    return <LoadError what="the health" detail={` ${health.error}`} onRetry={health.reload} />;
  }
  if (!health.data) return <SkeletonRows rows={3} tiles />;
  return (
    <>
      <Cards health={health.data} />
      <section className="wk-card" aria-labelledby="failed-emails-title">
        <div className="wk-card-hd">
          <h2 className="wk-card-title" id="failed-emails-title">Emails that failed</h2>
          <span className="wk-card-sub">invites and password resets, last 7 days</span>
        </div>
        {emails.data
          ? <FailedEmails list={emails.data} onResend={resend} busyId={busyId} />
          : <SkeletonRows rows={3} />}
      </section>
    </>
  );
}
