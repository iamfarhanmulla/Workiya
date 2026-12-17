"use client";

import { useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import { applyIndustry, saveFeatures } from "@/lib/companySetup";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTerminology } from "@/hooks/useTerminology";
import Icon from "@/components/Icon";
import { SettingsCard } from "./FormBits";

const FEATURES = [
  {
    key: "territory",
    icon: "map",
    label: "Territory",
    hint: "Branches and areas; reps get clients by area",
  },
  {
    key: "teamLevels", icon: "account_tree", label: "Team levels", hint: "Managers above managers",
  },
  {
    key: "categories",
    icon: "category",
    label: "Categories",
    hint: "Visits a month set by category",
  },
];

// readOnly: a company admin sees the setup WorKiya chose but cannot change it.
function IndustryCards({
  industries, chosen, onChoose, readOnly,
}) {
  return (
    <div className="wk-industries" role="radiogroup" aria-label="Industry">
      {industries.map((ind) => (
        <button
          key={ind.code}
          type="button"
          role="radio"
          aria-checked={chosen === ind.code}
          className={`wk-industry${chosen === ind.code ? " is-selected" : ""}`}
          disabled={readOnly}
          onClick={() => onChoose(ind.code)}
        >
          <Icon name={ind.icon} size={26} />
          <b>{ind.label}</b>
          <span>{ind.description}</span>
        </button>
      ))}
    </div>
  );
}

function Preview({ industry }) {
  if (!industry) return null;
  const firstType = industry.clientTypes[0];
  const rows = [
    ["Client types",
      industry.clientTypes.map((c) => c.singular).join(" · ") || "One kind of client"],
    ["Territory", industry.terms["branch.singular"]
      ? `${industry.terms["branch.singular"]} → ${industry.terms["area.singular"]}` : "Off"],
    [firstType ? `${firstType.singular} fields` : "Fields", firstType?.fields.join(", ") || "—"],
    ["Designations", industry.designations.join(" → ") || "—"],
    [firstType ? `${firstType.singular} categories · visits a month` : "Categories",
      firstType?.categories.map((c) => `${c.name} ${c.visitsPerMonth ?? "–"}`).join(" · ") || "—"],
    ["Words used", industry.terms["account.plural"] || "Accounts"],
  ];
  return (
    <dl className="wk-industry-preview">
      {rows.map(([k, v]) => (
        <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
      ))}
    </dl>
  );
}

// One row per optional feature (prototype .li): icon tile, name and hint, switch on the right.
function FeatureSwitches({ features, onToggle, readOnly }) {
  return (
    <div className="wk-feature-list">
      {FEATURES.map((f) => (
        <label key={f.key} className="wk-li wk-feature" htmlFor={`feat-${f.key}`}>
          <span className={`wk-tile wk-tile--${features[f.key] ? "acc" : "gr"}`} aria-hidden="true">
            <Icon name={f.icon} />
          </span>
          <span className="wk-li-main"><b>{f.label}</b><small>{f.hint}</small></span>
          <span className="wk-switch">
            <input
              id={`feat-${f.key}`}
              type="checkbox"
              role="switch"
              checked={Boolean(features[f.key])}
              disabled={readOnly}
              onChange={(e) => onToggle(f.key, e.target.checked)}
            />
          </span>
        </label>
      ))}
    </div>
  );
}

// onApplied(): called after a save, so other sections can show the new labels.
function useIndustryForm(notify, companyId, onApplied) {
  const setup = useCompanySetup(companyId);
  const { reload: reloadLabels } = useTerminology(companyId);
  const [chosen, setChosen] = useState(null);
  const [features, setFeatures] = useState(null);
  const [busy, setBusy] = useState(false);
  const industry = chosen ?? setup.industry ?? "GENERAL";
  const current = features ?? setup.features;

  const run = async (work, message) => {
    setBusy(true);
    try {
      await work();
      await Promise.all([setup.reload(), reloadLabels()]);
      setChosen(null);
      setFeatures(null);
      onApplied?.();
      notify(message, "success");
    } catch (err) {
      notify(getErrorMessage(err, "Could not save the setup."), "error");
    } finally {
      setBusy(false);
    }
  };
  const choose = (code) => {
    setChosen(code);
    setFeatures(setup.industries.find((i) => i.code === code)?.features ?? current);
  };
  return {
    setup,
    industry,
    features: current,
    busy,
    choose,
    toggle: (key, on) => setFeatures({ ...current, [key]: on }),
    apply: () => run(() => applyIndustry(industry, current, companyId), "Industry setup applied."),
    saveOnly: () => run(() => saveFeatures(current, companyId), "Features saved."),
  };
}

function ReadOnlyNote() {
  return (
    <div className="wk-banner wk-banner--info wk-po-gap" role="note">
      <Icon name="lock" size={20} />
      <span>Industry and features are set by WorKiya. Contact WorKiya to change them.</span>
    </div>
  );
}

// Settings → Industry & features: pick a ready-made setup and switch optional features.
// Only the SUPER_ADMIN (WorKiya) decides them; a company admin sees them read-only.
export default function IndustrySection({ notify, companyId, onApplied }) {
  const form = useIndustryForm(notify, companyId, onApplied);
  const readOnly = useCurrentUser()?.roleCode !== "SUPER_ADMIN";
  const chosen = form.setup.industries.find((i) => i.code === form.industry);
  const changedIndustry = form.industry !== form.setup.industry;
  return (
    <SettingsCard
      id="industry"
      title="Industry & features"
      desc={"A ready-made setup in your industry's words. "
        + "Applying adds what is missing and never deletes."}
    >
      <div className="wk-card-bd">
        {readOnly && <ReadOnlyNote />}
        <IndustryCards
          industries={form.setup.industries}
          chosen={form.industry}
          onChoose={form.choose}
          readOnly={readOnly}
        />
        <Preview industry={chosen} />
        <h3 className="wk-subhead">Features</h3>
        <FeatureSwitches features={form.features} onToggle={form.toggle} readOnly={readOnly} />
        {!readOnly && <IndustryActions form={form} chosen={chosen} changed={changedIndustry} />}
      </div>
    </SettingsCard>
  );
}

function IndustryActions({ form, chosen, changed }) {
  return (
    <div className="wk-actions wk-po-foot">
      <button
        type="button"
        className="wk-btn wk-btn--secondary"
        disabled={form.busy}
        onClick={form.saveOnly}
      >
        Save features only
      </button>
      <button
        type="button"
        className="wk-btn wk-btn--primary"
        disabled={form.busy}
        onClick={form.apply}
      >
        <Icon name="check" />
        {changed ? `Use ${chosen?.label ?? ""} setup` : "Apply setup again"}
      </button>
    </div>
  );
}
