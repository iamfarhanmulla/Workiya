"use client";

import { useEffect, useRef } from "react";
import Icon from "@/components/Icon";

// Cancel + primary action footer used by most dialogs.
export function ModalFooter({
  onCancel, onSubmit, busy, icon = "save", label, busyLabel = "Saving…",
}) {
  return (
    <>
      <button type="button" className="wk-btn wk-btn--secondary" onClick={onCancel}>Cancel</button>
      <button
        type="button"
        className="wk-btn wk-btn--primary"
        onClick={onSubmit}
        disabled={busy}
        aria-busy={busy}
      >
        <Icon name={icon} />
        {busy ? busyLabel : label}
      </button>
    </>
  );
}

function ModalHeader({
  icon, tone, title, sub, labelId, onClose,
}) {
  const iconClass = `wk-modal-icon${tone ? ` wk-modal-icon--${tone}` : ""}`;
  return (
    <div className="wk-modal-hd">
      <div className="wk-modal-hd-main">
        {icon && (
          <span className={iconClass} aria-hidden="true">
            <Icon name={icon} size={20} />
          </span>
        )}
        <div>
          <h2 className="wk-modal-title" id={labelId}>{title}</h2>
          {sub && <p className="wk-modal-sub">{sub}</p>}
        </div>
      </div>
      <button
        type="button"
        className="wk-btn wk-btn--ghost wk-btn--icon wk-btn--sm"
        aria-label="Close"
        onClick={onClose}
      >
        <Icon name="close" />
      </button>
    </div>
  );
}

const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), "
  + "textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

// Keeps Tab and Shift+Tab inside the top-most open dialog, wrapping at either end.
function trapTab(e, dialog) {
  const open = document.querySelectorAll("[role='dialog'][aria-modal='true']");
  const isTop = dialog && open[open.length - 1] === dialog;
  if (!isTop || !dialog.contains(document.activeElement)) return;
  const items = [...dialog.querySelectorAll(FOCUSABLE)];
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || active === dialog)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  }
}

// Moves focus into the dialog on open and keeps Tab inside it; Escape calls the latest
// onClose. The Escape listener runs in the capture phase and marks the key as handled
// (preventDefault), so shell-level Escape handlers (drawer, theme settings) leave it alone.
export function useDialogFocus(onClose) {
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);

  // Keep the latest onClose for the Escape listener without re-subscribing it.
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    dialogRef.current?.focus();
    function onKeyDown(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
      } else if (e.key === "Tab") {
        trapTab(e, dialogRef.current);
      }
    }
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, []);
  return dialogRef;
}

// Dialog shell: overlay, header (icon, title, subtitle, close), scrolling body, footer.
// Escape or a click on the overlay closes it; focus moves into the dialog and Tab stays there.
// size: "sm" (420px) | "md" (560px) | "lg" (720px). tone: "danger" tints the icon.
export default function Modal({
  icon, title, sub, onClose, footer, children, size = "md", tone, labelId,
}) {
  const dialogRef = useDialogFocus(onClose);
  return (
    <div
      className="wk-overlay"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        className={`wk-app wk-modal wk-modal--${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        tabIndex={-1}
      >
        <ModalHeader
          icon={icon}
          tone={tone}
          title={title}
          sub={sub}
          labelId={labelId}
          onClose={onClose}
        />
        <div className="wk-modal-bd">{children}</div>
        {footer && <div className="wk-modal-ft">{footer}</div>}
      </div>
    </div>
  );
}
