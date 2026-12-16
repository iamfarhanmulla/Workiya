"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import { attentionRows, attentionText } from "@/lib/platform";

const SHOWN = 6;

// Icon tile per problem (prototype .li rows); unknown types look like a near-limit warning.
const TILES = Object.freeze({
  NO_ADMIN: { icon: "person_off", tone: "rd" },
  INVITE_EXPIRED: { icon: "forward_to_inbox", tone: "or" },
  QUIET: { icon: "bedtime", tone: "bl" },
  NEAR_LIMIT: { icon: "group", tone: "or" },
});

// Where a fix button goes (Resend acts here instead).
const FIX_LINKS = Object.freeze({
  users: () => "/dashboard/users",
  modules: (company) => `/dashboard/companies/${company.Id}?tab=plan`,
  open: (company) => `/dashboard/companies/${company.Id}`,
});

// Open is a plain button; the fixes themselves are soft accent buttons (prototype).
const fixClass = (kind) => `wk-btn wk-btn--sm wk-btn--${kind === "open" ? "secondary" : "soft"}`;

function FixButton({
  row, fix, onResend, busy,
}) {
  if (fix.kind === "resend") {
    return (
      <button
        type="button"
        className={fixClass(fix.kind)}
        disabled={busy || !row.item.adminUserId}
        onClick={() => onResend(row.key, row.item.adminUserId)}
      >
        {busy ? "Sending…" : fix.label}
      </button>
    );
  }
  return (
    <Link className={fixClass(fix.kind)} href={FIX_LINKS[fix.kind](row.company)}>
      {fix.label}
    </Link>
  );
}

function AttentionRow({ row, onResend, busy }) {
  const text = attentionText(row.item);
  const tile = TILES[row.item.type] || TILES.NEAR_LIMIT;
  return (
    <li className="wk-li">
      <span className={`wk-tile wk-tile--${tile.tone}`} aria-hidden="true">
        <Icon name={tile.icon} />
      </span>
      <span className="wk-li-main">
        <b>{`${row.company.Name} ${text.title}`}</b>
        <small>{text.detail}</small>
      </span>
      <FixButton row={row} fix={text.fix} onResend={onResend} busy={busy} />
    </li>
  );
}

function countLabel(count) {
  if (count === 0) return "Nothing to fix";
  return `${count} ${count === 1 ? "item" : "items"} · fix these first`;
}

// Problems across companies, each with a fix. companies: GET /companies rows.
export default function NeedsAttention({
  companies, onResend, busyKey,
}) {
  const rows = attentionRows(companies);
  return (
    <section className="wk-card" aria-labelledby="attention-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="attention-title">Needs your attention</h2>
          <p className="wk-card-sub">{countLabel(rows.length)}</p>
        </div>
        {rows.length > SHOWN && (
          <Link className="wk-lnk" href="/dashboard/companies">
            {`All ${rows.length}`}
            <Icon name="arrow_forward" size={16} />
          </Link>
        )}
      </div>
      <div className="wk-card-bd">
        {rows.length === 0 ? (
          <p className="wk-muted">Nothing needs attention. Every company is set up and in use.</p>
        ) : (
          <ul className="wk-pd-list">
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
      </div>
    </section>
  );
}
