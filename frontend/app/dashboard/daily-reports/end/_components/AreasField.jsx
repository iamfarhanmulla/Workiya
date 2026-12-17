import Icon from "@/components/Icon";
import { lowerWord } from "@/app/dashboard/_components/day/dayCardModel";
import { areaChoices } from "./endDayModel";

function AddArea({ others, onAdd, label }) {
  if (others.length === 0) return null;
  return (
    <select
      className="wk-select wk-rd-add"
      aria-label={`Add another ${lowerWord(label)}`}
      value=""
      onChange={(e) => e.target.value && onAdd(Number(e.target.value))}
    >
      <option value="">+ Add</option>
      {others.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
    </select>
  );
}

// Areas covered today, as toggle chips. areas: the company's areas the person may read;
// labels.areas / labels.area: the company's word.
export default function AreasField({
  day, areas, userId, value, onChange, labels,
}) {
  const { chips, others } = areaChoices(areas, day, userId, value);
  if (chips.length === 0 && others.length === 0) return null;
  const toggle = (id) => onChange(
    value.includes(id) ? value.filter((v) => v !== id) : [...value, id],
  );
  return (
    <fieldset className="wk-rd-areas">
      <legend className="wk-label">{`${labels.areas} covered`}</legend>
      <div className="wk-rd-chips">
        {chips.map((a) => (
          <button
            key={a.id}
            type="button"
            className={`wk-rd-chip${value.includes(a.id) ? " is-on" : ""}`}
            aria-pressed={value.includes(a.id)}
            onClick={() => toggle(a.id)}
          >
            {value.includes(a.id) && <Icon name="check" size={14} />}
            {a.name}
          </button>
        ))}
        <AddArea others={others} onAdd={(id) => onChange([...value, id])} label={labels.area} />
      </div>
    </fieldset>
  );
}
