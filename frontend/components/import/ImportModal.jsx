"use client";

import { useState } from "react";
import Modal from "@/components/Modal";
import FormError from "@/components/FormError";
import Icon from "@/components/Icon";
import ImportUploadStep from "./ImportUploadStep";
import ImportCheckStep from "./ImportCheckStep";
import ImportDoneStep from "./ImportDoneStep";
import usePeopleImport, { ACCESS } from "./usePeopleImport";
import "./import.css";

const STEP_LABELS = ["Upload", "Check", "Done"];
const STEP_INDEX = {
  upload: 0, check: 1, working: 1, done: 2,
};
const HEADERS = {
  upload: ["upload_file", "Import people from Excel", "Add many managers and employees at once."],
  check: ["fact_check", "Check before importing", ""],
  working: ["hourglass_top", "Importing…", "Keep this window open until it finishes."],
  done: ["task_alt", "Import finished", ""],
};

function stepClass(i, current) {
  if (i < current) return "done";
  return i === current ? "on" : "";
}

function Steps({ step }) {
  const current = STEP_INDEX[step];
  return (
    <ol className="wk-import-steps" aria-label="Import steps">
      {STEP_LABELS.map((label, i) => (
        <li key={label} className={stepClass(i, current)}>
          {i > 0 && <span className="line" aria-hidden="true" />}
          <span className="n" aria-hidden="true">{i < current ? "✓" : i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

function Progress({ progress }) {
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  return (
    <div className="wk-import-progress" role="status">
      <p>{progress.label}</p>
      <div className="track"><div className="fill" style={{ width: `${pct}%` }} /></div>
      <small>{`${progress.done} of ${progress.total}`}</small>
    </div>
  );
}

function Button({
  primary, disabled, title, onClick, icon, children,
}) {
  return (
    <button
      type="button"
      className={`wk-btn ${primary ? "wk-btn--primary" : "wk-btn--secondary"}`}
      disabled={disabled}
      title={title}
      onClick={onClick}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

function Footer({
  flow, needsCompany, onClose, canLeave,
}) {
  if (flow.step === "working") return null;
  if (flow.step === "upload") {
    const ready = flow.file && (!needsCompany || flow.choice.companyId);
    return (
      <>
        <Button onClick={onClose}>Cancel</Button>
        <Button primary icon="arrow_forward" disabled={!ready || flow.busy} onClick={flow.check}>
          {flow.busy ? "Checking…" : "Check file"}
        </Button>
      </>
    );
  }
  if (flow.step === "check") {
    const count = flow.checked.summary.ready;
    return (
      <>
        <Button icon="arrow_back" onClick={flow.back}>Back</Button>
        <Button primary icon="group_add" disabled={count === 0} onClick={flow.run}>
          {`Import ${count} ${count === 1 ? "person" : "people"}`}
        </Button>
      </>
    );
  }
  const hint = canLeave ? undefined : "Download the passwords first";
  return (
    <>
      <Button disabled={!canLeave} title={hint} onClick={flow.restart}>Import another file</Button>
      <Button primary icon="group" disabled={!canLeave} title={hint} onClick={onClose}>
        View the list
      </Button>
    </>
  );
}

function StepBody({
  flow, companies, needsCompany, company, onDownloaded,
}) {
  if (flow.step === "upload") {
    return <ImportUploadStep flow={flow} companies={companies} needsCompany={needsCompany} />;
  }
  if (flow.step === "check") return <ImportCheckStep flow={flow} />;
  if (flow.step === "working") return flow.progress ? <Progress progress={flow.progress} /> : null;
  return <ImportDoneStep flow={flow} company={company} onDownloaded={onDownloaded} />;
}

// "Import people from Excel" (admins). onFinished: reload the list behind the dialog.
export default function ImportModal({
  user, companies = [], onClose, onFinished,
}) {
  const flow = usePeopleImport();
  const [downloaded, setDownloaded] = useState(false);
  const needsCompany = user?.roleCode === "SUPER_ADMIN";
  const mustDownload = flow.step === "done" && flow.outcome.access === ACCESS.PASSWORDS
    && flow.outcome.passwords.length > 0 && !downloaded;
  const canLeave = flow.step !== "working" && !mustDownload;
  const [headerIcon, title, sub] = HEADERS[flow.step];
  const company = companies.find((c) => String(c.Id) === String(flow.choice.companyId));
  const close = () => {
    if (!canLeave) return;
    if (flow.step === "done") onFinished();
    onClose();
  };
  return (
    <Modal
      icon={headerIcon}
      labelId="import-title"
      title={title}
      sub={sub || flow.file?.name}
      size="lg"
      onClose={close}
      footer={(
        <Footer flow={flow} needsCompany={needsCompany} onClose={close} canLeave={canLeave} />
      )}
    >
      <Steps step={flow.step} />
      <FormError message={flow.error} />
      <StepBody
        flow={flow}
        companies={companies}
        needsCompany={needsCompany}
        company={{
          name: company?.Name,
          // A company admin has no company list: their own code comes with them.
          code: needsCompany ? company?.Key : user?.companyCode,
        }}
        onDownloaded={() => setDownloaded(true)}
      />
    </Modal>
  );
}
