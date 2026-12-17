import { travelIcon } from "@/lib/workDays";
import ChoiceTiles from "./ChoiceTiles";
import CompanionPicker from "./CompanionPicker";
import { LEAVE_REASONS } from "./dayCardModel";

function TextInput({
  id, label, value, onChange, max, multiline = false, placeholder,
}) {
  const Tag = multiline ? "textarea" : "input";
  return (
    <div className="wk-field">
      <label htmlFor={id} className="wk-label">{label}</label>
      <Tag
        id={id}
        className={multiline ? "wk-textarea" : "wk-input"}
        rows={multiline ? 2 : undefined}
        maxLength={max}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

// Travel mode and "Working with", for any day spent at work.
export function WorkFields({ form, set, travelModes }) {
  const modes = travelModes.map((m) => ({ value: m.id, label: m.name, icon: travelIcon(m.name) }));
  return (
    <>
      {modes.length > 0 && (
        <ChoiceTiles
          name="travel-mode"
          legend="How are you travelling?"
          options={modes}
          value={form.travelModeId}
          onChange={set("travelModeId")}
          compact
        />
      )}
      <CompanionPicker
        id="day-companions"
        label="Working with"
        value={form.companionIds}
        onChange={set("companionIds")}
      />
    </>
  );
}

// A meeting, office or training day: one line about it.
export function NoteField({ form, set, dayType }) {
  const label = dayType.code === "MEETING" ? "What's the meeting?" : "What are you working on?";
  return (
    <TextInput
      id="day-meeting-note"
      label={label}
      value={form.meetingNote}
      onChange={set("meetingNote")}
      max={300}
    />
  );
}

// Leave or holiday: a reason (leave only) and an optional note for the manager.
export function AwayFields({
  form, set, dayType, reviewer,
}) {
  const isLeave = dayType.countsAs === "LEAVE";
  return (
    <>
      {isLeave && (
        <div className="wk-field">
          <label htmlFor="day-leave-reason" className="wk-label">Reason</label>
          <select
            id="day-leave-reason"
            className="wk-select"
            value={form.leaveReason}
            onChange={(e) => set("leaveReason")(e.target.value)}
          >
            <option value="">Choose a reason</option>
            {LEAVE_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
      )}
      {isLeave && form.leaveReason === "Other" && (
        <TextInput
          id="day-leave-other"
          label="Which reason?"
          value={form.otherReason}
          onChange={set("otherReason")}
          max={100}
        />
      )}
      <TextInput
        id="day-leave-note"
        label={`Note${reviewer ? ` for ${reviewer}` : ""} (optional)`}
        value={form.note}
        onChange={set("note")}
        max={500}
        multiline
      />
    </>
  );
}
