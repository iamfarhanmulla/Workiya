import Icon from "@/components/Icon";

// A group of big tappable choices (day type, travel mode, stay) built on real radio buttons,
// so arrow keys and screen readers work. options: [{ value, label, icon }].
export default function ChoiceTiles({
  name, legend, options, value, onChange, compact = false,
}) {
  return (
    <fieldset className={`wk-rd-tiles${compact ? " wk-rd-tiles--compact" : ""}`}>
      <legend className="wk-label">{legend}</legend>
      <div className="wk-rd-tiles-grid">
        {options.map((o) => (
          <label
            key={o.value}
            className={`wk-rd-tile${o.value === value ? " is-on" : ""}`}
          >
            <input
              type="radio"
              name={name}
              value={String(o.value)}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
            />
            {o.icon && <Icon name={o.icon} size={compact ? 18 : 22} />}
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
