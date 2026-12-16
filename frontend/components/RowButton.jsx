"use client";

import Icon from "@/components/Icon";

// Icon-only action button for cards and table rows; the label is its accessible name.
export default function RowButton({
  icon, label, onClick, danger = false, disabled = false,
}) {
  const tone = danger ? " wk-btn--ghost-danger" : "";
  return (
    <button
      type="button"
      className={`wk-btn wk-btn--ghost wk-btn--icon wk-btn--sm${tone}`}
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} size={17} />
    </button>
  );
}
