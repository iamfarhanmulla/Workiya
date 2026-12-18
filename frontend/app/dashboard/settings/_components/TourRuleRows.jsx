"use client";

import Icon from "@/components/Icon";
import { NumberBox, RuleRow, Toggle } from "./DayRuleRows";
import { CHANGE_HELP, CHANGE_MODES } from "./tourRulesForm";

// value / onChange props for the control of one rule field.
const binder = (rules, set) => (field) => ({
  value: rules[field], onChange: (v) => set(field, v),
});

function ChangeModes({ value, onChange }) {
  return (
    <div className="wk-seg" role="group" aria-label="Changes after approval">
      {CHANGE_MODES.map((m) => (
        <button
          key={m.value}
          type="button"
          aria-pressed={value === m.value}
          onClick={() => onChange(m.value)}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

function VisitTypeSelect({
  value, onChange, types, words,
}) {
  return (
    <select
      className="wk-select wk-tpr-select"
      aria-label={`${words.activity} type for planned ${words.activities}`}
      value={value || ""}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
    >
      <option value="">{`First active ${words.activity} type`}</option>
      {types.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
    </select>
  );
}

// Approval, the send-by day and what happens to changes after approval.
export function TourPlanRules({ rules, set }) {
  const bind = binder(rules, set);
  return (
    <>
      <RuleRow
        id="tpr-approval"
        title="Needs manager approval"
        desc={"Each plan goes to the person's reporting manager in the team tree. Off: the plan"
          + " is final as soon as it is sent."}
      >
        <Toggle label="Needs manager approval" {...bind("approvalRequired")} />
      </RuleRow>
      <RuleRow id="tpr-send" title="Send by" desc="Late plans are marked late, never blocked.">
        <NumberBox
          before="Day"
          label="Send by day"
          unit="of the previous month"
          {...bind("sendByDay")}
        />
      </RuleRow>
      <RuleRow id="tpr-change" title="Changes after approval" desc={CHANGE_HELP[rules.changeMode]}>
        <ChangeModes {...bind("changeMode")} />
      </RuleRow>
    </>
  );
}

// Planned visits made on approval, joint working on the manager's plan, auto-fill.
// words: the company's words in a sentence ({ activity, activities, areas, clients, singular }).
export function TourPlanMore({
  rules, set, activityTypes, words,
}) {
  const bind = binder(rules, set);
  const v = words.activities;
  return (
    <>
      <RuleRow
        id="tpr-create"
        title={`Create planned ${v} on approval`}
        desc={`The approved plan becomes the month's planned ${v} and shows as Today's plan.`
          + " There is no second plan to keep in step."}
      >
        <Toggle label={`Create planned ${v}`} {...bind("createPlannedVisits")} />
        <VisitTypeSelect {...bind("activityTypeId")} types={activityTypes} words={words} />
      </RuleRow>
      <RuleRow
        id="tpr-joint"
        title={`Joint working shows on the manager's ${words.singular} too`}
        desc={`A day planned with the manager is listed on the manager's own ${words.singular}.`}
      >
        <Toggle label="Joint working on the manager's plan" {...bind("jointOnManagerPlan")} />
      </RuleRow>
      <RuleRow
        id="tpr-autofill"
        title="Auto-fill keeps each day within"
        desc={`Auto-fill spreads ${words.clients} over the field days using the visits each one`
          + " needs a month."}
      >
        <NumberBox label="Auto-fill areas a day" unit={words.areas} {...bind("autoFillMaxAreas")} />
      </RuleRow>
    </>
  );
}

function TopCategories({ ids, categories, onEdit }) {
  const picked = categories.filter((c) => ids.includes(c.id));
  return (
    <span className="wk-tpr-tags">
      {picked.length === 0 && <span className="wk-muted">None chosen</span>}
      {picked.map((c) => <span key={c.id} className="wk-tag">{c.name}</span>)}
      <button type="button" className="wk-btn wk-btn--ghost wk-btn--sm" onClick={onEdit}>
        <Icon name="edit" size={16} />
        Edit
        <span className="wk-sr"> top categories</span>
      </button>
    </span>
  );
}

// Soft limits on a month: visits a day, field days, coverage (they never stop sending).
export function TourLimitRules({ rules, set, words }) {
  const bind = binder(rules, set);
  const v = words.activities;
  const num = (field, before, label, unit) => (
    <NumberBox before={before} label={label} unit={unit} {...bind(field)} />
  );
  return (
    <>
      <RuleRow id="tpr-max" title={`Too many ${v} on a field day`} desc="Shown on the day.">
        {num("maxVisitsPerDay", "More than", "Too many visits", v)}
      </RuleRow>
      <RuleRow id="tpr-min" title={`Too few ${v} on a field day`} desc="Catches half-planned days.">
        {num("minVisitsPerDay", "Fewer than", "Too few visits", v)}
      </RuleRow>
      <RuleRow
        id="tpr-fielddays"
        title="Too few field days in the month"
        desc={`Counts days whose day type expects ${v}.`}
      >
        {num("minFieldDays", "Fewer than", "Too few field days", "days")}
      </RuleRow>
      <RuleRow
        id="tpr-coverage"
        title="Low coverage"
        desc={`Planned ${v} compared with what ${words.clients} need, by category.`}
      >
        {num("minCoveragePct", "Below", "Low coverage", "%")}
      </RuleRow>
    </>
  );
}

// Top categories, far-apart areas and the daily report flag for visits outside the plan.
export function TourCheckRules({
  rules, set, categories, words, onEditTop,
}) {
  const bind = binder(rules, set);
  return (
    <>
      <RuleRow
        id="tpr-top"
        title="Top categories under-planned"
        desc={`Lists each ${words.client} in these categories planned fewer times than needed.`}
      >
        <TopCategories ids={rules.topCategoryIds} categories={categories} onEdit={onEditTop} />
      </RuleRow>
      <RuleRow
        id="tpr-far"
        title={`${words.areasTitle} far apart on one day`}
        desc={`Measured between the centres of the ${words.areas}, from saved locations.`}
      >
        <NumberBox
          before="More than"
          label="Areas far apart"
          unit="km"
          step={0.5}
          {...bind("farAreaKm")}
        />
      </RuleRow>
      <RuleRow
        id="tpr-offplan"
        title={`Flag ${words.activities} not in the ${words.singular} in ${words.dailyReports}`}
        desc={"The person gives a reason when ending the day; the manager sees it while approving"
          + ` the ${words.dailyReport}.`}
      >
        <Toggle label="Flag visits not in the plan" {...bind("flagOffPlan")} />
      </RuleRow>
    </>
  );
}
