"use client";

import {
  MODULE_GROUPS, MODULE_ICONS, moduleSource, userLimitLabel,
} from "@/lib/plans";

function Icon({ name }) {
  return <span className="material-symbols-outlined" aria-hidden="true">{name}</span>;
}

// The company's plan: what it includes, with Change plan and Reset to plan defaults.
export function PlanStrip({
  plan, modules, onChangePlan, onReset, busy,
}) {
  const included = modules.filter((m) => !m.core && m.inPlan).map((m) => m.name);
  return (
    <section className="wk-plan-strip" aria-label="Plan">
      <span className="wk-tile-icon"><Icon name="workspace_premium" /></span>
      <div className="wk-plan-strip-main">
        <b>{`${plan.name} plan`}</b>
        <span>{[...included, userLimitLabel(plan)].join(", ")}</span>
      </div>
      <div className="wk-actions">
        <button
          type="button"
          className="wk-btn wk-btn--secondary"
          onClick={onChangePlan}
          disabled={busy}
        >
          Change plan
        </button>
        <button
          type="button"
          className="wk-btn wk-btn--secondary"
          onClick={onReset}
          disabled={busy}
        >
          Reset to plan defaults
        </button>
      </div>
    </section>
  );
}

function ModuleCard({ module, onToggle, busy }) {
  const source = moduleSource(module);
  const switchId = `module-${module.key}`;
  return (
    <div className="wk-module">
      <span className={`wk-tile-icon${module.enabled ? "" : " wk-tile-icon--muted"}`}>
        <Icon name={MODULE_ICONS[module.key] || "extension"} />
      </span>
      <div className="wk-module-main">
        <b>
          <label htmlFor={switchId}>{module.name}</label>
          {module.comingSoon && <span className="wk-tag">Coming soon</span>}
        </b>
        <p>{module.description}</p>
        <span className={`wk-module-source wk-module-source--${source.tone}`}>{source.text}</span>
      </div>
      <span className="wk-switch">
        <input
          id={switchId}
          type="checkbox"
          role="switch"
          checked={module.enabled}
          disabled={module.core || busy}
          onChange={(e) => onToggle(module.key, e.target.checked, module.name)}
        />
      </span>
    </div>
  );
}

// Every module, grouped as on the menu, each with its switch. Core modules are always on.
export function ModuleGroups({ modules, onToggle, busy }) {
  return MODULE_GROUPS.map((group) => {
    const list = modules.filter((m) => m.group === group.key);
    if (list.length === 0) return null;
    return (
      <section key={group.key} aria-labelledby={`group-${group.key}`}>
        <h2 className="wk-group-label" id={`group-${group.key}`}>{group.label}</h2>
        <div className="wk-module-grid">
          {list.map((m) => <ModuleCard key={m.key} module={m} onToggle={onToggle} busy={busy} />)}
        </div>
      </section>
    );
  });
}
