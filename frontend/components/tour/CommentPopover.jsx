"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { fmtShortDate } from "@/lib/tourPrograms";
import { DayComments } from "./DayView";

const POP_WIDTH = 300;

// Where to put the popover: under the clicked day, inside the calendar body box.
export function popoverPlace(anchor, box) {
  if (!anchor || !box) return { left: 8, top: 8 };
  const a = anchor.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  const maxLeft = Math.max(8, b.width - POP_WIDTH - 8);
  return {
    left: Math.min(Math.max(8, a.left - b.left), maxLeft),
    top: a.bottom - b.top + 8,
  };
}

function dayLine(day, who) {
  const bits = [];
  if (day.areas?.length) bits.push(day.areas.map((a) => a.name).join(", "));
  if (day.dayType?.visitsExpected) bits.push(`${day.visits} clients`);
  else if (day.dayType) bits.push(day.dayType.name);
  bits.push(`${who} sees this on the day`);
  return bits.join(" · ");
}

// Closes on Escape and gives focus back to the day that opened it.
function usePopoverKeys(anchor, onClose) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      closeRef.current();
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      if (anchor && document.contains(anchor)) anchor.focus();
    };
  }, [anchor]);
}

function PopButtons({
  busy, ready, onAdd, onClose,
}) {
  return (
    <div className="wk-tp-pop-btns">
      <button type="button" className="wk-btn wk-btn--secondary wk-btn--sm" onClick={onClose}>
        Cancel
      </button>
      <button
        type="button"
        className="wk-btn wk-btn--primary wk-btn--sm"
        disabled={busy || !ready}
        onClick={onAdd}
      >
        Add comment
      </button>
    </div>
  );
}

// A small dialog to leave a comment on one day of a plan under review, with the comments
// already there (the author may delete their own). onAdd(body) resolves true when saved.
export default function CommentPopover({
  day, who, place, anchor, busy, onAdd, onDelete, onClose,
}) {
  const [body, setBody] = useState("");
  const inputRef = useRef(null);
  usePopoverKeys(anchor, onClose);
  useEffect(() => inputRef.current?.focus(), []);
  const add = async () => {
    if (await onAdd(body.trim())) setBody("");
  };
  return (
    <div
      className="wk-tp-pop"
      role="dialog"
      aria-labelledby="tp-pop-title"
      style={{ left: place.left, top: place.top }}
    >
      <div className="wk-tp-pop-hd">
        <h3 id="tp-pop-title">{`Comment on ${fmtShortDate(day.date)}`}</h3>
        <button
          type="button"
          className="wk-btn wk-btn--ghost wk-btn--icon wk-btn--xs"
          aria-label="Close"
          onClick={onClose}
        >
          <Icon name="close" size={16} />
        </button>
      </div>
      <span className="wk-help">{dayLine(day, who)}</span>
      <DayComments comments={day.comments} onDelete={onDelete} busy={busy} />
      <textarea
        ref={inputRef}
        className="wk-textarea"
        aria-label={`Comment on ${fmtShortDate(day.date)}`}
        maxLength={500}
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <PopButtons busy={busy} ready={Boolean(body.trim())} onAdd={add} onClose={onClose} />
    </div>
  );
}
