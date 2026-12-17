import Icon from "@/components/Icon";

const noteClass = (tone) => `wk-strip-note${tone ? ` wk-strip-note--${tone}` : ""}`;

// A row of small numbers in one card (prototype .strip), e.g. above a list.
// items: [{ label, value, icon?, tone? (tile tone: acc | or | gr | bl | rd | ok),
//           note?, noteTone? ("up" | "down") }]
export default function StatStrip({ items, label }) {
  return (
    <section className="wk-strip" aria-label={label}>
      {items.map((item) => (
        <div key={item.label} className="wk-strip-item">
          {item.icon && (
            <span
              className={`wk-tile wk-tile--lg wk-tile--${item.tone || "acc"}`}
              aria-hidden="true"
            >
              <Icon name={item.icon} size={20} />
            </span>
          )}
          <div>
            <span className="wk-strip-label">{item.label}</span>
            <span className="wk-strip-value">
              {typeof item.value === "number" ? item.value.toLocaleString("en-IN") : item.value}
            </span>
            {item.note && (
              <span className={noteClass(item.noteTone)}>
                {item.note}
              </span>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}
