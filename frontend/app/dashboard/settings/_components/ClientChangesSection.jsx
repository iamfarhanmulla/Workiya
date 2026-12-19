"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import useLoad from "@/hooks/useLoad";
import { useTerminology } from "@/hooks/useTerminology";
import { getErrorMessage } from "@/lib/apiClient";
import {
  DEFAULT_CLIENT_CHANGE_RULES, getClientChangeRules, saveClientChangeRules,
} from "@/lib/clientChanges";
import { SettingsCard } from "./FormBits";
import { AskRules, CheckRules } from "./ClientChangeRows";
import { checkForm, toBody, toForm } from "./clientChangesForm";

function Block({ title, sub, children }) {
  return (
    <div className="wk-dr-block">
      <div className="wk-dr-block-hd">
        <h3 className="wk-dr-block-title">{title}</h3>
        {sub && <span className="wk-card-sub">{sub}</span>}
      </div>
      {children}
    </div>
  );
}

function Actions({ onReset, onSave, saving }) {
  return (
    <div className="wk-actions">
      <button type="button" className="wk-btn wk-btn--secondary" onClick={onReset}>
        Reset to defaults
      </button>
      <button type="button" className="wk-btn wk-btn--primary" disabled={saving} onClick={onSave}>
        <Icon name="save" />
        {saving ? "Saving…" : "Save changes"}
      </button>
    </div>
  );
}

// The loaded form (kept until the rules are loaded again), Save and Reset.
function useRulesForm(load, companyId, notify) {
  const [edit, setEdit] = useState({ source: null, form: null });
  const form = edit.source === load.data && edit.form ? edit.form : load.data && toForm(load.data);
  const setForm = (next) => setEdit({ source: load.data, form: next });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    const problem = checkForm(form);
    if (problem) return notify(problem, "error");
    setSaving(true);
    try {
      await saveClientChangeRules(toBody(form), companyId);
      notify("Client change rules saved.", "success");
      load.reload();
    } catch (err) {
      notify(getErrorMessage(err, "Could not save the rules."), "error");
    } finally {
      setSaving(false);
    }
    return null;
  };
  return {
    form,
    set: (key, value) => setForm({ ...form, [key]: value }),
    saving,
    save,
    reset: () => setForm(toForm(DEFAULT_CLIENT_CHANGE_RULES)),
  };
}

// Settings -> Client changes: how people in the field add, change and remove clients.
// companyId: the company a Super Admin chose (null for a Company Admin).
export default function ClientChangesSection({ companyId, notify }) {
  const { t } = useTerminology(companyId);
  const clients = t("account.plural").toLowerCase();
  const client = t("account.singular").toLowerCase();
  const load = useLoad(
    () => getClientChangeRules(companyId),
    `cc-rules-${companyId || "own"}`,
    "Could not load the rules.",
  );
  const rules = useRulesForm(load, companyId, notify);
  return (
    <SettingsCard
      id="client-changes"
      title={`${t("account.singular")} changes`}
      desc={`How people in the field add, change and remove ${clients}.`}
      action={rules.form && (
        <Actions onReset={rules.reset} onSave={rules.save} saving={rules.saving} />
      )}
    >
      {load.error && (
        <div className="wk-card-bd">
          <LoadError what="the rules" detail="" onRetry={load.reload} />
        </div>
      )}
      {!load.error && !rules.form && <SkeletonRows rows={5} />}
      {rules.form && (
        <>
          <Block title="Requests" sub="Admins' changes and Excel imports always apply directly">
            <AskRules form={rules.form} set={rules.set} words={{ clients }} />
          </Block>
          <Block title="Checks" sub={`Help keep one record per ${client}`}>
            <CheckRules form={rules.form} set={rules.set} />
          </Block>
        </>
      )}
    </SettingsCard>
  );
}
