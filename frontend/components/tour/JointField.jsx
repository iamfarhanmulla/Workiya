import Icon from "@/components/Icon";
import { firstName } from "@/lib/tourPrograms";

const optionLabel = (p) => [p.name, p.designation].filter(Boolean).join(" · ");

// Joint working with one person from my manager chain: a select plus an on/off switch.
// alsoOnTheirPlan: the company shows joint days on the manager's own plan.
export default function JointField({
  options, on, userId, onChange, alsoOnTheirPlan,
}) {
  if (!options?.length) return null;
  const chosen = options.find((p) => p.id === userId) || options[0];
  const sub = on && alsoOnTheirPlan
    ? `Also shows on ${firstName(chosen.name)}'s own plan`
    : "Work this day together with someone from your manager chain";
  return (
    <div className="wk-tp-joint">
      <span className="wk-tile wk-tile--acc" aria-hidden="true"><Icon name="group" /></span>
      <div className="wk-tp-joint-main">
        <span className="wk-label" id="tp-joint-label">Joint working</span>
        <small>{sub}</small>
      </div>
      <select
        className="wk-select"
        aria-label="Joint working with"
        value={chosen.id}
        disabled={!on}
        onChange={(e) => onChange({ on, userId: Number(e.target.value) })}
      >
        {options.map((p) => <option key={p.id} value={p.id}>{optionLabel(p)}</option>)}
      </select>
      <span className="wk-switch">
        <input
          type="checkbox"
          aria-labelledby="tp-joint-label"
          checked={on}
          onChange={(e) => onChange({ on: e.target.checked, userId: chosen.id })}
        />
      </span>
    </div>
  );
}
