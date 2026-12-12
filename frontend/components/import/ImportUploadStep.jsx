"use client";

import { useState } from "react";
import { SelectField } from "@/components/FormFields";
import { MAX_ROWS, downloadTemplate } from "@/lib/peopleSheet";

const ACCEPT = [
  ".xlsx",
  ".csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
].join(",");

const RULES = [
  "Nothing is saved until you check the list on the next step.",
  "Managers in the file are added first, so employees can report to them by \"Manager email\".",
  "Leave \"Manager email\" empty for someone who reports directly to you.",
];

export function FileIcon({ name }) {
  return (
    <span className="ic">
      <span className="material-symbols-outlined" aria-hidden="true">{name}</span>
    </span>
  );
}

// The file drop area; hint: the line under it (file kinds and size).
export function DropZone({ onFile, busy, hint }) {
  const [over, setOver] = useState(false);
  const take = (files) => {
    if (files && files[0]) onFile(files[0]);
  };
  return (
    <label
      className={`wk-import-drop${over ? " is-over" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
    >
      <span className="material-symbols-outlined big" aria-hidden="true">cloud_upload</span>
      <b>{busy ? "Reading the file…" : "Drop your filled file here, or choose a file"}</b>
      <span className="hint">{hint ?? `.xlsx or .csv · up to ${MAX_ROWS} people per file`}</span>
      <input
        type="file"
        aria-label="Choose a file"
        accept={ACCEPT}
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
    </label>
  );
}

function ChosenFile({ file }) {
  const count = file.rows.length;
  return (
    <div className="wk-import-file">
      <FileIcon name="description" />
      <div className="t">
        <b>{file.name}</b>
        <span>{`${count} ${count === 1 ? "person" : "people"} found`}</span>
      </div>
    </div>
  );
}

function TemplateCard() {
  return (
    <div className="wk-import-file">
      <FileIcon name="table_view" />
      <div className="t">
        <b>WorKiya people template.xlsx</b>
        <span>Columns: First name, Last name, Email, Phone, Role, Manager email.</span>
      </div>
      <button type="button" className="wk-btn wk-btn--secondary" onClick={downloadTemplate}>
        <span className="material-symbols-outlined" aria-hidden="true">download</span>
        Download template
      </button>
    </div>
  );
}

// Step 1: download the template, choose the company (super admin) and the filled file.
export default function ImportUploadStep({ flow, companies, needsCompany }) {
  return (
    <>
      <TemplateCard />
      {needsCompany && (
        <SelectField
          id="import-company"
          label="Company"
          required
          placeholder="Select company…"
          options={companies.map((c) => ({ value: c.Id, label: c.Name }))}
          value={flow.choice.companyId}
          onChange={flow.setChoice("companyId")}
        />
      )}
      {flow.file && <ChosenFile file={flow.file} />}
      <DropZone onFile={flow.chooseFile} busy={flow.busy} />
      <ul className="wk-import-rules">
        {RULES.map((rule) => (
          <li key={rule}>
            <span className="material-symbols-outlined" aria-hidden="true">check_circle</span>
            {rule}
          </li>
        ))}
      </ul>
    </>
  );
}
