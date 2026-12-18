import Icon from "@/components/Icon";
import { suggestAreas, suggestionText } from "./planDayModel";

// The area chips with how many clients still need a visit, and the suggested areas (best
// area plus the nearest ones within farKm) with a button to pick them.
export default function AreaChips({
  stats, value, onChange, maxAreas, farKm,
}) {
  const chosen = new Set(value);
  const toggle = (id) => onChange(chosen.has(id) ? value.filter((v) => v !== id) : [...value, id]);
  const suggested = suggestAreas(stats, maxAreas, farKm);
  const alreadyPicked = suggested.length > 0 && suggested.every((a) => chosen.has(a.id));
  return (
    <div className="wk-tp-fs" role="group" aria-labelledby="tp-areas-label">
      <div className="wk-tp-fs-h">
        <span className="wk-label" id="tp-areas-label">Areas</span>
        <span className="wk-help">Number = clients in that area still needing a visit</span>
      </div>
      {stats.length === 0 ? (
        <p className="wk-help">None of your clients has an area yet.</p>
      ) : (
        <ul className="wk-tp-chips">
          {stats.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                className="wk-tp-chip"
                aria-pressed={chosen.has(a.id)}
                onClick={() => toggle(a.id)}
              >
                {chosen.has(a.id) && <Icon name="check" size={14} />}
                {a.name}
                <small>{a.toPlan ? `${a.toPlan} to plan` : "done"}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {suggested.length > 0 && !alreadyPicked && (
        <div className="wk-help wk-tp-suggest">
          <Icon name="lightbulb" size={15} />
          <span>{`Suggested: ${suggestionText(suggested)}`}</span>
          <button
            type="button"
            className="wk-btn wk-btn--ghost wk-btn--xs"
            onClick={() => onChange([...new Set([...value, ...suggested.map((a) => a.id)])])}
          >
            Use
          </button>
        </div>
      )}
    </div>
  );
}
