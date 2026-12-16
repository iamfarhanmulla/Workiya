import { initials } from "@/lib/format";

// Avatar tones (app/styles/ui-badges.css) picked by name, so a person keeps the same colour
// on every page, like the prototype's mixed avatars. "" is the accent tint.
const TONES = ["", "amber", "blue", "teal", "rose", "slate"];

export function personTone(name) {
  const key = String(name ?? "");
  const sum = [...key].reduce((total, ch) => total + ch.charCodeAt(0), 0);
  return TONES[sum % TONES.length];
}

// Avatar initials, a name and an optional second line (email, city…).
// tone: a fixed avatar tone (teal, amber, slate, blue, rose); otherwise one is picked by name.
// color: a solid badge colour (for example companyTone(id) for a company) with white initials.
export default function PersonCell({
  name, sub, square = false, tone, color,
}) {
  const shape = square ? " wk-avatar--square" : "";
  const toneName = color ? "" : (tone ?? personTone(name));
  const toneClass = toneName ? ` wk-avatar--${toneName}` : "";
  const style = color ? { background: color, color: "#fff" } : undefined;
  return (
    <div className="wk-person">
      <span className={`wk-avatar${toneClass}${shape}`} style={style} aria-hidden="true">
        {initials(name)}
      </span>
      <div style={{ minWidth: 0 }}>
        <div className="wk-person-name">{name}</div>
        {sub && <div className="wk-person-meta">{sub}</div>}
      </div>
    </div>
  );
}

export function ActiveState({ isActive }) {
  return (
    <span className={`wk-state${isActive ? " wk-state--active" : ""}`}>
      {isActive ? "Active" : "Inactive"}
    </span>
  );
}
