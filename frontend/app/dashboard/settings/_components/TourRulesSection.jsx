"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import useLoad from "@/hooks/useLoad";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useTerminology } from "@/hooks/useTerminology";
import { getErrorMessage } from "@/lib/apiClient";
import { getDayRules } from "@/lib/workDays";
import { tourWords } from "@/lib/tourPrograms";
import {
  DEFAULT_TOUR_RULES, getTourRules, inSentence, saveTourRules,
} from "@/lib/tourReview";
import { SettingsCard } from "./FormBits";
import {
  TourCheckRules, TourLimitRules, TourPlanMore, TourPlanRules,
} from "./TourRuleRows";
import TourDayTypes from "./TourDayTypes";
import TopCategoriesModal from "./TopCategoriesModal";
import {
  checkForm, rulesToForm, toBody, toForm,
} from "./tourRulesForm";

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

// The company's words, ready for sentences ("visits", "beats", "monthly plan", "DCRs").
function useWords(companyId) {
  const { t } = useTerminology(companyId);
  const raw = (key, fallback) => {
    const value = t(key);
    return value && value !== key ? value : fallback;
  };
  const word = (key, fallback) => inSentence(raw(key, fallback));
  const tour = tourWords(t);
  return {
    activity: word("activity.singular", "Visit"),
    activities: word("activity.plural", "Visits"),
    areas: word("area.plural", "Areas"),
    areasTitle: raw("area.plural", "Areas"),
    client: word("account.singular", "Client"),
    clients: word("account.plural", "Clients"),
    dailyReport: word("dailyReport.singular", "Daily report"),
    dailyReports: word("dailyReport.plural", "Daily reports"),
    singular: inSentence(tour.singular),
    plural: tour.plural,
  };
}

// The loaded form (kept until the rules are loaded again) and Save.
function useRulesForm(load, companyId, notify, plural) {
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
      await saveTourRules(toBody(form), companyId);
      notify(`${plural} rules saved.`, "success");
      load.reload();
    } catch (err) {
      notify(getErrorMessage(err, "Could not save the rules."), "error");
    } finally {
      setSaving(false);
    }
    return null;
  };
  const reset = () => setForm({ ...form, rules: rulesToForm(DEFAULT_TOUR_RULES) });
  return {
    form, setForm, saving, save, reset,
  };
}

function RulesForm({
  form, setForm, words, dayRules, dailyOn,
}) {
  const [picking, setPicking] = useState(false);
  const set = (key, value) => setForm((f) => ({ ...f, rules: { ...f.rules, [key]: value } }));
  return (
    <>
      <p className="wk-card-bd wk-help wk-tpr-note">
        {`${words.plural} are on for this company. The module is turned on or off in the`
          + " company's plan (Modules), not here."}
      </p>
      <Block title={words.plural} sub="How each person plans their month and who approves it">
        <TourPlanRules rules={form.rules} set={set} />
        <TourPlanMore
          rules={form.rules}
          set={set}
          activityTypes={form.activityTypes}
          words={words}
        />
      </Block>
      <Block title="Warnings" sub="Shown while planning and reviewing; they never stop sending">
        <TourLimitRules rules={form.rules} set={set} words={words} />
        <TourCheckRules
          rules={form.rules}
          set={set}
          categories={form.categories}
          words={words}
          onEditTop={() => setPicking(true)}
        />
      </Block>
      <TourDayTypes data={dayRules.data} failed={Boolean(dayRules.error)} editable={dailyOn} />
      {picking && (
        <TopCategoriesModal
          ids={form.rules.topCategoryIds}
          categories={form.categories}
          onClose={() => setPicking(false)}
          onSave={(ids) => {
            set("topCategoryIds", ids);
            setPicking(false);
          }}
        />
      )}
    </>
  );
}

// Settings -> Monthly plans (only when the company has the TOUR_PROGRAMS module).
export default function TourRulesSection({ companyId, notify }) {
  const { modules } = useCompanySetup(companyId);
  const on = (modules || []).includes("TOUR_PROGRAMS");
  const dailyOn = (modules || []).includes("DAILY_REPORTS");
  const words = useWords(companyId);
  const key = String(companyId || "own");
  const load = useLoad(() => (on ? getTourRules(companyId) : Promise.resolve(null)), on ? key : "");
  const dayRules = useLoad(
    () => (on && dailyOn ? getDayRules(companyId) : Promise.resolve(null)),
    on && dailyOn ? key : "",
  );
  const rules = useRulesForm(load, companyId, notify, words.plural);
  if (!on) return null;
  return (
    <SettingsCard
      id="tour-rules"
      title={words.plural}
      desc={`A ${words.singular} of where each person will work and whom they will visit, approved`
        + " by their manager."}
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
      {rules.form && (
        <RulesForm
          form={rules.form}
          setForm={rules.setForm}
          words={words}
          dayRules={dayRules}
          dailyOn={dailyOn}
        />
      )}
    </SettingsCard>
  );
}
