import Icon from "@/components/Icon";
import { REASONS } from "@/lib/tourPrograms";

const namesOf = (list) => {
  const names = list.map((c) => (c.category ? `${c.name} (${c.category})` : c.name));
  if (names.length <= 3) return names.join(", ");
  return `${names.slice(0, 3).join(", ")} +${names.length - 3} more`;
};

function Compare({ before, after }) {
  return (
    <div className="wk-tp-cmp">
      <div className="wk-tp-cmp-box">
        <span className="wk-caps">Approved plan</span>
        <b>{before.title}</b>
        <small>{before.sub}</small>
      </div>
      <div className="wk-tp-cmp-arrow" aria-hidden="true"><Icon name="arrow_forward" /></div>
      <div className="wk-tp-cmp-box is-new">
        <span className="wk-caps">Your change</span>
        <b>{after.title}</b>
        <small>{after.sub}</small>
      </div>
    </div>
  );
}

function Diff({ diff }) {
  if (!diff.added.length && !diff.removed.length) return null;
  return (
    <ul className="wk-tp-diff">
      {diff.added.length > 0 && (
        <li className="add">
          <Icon name="add" size={16} />
          <span><b>{`${diff.added.length} added: `}</b>{namesOf(diff.added)}</span>
        </li>
      )}
      {diff.removed.length > 0 && (
        <li className="rem">
          <Icon name="remove" size={16} />
          <span><b>{`${diff.removed.length} removed: `}</b>{namesOf(diff.removed)}</span>
        </li>
      )}
    </ul>
  );
}

function MoveField({ targets, value, onChange }) {
  return (
    <div className="wk-field">
      <label className="wk-label" htmlFor="tp-move">Move removed clients to</label>
      <select
        id="tp-move"
        className="wk-select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Leave them unplanned</option>
        {targets.map((t) => <option key={t.date} value={t.date}>{t.label}</option>)}
      </select>
    </div>
  );
}

function ReasonField({ value, onChange }) {
  return (
    <div className="wk-field">
      <label className="wk-label" htmlFor="tp-reason">
        Reason
        <span className="wk-req"> *</span>
      </label>
      <select
        id="tp-reason"
        className="wk-select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Choose a reason</option>
        {REASONS.map((r) => <option key={r.code} value={r.code}>{r.text}</option>)}
      </select>
    </div>
  );
}

// Change request after approval: the approved day against the change, what is added and
// removed, the reason, where removed clients go and a note. value: { reasonCode, note,
// moveTo }; onChange(patch). before / after: { title, sub }.
export default function ChangeSection({
  before, after, diff, targets, value, onChange, reviewer, pending,
}) {
  return (
    <section className="wk-tp-chgsec" aria-labelledby="tp-chg-title">
      <div>
        <h3 className="wk-card-title" id="tp-chg-title">Ask for a change</h3>
        <div className="wk-card-sub">{`Approved day · ${reviewer} must OK the change`}</div>
      </div>
      {pending && (
        <div className="wk-banner wk-banner--info" role="status">
          <Icon name="hourglass_top" size={18} />
          <div>A change for this day is already waiting. Cancel it first to send a new one.</div>
        </div>
      )}
      <Compare before={before} after={after} />
      <Diff diff={diff} />
      <ReasonField value={value.reasonCode} onChange={(reasonCode) => onChange({ reasonCode })} />
      {diff.removed.length > 0 && targets.length > 0 && (
        <MoveField
          targets={targets}
          value={value.moveTo}
          onChange={(moveTo) => onChange({ moveTo })}
        />
      )}
      <div className="wk-field">
        <label className="wk-label" htmlFor="tp-chg-note">
          {`Note for ${reviewer}`}
          {value.reasonCode === "OTHER" && <span className="wk-req"> *</span>}
        </label>
        <textarea
          id="tp-chg-note"
          className="wk-textarea"
          rows={3}
          maxLength={500}
          value={value.note}
          onChange={(e) => onChange({ note: e.target.value })}
        />
      </div>
      <span className="wk-help">
        {`Until ${reviewer} answers, the approved plan stays for that day. If it is declined,`
          + " nothing changes."}
      </span>
    </section>
  );
}
