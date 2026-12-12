"use client";

import { useEffect, useMemo, useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";
import { listAreas } from "@/lib/companySetup";
import {
  baseColumns, collectRows, fieldColumns, norm, readClientWorkbook,
} from "@/lib/clientSheet";
import checkClientRows from "@/lib/clientRows";

export const CLIENT_BATCH = 500;

const fieldsForType = (fields, typeId) => fields
  .filter((f) => !f.clientTypeIds?.length || f.clientTypeIds.includes(typeId));

const chunk = (list, size) => Array.from(
  { length: Math.ceil(list.length / size) },
  (_, i) => list.slice(i * size, (i + 1) * size),
);

const areaKey = (a) => `${norm(a.branchName)}|${norm(a.name)}`;

// Creates the missing HQs and areas, then imports the ready rows batch by batch.
// onProgress({ label, done, total }); companyId: the company a SUPER_ADMIN imports into.
// Returns { imported, skipped: [{ sheet, row, name, problem }] }.
export async function runClientImport(ready, newAreas, onProgress, companyId = null) {
  const into = companyId ? { companyId } : {};
  const areaIds = new Map();
  const areaBatches = chunk(newAreas, CLIENT_BATCH);
  for (let i = 0; i < areaBatches.length; i += 1) {
    onProgress({ label: "Creating areas…", done: i * CLIENT_BATCH, total: newAreas.length });
    // eslint-disable-next-line no-await-in-loop -- one batch at a time
    const res = await api.post("/accounts/import/areas", { ...into, areas: areaBatches[i] });
    res.data.data.forEach((a) => areaIds.set(areaKey(a), a.id));
  }
  const rows = ready.map((r, i) => ({
    ...r.payload,
    row: i + 1,
    areaId: r.payload.areaId ?? (r.newArea ? areaIds.get(areaKey(r.newArea)) : null),
  }));
  const skipped = [];
  let imported = 0;
  const batches = chunk(rows, CLIENT_BATCH);
  for (let i = 0; i < batches.length; i += 1) {
    onProgress({ label: "Importing clients…", done: i * CLIENT_BATCH, total: rows.length });
    // eslint-disable-next-line no-await-in-loop -- one batch at a time
    const res = await api.post("/accounts/import", { ...into, rows: batches[i] });
    imported += res.data.data.imported;
    res.data.data.skipped.forEach((s) => {
      const source = ready[s.row - 1];
      skipped.push({
        sheet: source.sheet, row: source.row, name: source.name, problem: s.problem,
      });
    });
  }
  onProgress({ label: "Done", done: rows.length, total: rows.length });
  return { imported, skipped };
}

function useAreas(companyId) {
  const [areas, setAreas] = useState([]);
  useEffect(() => {
    let active = true;
    listAreas(null, companyId).then((list) => active && setAreas(list)).catch(() => {});
    return () => {
      active = false;
    };
  }, [companyId]);
  return areas;
}

// The import dialog's state. setup: useCompanySetup(); fields: ACCOUNT custom fields;
// companyId: the company a SUPER_ADMIN imports into (null for other roles).
export default function useClientImport({
  setup, fields, t, companyId = null,
}) {
  const areas = useAreas(companyId);
  const [step, setStep] = useState("upload");
  const [file, setFile] = useState(null);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [matches, setMatches] = useState({});
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const { clientTypes } = setup;
  const { territory } = setup.features;
  const areaWord = t("area.singular");
  const branchWord = t("branch.singular");
  const ref = useMemo(() => ({
    types: clientTypes,
    areas,
    territory,
    labels: { area: areaWord, branch: branchWord },
    fieldsOf: (typeId) => fieldsForType(fields, typeId),
  }), [clientTypes, areas, territory, fields, areaWord, branchWord]);
  const check = useMemo(() => checkClientRows(rows, ref, matches), [rows, ref, matches]);

  const columnsOf = (type) => [
    ...baseColumns(t), ...fieldColumns(type ? fieldsForType(fields, type.id) : fields),
  ];
  const choose = async (picked) => {
    setError("");
    const book = await readClientWorkbook(picked);
    const collected = book.error ? book : collectRows(book.sheets, setup.clientTypes, columnsOf);
    if (collected.error) {
      setError(collected.error);
      return;
    }
    setFile(picked);
    setRows(collected.rows);
    setStep("check");
  };
  const start = async () => {
    setStep("working");
    const ready = check.rows.filter((r) => r.status === "ready" || r.status === "new");
    try {
      const done = await runClientImport(ready, check.newAreas, setProgress, companyId);
      const notImported = check.rows.filter((r) => r.status === "problem" || r.status === "match");
      setResult({ ...done, notImported });
      setStep("done");
    } catch (err) {
      setError(getErrorMessage(err, "The import stopped. Clients saved so far are kept."));
      setStep("check");
    }
  };
  return {
    step,
    file,
    error,
    check,
    matches,
    progress,
    result,
    choose,
    start,
    // value: the chosen option / category id, null = leave empty, undefined = not chosen yet.
    setMatch: (key, value) => setMatches((m) => {
      const next = { ...m };
      if (value === undefined) delete next[key];
      else next[key] = value;
      return next;
    }),
    back: () => setStep("upload"),
  };
}
