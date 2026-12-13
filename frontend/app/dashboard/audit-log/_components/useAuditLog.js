"use client";

import {
  useCallback, useEffect, useMemo, useState,
} from "react";
import { api, getErrorMessage } from "@/lib/apiClient";
import {
  downloadAuditCsv, getAuditEvents, listAuditLog, toQuery,
} from "@/lib/auditLog";

const SEARCH_DELAY_MS = 300;

// The search box waits for a pause in typing before asking the server.
function useDebounced(value) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

// The companies and event groups for the filter dropdowns, loaded once.
function useFilterChoices() {
  const [choices, setChoices] = useState({ companies: [], categories: [] });
  useEffect(() => {
    let active = true;
    Promise.all([api.get("/companies"), getAuditEvents()])
      .then(([companies, categories]) => active && setChoices({
        companies: companies.data?.data || [], categories,
      }))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return choices;
}

// Export CSV for the current filters.
function useExport(query, notify) {
  const [exporting, setExporting] = useState(false);
  const exportCsv = useCallback(async () => {
    setExporting(true);
    try {
      await downloadAuditCsv(query);
      notify("Audit log exported.", "success");
    } catch (err) {
      notify(getErrorMessage(err, "Could not export the audit log."), "error");
    } finally {
      setExporting(false);
    }
  }, [query, notify]);
  return { exportCsv, exporting };
}

// filters: { search, companyId, event, range }; any change goes back to page 1.
export default function useAuditLog(notify) {
  const [filters, setFilters] = useState({
    search: "", companyId: "", event: "", range: "7d",
  });
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({ key: null, data: null, error: "" });
  const search = useDebounced(filters.search);
  const query = useMemo(() => toQuery({ ...filters, search }, page), [filters, search, page]);
  const key = `${JSON.stringify(query)}:${version}`;

  useEffect(() => {
    let active = true;
    listAuditLog(query)
      .then((data) => active && setResult({ key, data, error: "" }))
      .catch((err) => active && setResult({
        key, data: null, error: getErrorMessage(err, "Could not load the audit log."),
      }));
    return () => {
      active = false;
    };
  }, [query, key]);

  const current = result.key === key ? result : null;
  return {
    filters,
    setFilter: (name) => (value) => {
      setFilters((f) => ({ ...f, [name]: value }));
      setPage(1);
    },
    page,
    setPage,
    choices: useFilterChoices(),
    data: current?.data ?? null,
    error: current?.error ?? "",
    loading: current === null,
    reload: useCallback(() => setVersion((v) => v + 1), []),
    ...useExport(query, notify),
  };
}
