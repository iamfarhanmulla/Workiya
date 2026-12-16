"use client";

import Icon from "@/components/Icon";
import {
  MODULE_GROUPS, MODULE_ICONS, moduleSource, userLimitLabel,
} from "@/lib/plans";
import { modulesLabel } from "../../plans/_components/usePlans";

// The company's plan: what it includes, with Change plan and Reset to plan defaults.
export function PlanStrip({
  plan, modules, onChangePlan, onReset, busy,
}) {
  const included = modules.filter((m) => !m.core && m.inPlan).map((m) => m.name);
  return (
    <section className="wk-card wk-ctl-planstrip" aria-label="Plan">
      <span className="wk-tile wk-tile--lg wk-tile--acc" aria-hidden="true">
        <Icon name="workspace_premium" size={20} />
      </span>
      <div className="wk-ctl-planstrip-main">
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
          <Icon name="swap_horiz" />
          Change plan
        </button>
        <button
          type="button"
          className="wk-btn wk-btn--secondary"
          onClick={onReset}
          disabled={busy}
        >
          <Icon name="restart_alt" />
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
    <div className={`wk-card wk-ctl-module${module.enabled ? "" : " is-off"}`}>
      <span className={`wk-tile wk-tile--${module.enabled ? "acc" : "gr"}`} aria-hidden="true">
        <Icon name={MODULE_ICONS[module.key] || "extension"} />
      </span>
      <div className="wk-ctl-module-main">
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
      <section key={group.key} className="wk-ctl-group" aria-labelledby={`group-${group.key}`}>
        <h2 className="wk-group-label" id={`group-${group.key}`}>
          {group.label}
          <span className="wk-ctl-group-n">{` · ${modulesLabel(list.length)}`}</span>
        </h2>
        <div className="wk-ctl-modules">
          {list.map((m) => <ModuleCard key={m.key} module={m} onToggle={onToggle} busy={busy} />)}
        </div>
      </section>
    );
  });
}
