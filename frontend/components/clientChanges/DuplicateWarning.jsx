"use client";

import Icon from "@/components/Icon";

const REASONS = { SAME_PHONE: "same phone number", SIMILAR_NAME: "very similar name" };

function candidateLine(c) {
  const parts = [c.category, c.area, REASONS[c.reason] || null];
  if (c.phone && c.reason === "SAME_PHONE") parts[2] = `same phone ${c.phone}`;
  if (c.visitsThisMonth) {
    parts.push(`${c.visitsThisMonth} visit${c.visitsThisMonth === 1 ? "" : "s"} this month`);
  }
  if (c.ownerName) parts.push(`on ${c.ownerName}'s list`);
  return parts.filter(Boolean).join(" · ");
}

// "This looks like someone already on the list": the possible duplicates the server found,
// with a way to open the first one or to say it is a different person.
// singular: the company's word for one client (lower case in sentences).
export default function DuplicateWarning({
  candidates, singular, onOpen, onDismiss,
}) {
  if (!candidates.length) return null;
  const first = candidates[0];
  return (
    <div className="wk-cc-dup" role="status">
      <Icon name="warning" size={20} />
      <div className="wk-cc-dup-main">
        <b>This looks like someone already on the list</b>
        <ul>
          {candidates.map((c) => (
            <li key={c.id}>
              <b>{c.name}</b>
              {` · ${candidateLine(c)}`}
            </li>
          ))}
        </ul>
        <div className="wk-cc-dup-btns">
          {onOpen && (
            <button
              type="button"
              className="wk-btn wk-btn--secondary wk-btn--sm"
              onClick={() => onOpen(first)}
            >
              <Icon name="visibility" />
              {`Open ${first.name}`}
            </button>
          )}
          <button type="button" className="wk-btn wk-btn--ghost wk-btn--sm" onClick={onDismiss}>
            {`No, this is a different ${singular.toLowerCase()}`}
          </button>
        </div>
      </div>
    </div>
  );
}
