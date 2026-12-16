import { initials } from "@/lib/format";
import { companyTone } from "@/lib/companyTone";

// The company's steady colour square with its initials. Decorative: the name sits beside it.
// size: "" (32px, tables) | "sm" (24px, inline) | "xl" (84px, profile card).
export default function CompanyBadge({ id, name, size = "" }) {
  return (
    <span
      className={`wk-co-badge${size ? ` wk-co-badge--${size}` : ""}`}
      style={{ "--co-tone": companyTone(id) }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

// Badge, name and an optional second line, as in the Companies table.
export function CompanyCell({ id, name, sub }) {
  return (
    <div className="wk-person">
      <CompanyBadge id={id} name={name} />
      <div className="wk-co-cell-text">
        <div className="wk-person-name">{name}</div>
        {sub && <div className="wk-person-meta">{sub}</div>}
      </div>
    </div>
  );
}

// A small badge and the name, for a Company column on other lists.
export function CompanyName({ id, name }) {
  return (
    <span className="wk-co-name">
      <CompanyBadge id={id} name={name} size="sm" />
      <span>{name}</span>
    </span>
  );
}
