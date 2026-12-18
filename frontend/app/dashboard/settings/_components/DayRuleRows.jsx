"use client";

import { WEEKDAYS } from "./dayRulesForm";

// value / onChange props for the control of one rule field.
const binder = (rules, set) => (field) => ({
  value: rules[field], onChange: (v) => set(field, v),
});

// One setting: title and help on the left, the control on the right.
export function RuleRow({
  id, title, desc, children,
}) {
  return (
    <div className="wk-dr-rule">
      <div>
        <div className="wk-dr-rule-title" id={`${id}-label`}>{title}</div>
        {desc && <div className="wk-card-sub">{desc}</div>}
      </div>
      <div className="wk-dr-rule-ctl">{children}</div>
    </div>
  );
}

export function NumberBox({
  label, value, onChange, unit, step = 1, before,
}) {
  return (
    <label className="wk-dr-num">
      {before && <span className="wk-muted">{before}</span>}
      <input
        className="wk-input"
        type="number"
        min="0"
        step={step}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {unit && <span className="wk-muted">{unit}</span>}
    </label>
  );
}

function TimeBox({
  label, value, onChange, before,
}) {
  return (
    <label className="wk-dr-num">
      <span className="wk-muted">{before}</span>
      <input
        className="wk-input"
        type="time"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function Toggle({ label, value, onChange }) {
  return (
    <label className="wk-switch">
      <input
        type="checkbox"
        aria-label={label}
        checked={Boolean(value)}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

function WeekOff({ value, onChange }) {
  const flip = (day) => onChange(value.includes(day)
    ? value.filter((d) => d !== day) : [...value, day].sort());
  return (
    <div className="wk-dr-week" role="group" aria-label="Week off days">
      {WEEKDAYS.map((d) => (
        <button
          key={d.value}
          type="button"
          className="wk-dr-weekday"
          aria-pressed={value.includes(d.value)}
          aria-label={d.label}
          title={d.label}
          onClick={() => flip(d.value)}
        >
          {d.short}
        </button>
      ))}
    </div>
  );
}

export function WorkingDayRules({ rules, set }) {
  const bind = binder(rules, set);
  return (
    <>
      <RuleRow id="dr-weekoff" title="Week off" desc="No report is expected on these days">
        <WeekOff {...bind("weekOff")} />
      </RuleRow>
      <RuleRow
        id="dr-late"
        title="Late start"
        desc="Starting the day after this time is marked late"
      >
        <TimeBox before="after" label="Late start after" {...bind("lateAfter")} />
      </RuleRow>
      <RuleRow
        id="dr-hours"
        title="Full day and half day"
        desc="Hours between starting and ending the day"
      >
        <NumberBox
          before="full day"
          label="Full day hours"
          unit="h"
          step={0.5}
          {...bind("fullDayHours")}
        />
        <NumberBox
          before="half day"
          label="Half day hours"
          unit="h"
          step={0.5}
          {...bind("halfDayHours")}
        />
      </RuleRow>
      <RuleRow
        id="dr-close"
        title="Forgot to end the day"
        desc="Close it automatically at this time and ask the rep to send it next morning"
      >
        <TimeBox before="at" label="Auto close at" {...bind("autoCloseAt")} />
      </RuleRow>
    </>
  );
}

export function SendingRules({ rules, set }) {
  const bind = binder(rules, set);
  return (
    <>
      <RuleRow
        id="dr-within"
        title="Send within"
        desc="After this, the report locks. The manager can unlock it."
      >
        <NumberBox label="Send within days" unit="days" {...bind("sendWithinDays")} />
      </RuleRow>
      <RuleRow id="dr-edit" title="Rep can edit after sending" desc="Until the manager reviews it">
        <Toggle label="Rep can edit after sending" {...bind("editAfterSend")} />
      </RuleRow>
      <RuleRow
        id="dr-who"
        title="Who reviews"
        desc={"The person each rep reports to. If that manager is away, the next manager up"
          + " can review."}
      >
        <span className="wk-tag">Reports to (direct manager)</span>
      </RuleRow>
      <RuleRow
        id="dr-yesterday"
        title="Finish yesterday before starting today"
        desc="A rep with an unsent day is asked to send it before starting a new one"
      >
        <Toggle label="Finish yesterday first" {...bind("finishYesterdayFirst")} />
      </RuleRow>
    </>
  );
}

export function LocationRules({ rules, set }) {
  const bind = binder(rules, set);
  return (
    <>
      <RuleRow
        id="dr-loc"
        title="Location at start and end of day"
        desc="Needed for day types that need a location. Not asked for leave and holiday."
      >
        <Toggle label="Location at start and end of day" {...bind("locationRequired")} />
      </RuleRow>
      <RuleRow
        id="dr-far"
        title="Flag a visit far from the client"
        desc="When the check-in is further than this from the client's saved location"
      >
        <NumberBox label="Far visit metres" unit="metres" {...bind("farVisitMeters")} />
      </RuleRow>
      <RuleRow
        id="dr-km"
        title="Travel km"
        desc="Worked out from the day's locations. The rep can change it; the manager sees a flag."
      >
        <Toggle label="Work out travel km" {...bind("kmAuto")} />
      </RuleRow>
    </>
  );
}
