"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import useLoad from "@/hooks/useLoad";
import { useTerminology } from "@/hooks/useTerminology";
import { getErrorMessage } from "@/lib/apiClient";
import { getClientChangeRules, saveClientChangeRules } from "@/lib/clientChanges";
import {
  DEFAULT_FAR_VISIT_METERS, DEFAULT_LOCATION_RULES, metresText,
} from "@/lib/clientLocations";
import { getDayRules } from "@/lib/workDays";
import { SettingsCard } from "./FormBits";
import { NumberBox, RuleRow, Toggle } from "./DayRuleRows";
import { Seg } from "./ClientChangeRows";
import {
  checkForm, toBody, toForm, UNTAGGED_MODES,
} from "./clientLocationsForm";

const MODE_HELP = Object.freeze({
  ASK: "Ask: the visit screen offers to tag.",
  MUST: "Must tag: the visit report can't be sent until the location is tagged.",
  NONE: "Don't ask: nothing is shown; locations are set by managers and admins.",
});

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

function ModeRow({ form, set, w }) {
  return (
    <RuleRow
      id="cl-mode"
      title={`Visits to ${w.clients} with no location`}
      desc={MODE_HELP[form.untaggedVisitMode]}
    >
      <Seg
        label={`Visits to ${w.clients} with no location`}
        options={UNTAGGED_MODES}
        value={form.untaggedVisitMode}
        onChange={(v) => set("untaggedVisitMode", v)}
      />
    </RuleRow>
  );
}

function TagRules({ form, set, w }) {
  return (
    <>
      <RuleRow
        id="cl-allow"
        title={`Employees can tag a ${w.client}'s location`}
        desc="Only from the phone's GPS during a visit, never typed in."
      >
        <Toggle
          label="Employees can tag"
          value={form.allowTag}
          onChange={(v) => set("allowTag", v)}
        />
      </RuleRow>
      <RuleRow
        id="cl-first"
        title="First tag needs approval"
        desc={"Off: the first tag is saved straight away. Moving a saved location always"
          + " needs approval."}
      >
        <Toggle
          label="First tag needs approval"
          value={form.firstTagNeedsApproval}
          onChange={(v) => set("firstTagNeedsApproval", v)}
        />
      </RuleRow>
      <RuleRow
        id="cl-acc"
        title="GPS must be accurate to"
        desc="Tagging is off until the phone's GPS is at least this good (5 to 500 m)."
      >
        <NumberBox
          label="GPS accuracy in metres"
          unit="m"
          value={form.tagAccuracyM}
          onChange={(v) => set("tagAccuracyM", v)}
        />
      </RuleRow>
      <ModeRow form={form} set={set} w={w} />
    </>
  );
}

function CheckRules({
  form, set, w, farM,
}) {
  return (
    <>
      <RuleRow
        id="cl-near"
        title={`Warn when the spot is this close to another ${w.client}`}
        desc={`Catches two ${w.clients} tagged at the same door by mistake.`}
      >
        <NumberBox
          label="Nearby warning in metres"
          unit="m"
          value={form.nearClientWarnM}
          onChange={(v) => set("nearClientWarnM", v)}
        />
      </RuleRow>
      <RuleRow
        id="cl-far"
        title="A visit is far when the check-in is more than"
        desc="Same rule as Daily report: far visits."
      >
        <span className="wk-geo-far-ctl">
          <b>{metresText(farM)}</b>
          <a className="wk-lnk" href="#day-rules">
            Edit in Daily report
            <Icon name="arrow_forward" size={14} />
          </a>
        </span>
      </RuleRow>
    </>
  );
}

// Load, edit, save (merged into the latest saved rules) and reset.
function useLocationForm(load, companyId, notify) {
  const [edit, setEdit] = useState({ source: null, form: null });
  const form = edit.source === load.data && edit.form ? edit.form : load.data && toForm(load.data);
  const setForm = (next) => setEdit({ source: load.data, form: next });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    const problem = checkForm(form);
    if (problem) return notify(problem, "error");
    setSaving(true);
    try {
      const current = await getClientChangeRules(companyId);
      await saveClientChangeRules(toBody(current, form), companyId);
      notify("Location rules saved.", "success");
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
    saving,
    save,
    set: (key, value) => setForm({ ...form, [key]: value }),
    reset: () => setForm(toForm(DEFAULT_LOCATION_RULES)),
  };
}

function Actions({ rules }) {
  return (
    <div className="wk-actions">
      <button type="button" className="wk-btn wk-btn--secondary" onClick={rules.reset}>
        Reset to defaults
      </button>
      <button
        type="button"
        className="wk-btn wk-btn--primary"
        disabled={rules.saving}
        onClick={rules.save}
      >
        <Icon name="save" />
        {rules.saving ? "Saving…" : "Save changes"}
      </button>
    </div>
  );
}

// Settings -> Client locations: tagging from the field and the checks shown to approvers.
// companyId: the company a Super Admin chose (null for a Company Admin).
export default function ClientLocationsSection({ companyId, notify }) {
  const { t } = useTerminology(companyId);
  const w = {
    client: t("account.singular").toLowerCase(),
    clients: t("account.plural").toLowerCase(),
  };
  const own = companyId || "own";
  const load = useLoad(
    () => getClientChangeRules(companyId),
    `cl-rules-${own}`,
    "Could not load the rules.",
  );
  const day = useLoad(() => getDayRules(companyId), `cl-day-${own}`);
  const farM = day.data?.rules?.farVisitMeters ?? DEFAULT_FAR_VISIT_METERS;
  const rules = useLocationForm(load, companyId, notify);
  return (
    <SettingsCard
      id="client-locations"
      title={`${t("account.singular")} locations`}
      desc={`How a ${w.client}'s location is tagged from the field and checked on every visit.`}
      action={rules.form && <Actions rules={rules} />}
    >
      {load.error && (
        <div className="wk-card-bd">
          <LoadError what="the rules" detail="" onRetry={load.reload} />
        </div>
      )}
      {!load.error && !rules.form && <SkeletonRows rows={5} />}
      {rules.form && (
        <>
          <Block title="Tagging">
            <TagRules form={rules.form} set={rules.set} w={w} />
          </Block>
          <Block title="Checks" sub="Shown to the approver; they never block the rep.">
            <CheckRules form={rules.form} set={rules.set} w={w} farM={farM} />
          </Block>
        </>
      )}
    </SettingsCard>
  );
}
