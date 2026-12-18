"use client";

import Icon from "@/components/Icon";
import { SkeletonRows } from "@/components/DataStates";
import ChoiceTiles from "@/app/dashboard/_components/day/ChoiceTiles";
import AreaChips from "./AreaChips";
import ChangeSection from "./ChangeSection";
import ClientPicker from "./ClientPicker";
import { DayComments } from "./DayView";
import JointField from "./JointField";
import usePlanForm from "./usePlanForm";

const joinAnd = (names) => (names.length > 1
  ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]);

function FieldPart({ f, clientsData, rules }) {
  if (!clientsData) return <SkeletonRows rows={4} />;
  const names = f.chosenAreas.map((a) => a.name);
  return (
    <>
      <AreaChips
        stats={f.stats}
        value={f.form.areaIds}
        onChange={(areaIds) => f.set({ areaIds })}
        maxAreas={rules?.autoFillMaxAreas ?? 2}
        farKm={rules?.farAreaKm ?? 15}
      />
      <ClientPicker
        rows={f.rows}
        areaIds={f.form.areaIds}
        title={names.length ? `Clients in ${joinAnd(names)}` : "All your clients"}
        maxPerDay={rules?.maxVisitsPerDay}
        onToggle={f.toggleClient}
      />
    </>
  );
}

function NoteField({ f, reviewer }) {
  return (
    <div className="wk-field">
      <label className="wk-label" htmlFor="tp-day-note">
        Notes for this day
        <span className="wk-help">{` (optional, ${reviewer} sees them)`}</span>
      </label>
      <textarea
        id="tp-day-note"
        className="wk-textarea"
        rows={2}
        maxLength={300}
        value={f.form.note}
        onChange={(e) => f.set({ note: e.target.value })}
      />
    </div>
  );
}

function EditFooter({
  f, day, busy, nextDate, onClose, onSave, onClear,
}) {
  const ready = Boolean(f.form.dayTypeId);
  return (
    <div className="wk-tp-drawer-ft">
      {day.planned && (
        <button
          type="button"
          className="wk-btn wk-btn--ghost wk-btn--ghost-danger"
          disabled={busy}
          onClick={onClear}
        >
          <Icon name="ink_eraser" />
          Clear day
        </button>
      )}
      <span className="wk-tp-sp" />
      <button type="button" className="wk-btn wk-btn--secondary" onClick={onClose}>Cancel</button>
      {nextDate && (
        <button
          type="button"
          className="wk-btn wk-btn--secondary"
          disabled={busy || !ready}
          onClick={() => onSave(f.body, true)}
        >
          Save &amp; next day
          <Icon name="chevron_right" />
        </button>
      )}
      <button
        type="button"
        className="wk-btn wk-btn--primary"
        disabled={busy || !ready}
        onClick={() => onSave(f.body, false)}
      >
        <Icon name="check" />
        Save
      </button>
    </div>
  );
}

function ChangeFooter({
  f, busy, pending, onClose, onRequestChange,
}) {
  return (
    <div className="wk-tp-drawer-ft">
      {!f.changed && <span className="wk-help">Change the day first.</span>}
      <span className="wk-tp-sp" />
      <button type="button" className="wk-btn wk-btn--secondary" onClick={onClose}>Cancel</button>
      <button
        type="button"
        className="wk-btn wk-btn--primary"
        disabled={busy || pending || !f.changeReady}
        onClick={() => onRequestChange(f.changeBody)}
      >
        <Icon name="send" />
        Send change request
      </button>
    </div>
  );
}

// The Plan a day form (mode "edit") or the change request form (mode "change") for one day,
// with its footer. onSave(body, goNext), onClear(), onRequestChange(body).
export default function PlanForm(props) {
  const {
    program, day, mode, dayTypes, clientsData, jointOptions, rules, reviewer, prefill,
  } = props;
  const f = usePlanForm({
    program, day, dayTypes, clientsData, prefill,
  });
  const pending = day.changeRequest?.status === "PENDING";
  const typeOptions = dayTypes.map((t) => ({ value: t.id, label: t.name, icon: t.icon }));
  return (
    <>
      <div className="wk-tp-drawer-bd">
        <DayComments comments={day.comments} />
        <ChoiceTiles
          name="tp-day-type"
          legend="Day type"
          options={typeOptions}
          value={f.form.dayTypeId}
          onChange={(dayTypeId) => f.set({ dayTypeId })}
        />
        {f.field && <FieldPart f={f} clientsData={clientsData} rules={rules} />}
        <JointField
          options={jointOptions}
          on={f.form.jointOn}
          userId={f.form.jointUserId}
          alsoOnTheirPlan={rules?.jointOnManagerPlan}
          onChange={({ on, userId }) => f.set({ jointOn: on, jointUserId: userId })}
        />
        <NoteField f={f} reviewer={reviewer} />
        {mode === "change" && (
          <ChangeSection
            before={f.before}
            after={f.after}
            diff={f.diff}
            targets={f.targets}
            value={f.change}
            onChange={f.setChange}
            reviewer={reviewer}
            pending={pending}
          />
        )}
      </div>
      {mode === "change"
        ? <ChangeFooter {...props} f={f} pending={pending} />
        : <EditFooter {...props} f={f} />}
    </>
  );
}
