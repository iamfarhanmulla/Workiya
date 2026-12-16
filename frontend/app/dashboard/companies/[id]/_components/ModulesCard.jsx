"use client";

import Icon from "@/components/Icon";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import { MODULE_ICONS } from "@/lib/plans";

function ModuleRow({ module, busy, onToggle }) {
  const switchId = `company-module-${module.key}`;
  return (
    <div className="wk-li">
      <span className={`wk-tile wk-tile--${module.enabled ? "acc" : "gr"}`} aria-hidden="true">
        <Icon name={MODULE_ICONS[module.key] || "extension"} />
      </span>
      <div className="wk-li-main">
        <b><label htmlFor={switchId}>{module.name}</label></b>
        {module.description && <small>{module.description}</small>}
      </div>
      <span className="wk-switch">
        <input
          id={switchId}
          type="checkbox"
          role="switch"
          checked={module.enabled}
          disabled={busy}
          onChange={(e) => onToggle(module.key, e.target.checked, module.name)}
        />
      </span>
    </div>
  );
}

function Rows({ modules }) {
  if (modules.error) {
    return <LoadError what="the modules" detail={` ${modules.error}`} onRetry={modules.reload} />;
  }
  if (!modules.view) return <SkeletonRows rows={4} />;
  const optional = modules.view.modules.filter((m) => !m.core);
  if (optional.length === 0) return <p className="wk-muted">Only the core modules.</p>;
  return optional.map((m) => (
    <ModuleRow key={m.key} module={m} busy={modules.busy} onToggle={modules.toggle} />
  ));
}

// The modules a company can switch on or off. Core modules are always on, so they are not
// listed. modules: useCompanyModules(id); onMore opens the Modules & access tab.
export default function ModulesCard({ modules, onMore }) {
  return (
    <section className="wk-card" aria-labelledby="company-modules-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="company-modules-title">Modules</h2>
          <p className="wk-card-sub">What this company can use</p>
        </div>
        <button type="button" className="wk-link-btn wk-lnk" onClick={onMore}>
          Plan and role access
          <Icon name="arrow_forward" size={16} />
        </button>
      </div>
      <div className="wk-card-bd">
        <Rows modules={modules} />
      </div>
    </section>
  );
}
