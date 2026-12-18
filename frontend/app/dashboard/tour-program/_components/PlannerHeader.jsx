import Icon from "@/components/Icon";
import { fmtShortDate, monthLabel, TOUR_STATUS } from "@/lib/tourPrograms";

const CRUMBS = (singular) => [{ label: "Field work" }, { label: singular }];

// "January 2027 · Bengaluru · 139 clients · reviewed by Sanjay Patil (ASM)".
export function headerSub(program, clientCount) {
  const p = program;
  const bits = [monthLabel(p.month)];
  if (p.user?.branch) bits.push(p.user.branch);
  if (clientCount !== null && clientCount !== undefined) bits.push(`${clientCount} clients`);
  if (p.status === "APPROVED" && p.reviewedAt) {
    const by = p.reviewedBy?.name ? ` by ${p.reviewedBy.name}` : "";
    bits.push(`approved ${fmtShortDate(p.reviewedAt.slice(0, 10))}${by}`);
  } else if (p.reviewer) {
    const role = p.reviewer.designation ? ` (${p.reviewer.designation})` : "";
    bits.push(`reviewed by ${p.reviewer.name}${role}`);
  } else {
    bits.push("reviewed by a company admin");
  }
  return bits.join(" · ");
}

function Btn({
  kind = "secondary", icon, label, onClick, disabled,
}) {
  return (
    <button
      type="button"
      className={`wk-btn wk-btn--${kind}`}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon name={icon} />
      {label}
    </button>
  );
}

// The actions for each status (send, take back, ask for a change...).
function Actions({
  program: p, rules, busy, actions,
}) {
  const sendLabel = rules?.approvalRequired === false ? "Send" : "Send for approval";
  if (p.status === "SUBMITTED") {
    const off = busy || !p.canWithdraw;
    return <Btn icon="undo" label="Take back to edit" onClick={actions.withdraw} disabled={off} />;
  }
  if (p.status === "APPROVED") {
    if (!p.canRequestChange && !p.canEditApprovedFreely) return null;
    return (
      <Btn
        icon="sync_alt"
        label={p.canRequestChange ? "Ask for a change" : "Change a day"}
        onClick={actions.askChange}
        disabled={busy}
      />
    );
  }
  if (!p.canEdit && !p.canSend) return null;
  const draft = p.status !== "SENT_BACK";
  const off = busy || !p.canEdit;
  return (
    <>
      {draft && (
        <Btn
          icon="content_copy"
          label="Copy last month"
          onClick={actions.copyLast}
          disabled={off}
        />
      )}
      <Btn
        kind="soft"
        icon="auto_fix_high"
        label="Auto-fill month"
        onClick={actions.autoFill}
        disabled={off}
      />
      <Btn
        kind="primary"
        icon="send"
        label={draft ? sendLabel : "Send again"}
        onClick={actions.send}
        disabled={busy || !p.canSend}
      />
    </>
  );
}

// Breadcrumb, "My <plan>" with the status pill, the sub line and the actions.
export default function PlannerHeader({
  program, rules, words, clientCount, busy, actions,
}) {
  const status = TOUR_STATUS[program.status] || { label: program.status, pill: "wk-pill" };
  return (
    <div className="wk-page-hd">
      <div>
        <nav aria-label="Breadcrumb">
          <ol className="wk-crumbs">
            {CRUMBS(words.singular).map((c, i) => (
              <li key={c.label} className="wk-crumbs-item" aria-current={i ? "page" : undefined}>
                {i > 0 && <Icon name="chevron_right" size={14} />}
                {c.label}
              </li>
            ))}
          </ol>
        </nav>
        <div className="wk-tp-title">
          <h1 className="wk-page-title">{`My ${words.singular.toLowerCase()}`}</h1>
          <span className={status.pill}>{status.label}</span>
        </div>
        <p className="wk-page-sub">{headerSub(program, clientCount)}</p>
      </div>
      <div className="wk-actions">
        <Actions program={program} rules={rules} busy={busy} actions={actions} />
      </div>
    </div>
  );
}
