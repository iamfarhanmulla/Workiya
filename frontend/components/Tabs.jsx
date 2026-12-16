import Icon from "@/components/Icon";

const STEPS = { ArrowRight: 1, ArrowLeft: -1 };

const tabId = (idPrefix, key) => `${idPrefix}-${key}`;
const panelId = (idPrefix, key) => `${idPrefix}-${key}-panel`;

// Spread on the element that shows the active tab's content, so the tab and panel point at
// each other: <div {...tabPanelProps("sys", active)}>...</div>.
export function tabPanelProps(idPrefix, key) {
  return { role: "tabpanel", id: panelId(idPrefix, key), "aria-labelledby": tabId(idPrefix, key) };
}

// Index of the tab a key press moves to, or -1 for keys the tab list does not handle.
function targetIndex(key, index, count) {
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const step = STEPS[key];
  return step ? (index + step + count) % count : -1;
}

// Underlined tabs with optional counts. items: [{ key, label, count?, icon? }].
// The count sits in an aria-hidden badge, so a tab's accessible name is just its label and
// stays stable as counts change. Arrow keys, Home and End move between tabs (WAI-ARIA tabs
// pattern); pair with tabPanelProps(idPrefix, active) on the panel.
export default function Tabs({
  items, active, onChange, label, idPrefix = "tab",
}) {
  const move = (e, index) => {
    const target = targetIndex(e.key, index, items.length);
    if (target < 0) return;
    e.preventDefault();
    const next = items[target];
    onChange(next.key);
    e.currentTarget.parentElement
      ?.querySelector(`[data-key="${next.key}"]`)?.focus();
  };
  return (
    <div className="wk-tabs" role="tablist" aria-label={label}>
      {items.map((item, i) => {
        const selected = item.key === active;
        return (
          <button
            key={item.key}
            id={tabId(idPrefix, item.key)}
            type="button"
            role="tab"
            data-key={item.key}
            className="wk-tab"
            aria-selected={selected}
            aria-controls={panelId(idPrefix, item.key)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.key)}
            onKeyDown={(e) => move(e, i)}
          >
            {item.icon && <Icon name={item.icon} size={17} />}
            <span>{item.label}</span>
            {item.count != null && (
              <span className="wk-tab-n" aria-hidden="true">{item.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
