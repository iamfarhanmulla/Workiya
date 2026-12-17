"use client";

import { useState } from "react";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { getErrorMessage } from "@/lib/apiClient";
import { whenLabel } from "@/lib/auditLog";
import { resendInvite } from "@/lib/platform";
import HealthCards from "./HealthCards";
import NightlyRuns from "./NightlyRuns";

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
              <td>
                <span className="wk-pill wk-pill--plain wk-pill--neutral">
                  {KIND_LABELS[row.kind] || row.kind}
                </span>
              </td>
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

function FailedEmailsCard({ emails, onResend, busyId }) {
  return (
    <section className="wk-card wk-ctl-card" aria-labelledby="failed-emails-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="failed-emails-title">Emails that failed</h2>
          <p className="wk-card-sub">Invites and password resets, last 7 days</p>
        </div>
      </div>
      {emails.data
        ? <FailedEmails list={emails.data} onResend={onResend} busyId={busyId} />
        : <div className="wk-card-bd"><SkeletonRows rows={3} /></div>}
    </section>
  );
}

// Health cards, the emails that did not go out this week and the nightly job's last runs.
// health, emails: useLoad results from the page (useSystemData).
export default function HealthTab({ health, emails, notify }) {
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
      <HealthCards health={health.data} />
      <div className="wk-ctl-split">
        <FailedEmailsCard emails={emails} onResend={resend} busyId={busyId} />
        <NightlyRuns />
      </div>
    </>
  );
}
