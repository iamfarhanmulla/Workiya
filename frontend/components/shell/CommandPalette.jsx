"use client";

import {
  useEffect, useId, useRef, useState,
} from "react";
import { useRouter } from "next/navigation";
import Modal from "@/components/Modal";
import Icon from "@/components/Icon";

export function filterLinks(links, query) {
  const q = query.trim().toLowerCase();
  if (!q) return links;
  return links.filter((l) => `${l.label} ${l.hint}`.toLowerCase().includes(q));
}

function Option({
  id, link, selected, onPick, onHover,
}) {
  return (
    // The input keeps focus and handles the keys (combobox pattern); a click also picks.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events
    <li
      id={id}
      role="option"
      aria-selected={selected}
      className="wk-cmd-opt"
      onClick={onPick}
      onMouseEnter={onHover}
    >
      <Icon name={link.icon} />
      <span className="wk-cmd-label">{link.label}</span>
      <span className="wk-cmd-hint">{link.hint}</span>
    </li>
  );
}

// "Jump to": type to filter the pages in the person's menu, arrows to move, Enter to go.
// links: [{ label, href, icon, hint }] from navMeta.flattenLinks.
// Query, highlighted row and keyboard handling for the palette.
function usePalette(links, onClose) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const results = filterLinks(links, query);
  const active = Math.min(index, Math.max(results.length - 1, 0));
  const go = (link) => {
    onClose();
    router.push(link.href);
  };
  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setIndex((active + step + results.length) % Math.max(results.length, 1));
    } else if (e.key === "Enter" && results[active]) {
      e.preventDefault();
      go(results[active]);
    }
  };
  const onQuery = (value) => {
    setQuery(value);
    setIndex(0);
  };
  return {
    query, onQuery, results, active, setIndex, go, onKeyDown,
  };
}

export default function CommandPalette({ links, onClose }) {
  const {
    query, onQuery, results, active, setIndex, go, onKeyDown,
  } = usePalette(links, onClose);
  const titleId = useId();
  const listId = useId();
  const inputRef = useRef(null);

  // Runs after Modal (a child) moved focus to the dialog, so the input ends up focused.
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <Modal icon="search" title="Jump to" labelId={titleId} size="sm" onClose={onClose}>
      <div className="wk-cmd">
        <input
          ref={inputRef}
          className="wk-input"
          role="combobox"
          aria-label="Search pages"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
          placeholder="Type a page name"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <ul id={listId} role="listbox" aria-label="Pages" className="wk-cmd-list">
          {results.map((link, i) => (
            <Option
              key={link.href}
              id={`${listId}-${i}`}
              link={link}
              selected={i === active}
              onPick={() => go(link)}
              onHover={() => setIndex(i)}
            />
          ))}
        </ul>
        {results.length === 0 && <p className="wk-cmd-empty">No page matches that.</p>}
      </div>
    </Modal>
  );
}
