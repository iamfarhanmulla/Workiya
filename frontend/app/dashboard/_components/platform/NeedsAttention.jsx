"use client";

import Link from "next/link";
import { attentionRows, attentionText } from "@/lib/platform";

const SHOWN = 6;

// Where a fix button goes (Resend acts here instead).
const FIX_LINKS = Object.freeze({
  users: () => "/dashboard/users",
  modules: (company) => `/dashboard/permissions?company=${company.Id}`,
  open: (company) => `/dashboard/permissions?company=${company.Id}`,
});

function FixButton({
  row, fix, onResend, busy,
}) {
  if (fix.kind === "resend") {
    return (
      <button
        type="button"
        className="wk-btn wk-btn--secondary wk-btn--sm"
        disabled={busy || !row.item.adminUserId}
        onClick={() => onResend(row.key, row.item.adminUserId)}
      >
        {busy ? "Sending…" : fix.label}
      </button>
    );
  }
  return (
    <Link className="wk-btn wk-btn--secondary wk-btn--sm" href={FIX_LINKS[fix.kind](row.company)}>
      {fix.label}
    </Link>
  );
}

function AttentionRow({ row, onResend, busy }) {
  const text = attentionText(row.item);
  return (
    <li>
      <span
        className={`wk-attention-icon wk-attention-icon--${row.item.type}`}
        aria-hidden="true"
      >
        <span className="material-symbols-outlined">{text.icon}</span>
      </span>
      <span className="wk-attention-main">
        <b>{row.company.Name}</b>
        {` ${text.title}`}
        <small>{text.detail}</small>
      </span>
      <FixButton row={row} fix={text.fix} onResend={onResend} busy={busy} />
    </li>
  );
}

// Problems across companies, each with a fix. companies: GET /companies rows.
export default function NeedsAttention({
  companies, onResend, busyKey,
}) {
  const rows = attentionRows(companies);
  return (
    <section className="wk-card" aria-labelledby="attention-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="attention-title">Needs attention</h2>
        <span className="wk-card-sub">fix these first</span>
      </div>
      {rows.length === 0 ? (
        <p className="wk-card-bd wk-muted">
          Nothing needs attention. Every company is set up and in use.
        </p>
      ) : (
        <ul className="wk-attention">
          {rows.slice(0, SHOWN).map((row) => (
            <AttentionRow
              key={row.key}
              row={row}
              onResend={onResend}
              busy={busyKey === row.key}
            />
          ))}
        </ul>
      )}
      {rows.length > SHOWN && (
        <div className="wk-card-ft">
          <span className="wk-muted">{`${rows.length - SHOWN} more`}</span>
          <Link href="/dashboard/companies">See all companies</Link>
        </div>
      )}
    </section>
  );
}
