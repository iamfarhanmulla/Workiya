"use client";

import { useMemo } from "react";
import Modal from "@/components/Modal";
import FormError from "@/components/FormError";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useCustomFields } from "@/hooks/useCustomFields";
import { useTerminology } from "@/hooks/useTerminology";
import { useCompanyScope } from "@/hooks/companyScope";
import {
  downloadClientProblems, downloadClientTemplate, MAX_CLIENT_ROWS,
} from "@/lib/clientSheet";
import { DropZone, FileIcon } from "./ImportUploadStep";
import ClientCheckStep from "./ClientCheckStep";
import useClientImport from "./useClientImport";
import "./import.css";

const num = (n) => n.toLocaleString("en-IN");
const fieldsForType = (fields, typeId) => fields
  .filter((f) => !f.clientTypeIds?.length || f.clientTypeIds.includes(typeId));

function Rule({ children }) {
  return (
    <li>
      <span className="material-symbols-outlined" aria-hidden="true">check_circle</span>
      {children}
    </li>
  );
}

function UploadStep({
  flow, setup, fields, t,
}) {
  const names = setup.clientTypes.map((c) => c.plural).join(", ");
  const template = () => downloadClientTemplate(
    setup.clientTypes,
    (type) => fieldsForType(fields, type.id),
    t,
  );
  const places = `${t("area.plural").toLowerCase()} and ${t("branch.plural")}`;
  return (
    <>
      <div className="wk-import-file">
        <FileIcon name="table_view" />
        <div className="t">
          <b>WorKiya clients template.xlsx</b>
          <span>{`One sheet each: ${names}. Includes your fields and instructions.`}</span>
        </div>
        <button type="button" className="wk-btn wk-btn--secondary" onClick={template}>
          <span className="material-symbols-outlined" aria-hidden="true">download</span>
          Download template
        </button>
      </div>
      <DropZone
        onFile={flow.choose}
        hint={`.xlsx or .csv · up to ${num(MAX_CLIENT_ROWS)} clients per file`}
      />
      <ul className="wk-import-rules">
        <Rule>Nothing is saved until you check the list on the next step.</Rule>
        <Rule>{`New ${places} in the file are created for you.`}</Rule>
        <Rule>Clients already in WorKiya are skipped, never changed.</Rule>
      </ul>
    </>
  );
}

function Working({ progress }) {
  const p = progress || { label: "Starting…", done: 0, total: 1 };
  const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
  return (
    <div className="wk-import-progress" role="status">
      <p>{p.label}</p>
      <div className="track"><div className="fill" style={{ width: `${pct}%` }} /></div>
      <small>{`${num(p.done)} of ${num(p.total)}`}</small>
    </div>
  );
}

function DoneStep({ result }) {
  const left = [...result.notImported, ...result.skipped];
  return (
    <div className="wk-import-done">
      <span className="material-symbols-outlined" aria-hidden="true">task_alt</span>
      <h3>{`${num(result.imported)} clients imported`}</h3>
      {left.length > 0 && (
        <>
          <p>{`${num(left.length)} rows were not imported.`}</p>
          <button
            type="button"
            className="wk-btn wk-btn--secondary"
            onClick={() => downloadClientProblems(left)}
          >
            <span className="material-symbols-outlined" aria-hidden="true">download</span>
            Download them with the reasons
          </button>
        </>
      )}
    </div>
  );
}

function Footer({ flow, onClose, onDone }) {
  if (flow.step === "working") return null;
  if (flow.step === "done") {
    return (
      <button type="button" className="wk-btn wk-btn--primary" onClick={onDone}>
        View clients
      </button>
    );
  }
  const checking = flow.step === "check";
  const { ready } = flow.check.summary;
  return (
    <>
      <button
        type="button"
        className="wk-btn wk-btn--secondary"
        onClick={checking ? flow.back : onClose}
      >
        {checking ? "Back" : "Cancel"}
      </button>
      {checking && (
        <button
          type="button"
          className="wk-btn wk-btn--primary"
          disabled={ready === 0}
          onClick={flow.start}
        >
          <span className="material-symbols-outlined" aria-hidden="true">upload</span>
          {`Import ${num(ready)} clients`}
        </button>
      )}
    </>
  );
}

const TITLES = {
  upload: ["upload_file", "Import clients from Excel"],
  check: ["fact_check", "Check before importing"],
  working: ["hourglass_top", "Importing…"],
  done: ["task_alt", "Import finished"],
};

function StepBody({
  flow, setup, fields, t,
}) {
  if (flow.step === "upload") {
    return <UploadStep flow={flow} setup={setup} fields={fields} t={t} />;
  }
  if (flow.step === "check") return <ClientCheckStep flow={flow} />;
  if (flow.step === "working") return <Working progress={flow.progress} />;
  return <DoneStep result={flow.result} />;
}

// Import doctors / chemists / stockists (any client types) from one Excel file.
export default function ClientImportModal({ onClose, onDone }) {
  const setup = useCompanySetup();
  const { t } = useTerminology();
  const { fields } = useCustomFields("ACCOUNT", null);
  const all = useMemo(() => fields || [], [fields]);
  const companyId = useCompanyScope();
  const flow = useClientImport({
    setup, fields: all, t, companyId,
  });
  const [icon, title] = TITLES[flow.step];
  const sub = flow.file
    ? `${flow.file.name} · ${num(flow.check.summary.total)} rows`
    : "Many clients at once";
  return (
    <Modal
      icon={icon}
      labelId="client-import-title"
      title={title}
      sub={sub}
      size="lg"
      onClose={flow.step === "working" ? () => {} : onClose}
      footer={<Footer flow={flow} onClose={onClose} onDone={onDone} />}
    >
      <FormError message={flow.error} />
      <StepBody flow={flow} setup={setup} fields={all} t={t} />
    </Modal>
  );
}
