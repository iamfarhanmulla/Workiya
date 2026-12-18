"use client";

import { useState } from "react";
import Modal, { ModalFooter } from "@/components/Modal";

// The client type a category belongs to, as a heading (the API may send a name or an object).
export function typeName(clientType) {
  if (!clientType) return "Other";
  if (typeof clientType === "string") return clientType;
  return clientType.plural || clientType.singular || clientType.code || "Other";
}

// Categories grouped by client type, in the order the API sent them: [[heading, [cat]]].
export function groupCategories(categories = []) {
  const groups = new Map();
  categories.forEach((c) => {
    const key = typeName(c.clientType);
    groups.set(key, [...(groups.get(key) || []), c]);
  });
  return [...groups.entries()];
}

// Picks the categories whose clients must get every visit they need (one warning per client
// planned short). ids: the chosen category ids; onSave(ids).
export default function TopCategoriesModal({
  ids, categories, onSave, onClose,
}) {
  const [picked, setPicked] = useState(ids);
  const flip = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return (
    <Modal
      icon="star"
      title="Top categories"
      sub="Each client in these categories planned fewer times than needed gets a warning."
      labelId="tpr-top-title"
      size="sm"
      onClose={onClose}
      footer={(
        <ModalFooter
          onCancel={onClose}
          onSubmit={() => onSave(picked)}
          icon="check"
          label="Use these"
        />
      )}
    >
      {categories.length === 0 && <p className="wk-muted">No client categories yet.</p>}
      {groupCategories(categories).map(([heading, list]) => (
        <fieldset key={heading} className="wk-tpr-catgroup">
          <legend className="wk-label">{heading}</legend>
          {list.map((c) => (
            <label key={c.id} className="wk-check" htmlFor={`tpr-cat-${c.id}`}>
              <input
                id={`tpr-cat-${c.id}`}
                type="checkbox"
                checked={picked.includes(c.id)}
                onChange={() => flip(c.id)}
              />
              {c.name}
            </label>
          ))}
        </fieldset>
      ))}
    </Modal>
  );
}
