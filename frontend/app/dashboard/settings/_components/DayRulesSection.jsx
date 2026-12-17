"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import useLoad from "@/hooks/useLoad";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { getErrorMessage } from "@/lib/apiClient";
import { getDayRules, saveDayRules } from "@/lib/workDays";
import { SettingsCard } from "./FormBits";
import DayTypesTable from "./DayTypesTable";
import TravelModesChips from "./TravelModesChips";
import { LocationRules, SendingRules, WorkingDayRules } from "./DayRuleRows";
import {
  DEFAULT_RULES, checkForm, rulesToForm, toBody, toForm,
} from "./dayRulesForm";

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

function RulesForm({ form, setForm }) {
  const setRule = (key, value) => setForm((f) => ({ ...f, rules: { ...f.rules, [key]: value } }));
  const setList = (key) => (rows) => setForm((f) => ({ ...f, [key]: rows }));
  return (
    <>
      <Block title="Day types" sub="What a rep can choose when starting the day">
        <DayTypesTable rows={form.dayTypes} setRows={setList("dayTypes")} />
      </Block>
      <Block title="Travel modes">
        <TravelModesChips modes={form.travelModes} setModes={setList("travelModes")} />
      </Block>
      <Block title="Working day"><WorkingDayRules rules={form.rules} set={setRule} /></Block>
      <Block title="Sending and review"><SendingRules rules={form.rules} set={setRule} /></Block>
      <Block title="Location"><LocationRules rules={form.rules} set={setRule} /></Block>
      <p className="wk-card-bd wk-help">
        Names like &quot;Daily report&quot; can be renamed in Labels, for example to
        &quot;DCR&quot;.
      </p>
    </>
  );
}

// The loaded form (kept until the company's rules are loaded again) and Save.
function useRulesForm(load, companyId, notify) {
  const [edit, setEdit] = useState({ source: null, form: null });
  const form = edit.source === load.data && edit.form ? edit.form : load.data && toForm(load.data);
  const setForm = (update) => setEdit({
    source: load.data, form: typeof update === "function" ? update(form) : update,
  });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    const problem = checkForm(form);
    if (problem) return notify(problem, "error");
    setSaving(true);
    try {
      await saveDayRules(toBody(form), companyId);
      notify("Daily report rules saved.", "success");
      load.reload();
    } catch (err) {
      notify(getErrorMessage(err, "Could not save the rules."), "error");
    } finally {
      setSaving(false);
    }
    return null;
  };
  const reset = () => setForm({ ...form, rules: rulesToForm(DEFAULT_RULES) });
  return {
    form, setForm, saving, save, reset,
  };
}

// Settings -> Daily reports & attendance (only when the company has the module).
export default function DayRulesSection({ companyId, notify }) {
  const { modules } = useCompanySetup(companyId);
  const on = (modules || []).includes("DAILY_REPORTS");
  const load = useLoad(() => (on ? getDayRules(companyId) : Promise.resolve(null)), on ? "on" : "");
  const rules = useRulesForm(load, companyId, notify);
  if (!on) return null;
  return (
    <SettingsCard
      id="day-rules"
      title="Daily reports & attendance"
      desc="The defaults fit most field teams; change only what your company does differently."
      action={rules.form && (
        <Actions onReset={rules.reset} onSave={rules.save} saving={rules.saving} />
      )}
    >
      {load.error && (
        <div className="wk-card-bd">
          <LoadError what="the rules" detail="" onRetry={load.reload} />
        </div>
      )}
      {!load.error && !rules.form && <SkeletonRows rows={6} />}
      {rules.form && <RulesForm form={rules.form} setForm={rules.setForm} />}
    </SettingsCard>
  );
}
