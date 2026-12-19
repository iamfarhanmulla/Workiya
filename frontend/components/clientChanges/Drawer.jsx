"use client";

import Icon from "@/components/Icon";
import { useDialogFocus } from "@/components/Modal";

// A side drawer (a full page under 720 px) like the Plan a day drawer. It is a modal dialog:
// focus moves in, Tab stays inside, Escape or a click outside closes it.
// footer: the buttons at the bottom; labelId: the id given to the title.
export default function Drawer({
  title, sub, labelId, onClose, footer, children,
}) {
  const dialogRef = useDialogFocus(onClose);
  return (
    <div
      className="wk-tp-drawer-wrap"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        className="wk-app wk-tp-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        tabIndex={-1}
      >
        <div className="wk-tp-drawer-hd">
          <div>
            <h2 id={labelId}>{title}</h2>
            {sub && <p>{sub}</p>}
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
        <div className="wk-tp-drawer-bd">{children}</div>
        {footer && <div className="wk-tp-drawer-ft">{footer}</div>}
      </div>
    </div>
  );
}
