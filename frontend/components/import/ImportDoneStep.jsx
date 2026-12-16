"use client";

import { downloadPasswords, downloadProblems } from "@/lib/peopleSheet";
import { FileIcon } from "./ImportUploadStep";
import { ACCESS } from "./usePeopleImport";

function ResultLine({
  icon, tone, label, children,
}) {
  return (
    <div>
      <span>
        <span className="material-symbols-outlined" aria-hidden="true" style={{ color: tone }}>
          {icon}
        </span>
        {label}
      </span>
      {children}
    </div>
  );
}

// [icon, label, value] for the "Invite emails" line, or null in passwords mode.
export function sendingLine(outcome) {
  const { sending } = outcome;
  if (outcome.access !== ACCESS.INVITE) return null;
  if (!sending) return ["schedule_send", "Invites saved, not sent yet", "Send them from the list"];
  if (sending.notSent === 0) return ["mark_email_read", "Invite emails sent", String(sending.sent)];
  const why = sending.quotaReached ? "daily email limit reached" : "email could not be sent";
  const counts = `${sending.sent}, ${sending.notSent} waiting`;
  return ["schedule_send", `Invite emails sent (${why})`, counts];
}

function PasswordsCard({ outcome, companyName, onDownloaded }) {
  const count = outcome.passwords.length;
  async function download() {
    await downloadPasswords(outcome.passwords, companyName);
    onDownloaded();
  }
  return (
    <>
      <div className="wk-import-file is-key">
        <FileIcon name="key" />
        <div className="t">
          <b>Temporary passwords.xlsx</b>
          <span>{`Name, email, role and temporary password for all ${count} people.`}</span>
        </div>
        <button type="button" className="wk-btn wk-btn--primary" onClick={download}>
          <span className="material-symbols-outlined" aria-hidden="true">download</span>
          Download passwords
        </button>
      </div>
      <div className="wk-banner wk-banner--warning">
        <span className="material-symbols-outlined" aria-hidden="true">warning</span>
        <span>
          <b>You can download this file only now.</b>
          {" WorKiya keeps only scrambled passwords and can't show them again. "}
          {"Share them privately and delete the file afterwards. "}
          Lost one? Use Edit → New password for that person.
        </span>
      </div>
    </>
  );
}

function SkippedLine({ count, onDownload }) {
  return (
    <ResultLine icon="block" tone="var(--color-danger, #B42318)" label="Rows skipped (problems)">
      <span>
        <b>{count}</b>
        {count > 0 && (
          <button type="button" className="wk-btn wk-btn--ghost wk-btn--sm" onClick={onDownload}>
            <span className="material-symbols-outlined" aria-hidden="true">download</span>
            Download
          </button>
        )}
      </span>
    </ResultLine>
  );
}

// Step 3: what happened, the passwords file (passwords mode) and the skipped rows.
export default function ImportDoneStep({ flow, companyName, onDownloaded }) {
  const { outcome, file } = flow;
  const added = outcome.managers + outcome.employees;
  const sending = sendingLine(outcome);
  const passwords = outcome.access === ACCESS.PASSWORDS;
  return (
    <>
      <div className="wk-import-hero">
        <span className="material-symbols-outlined" aria-hidden="true">check_circle</span>
        <h3>{`${added} ${added === 1 ? "person" : "people"} added`}</h3>
        <p>
          {passwords
            ? "No emails were sent. Share each person's temporary password with them yourself."
            : "They show as \"Invited\" in the list until they accept."}
        </p>
      </div>
      {passwords && added > 0 && (
        <PasswordsCard outcome={outcome} companyName={companyName} onDownloaded={onDownloaded} />
      )}
      <div className="wk-import-res">
        <ResultLine icon="group_add" tone="var(--color-success)" label="Managers + employees added">
          <b>{`${outcome.managers} + ${outcome.employees}`}</b>
        </ResultLine>
        {sending && (
          <ResultLine icon={sending[0]} tone="var(--color-primary-text)" label={sending[1]}>
            <b>{sending[2]}</b>
          </ResultLine>
        )}
        <SkippedLine
          count={outcome.problems.size}
          onDownload={() => downloadProblems(file.rows, outcome.problems)}
        />
      </div>
    </>
  );
}
