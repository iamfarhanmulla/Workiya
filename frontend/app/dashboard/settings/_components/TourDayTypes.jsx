"use client";

import Icon from "@/components/Icon";
import { COUNTS_AS, WEEKDAYS } from "./dayRulesForm";

const yesNo = (value) => (value ? "Yes" : "No");
const countsLabel = (value) => COUNTS_AS.find((c) => c.value === value)?.label || value || "—";

// "Sunday" / "Saturday, Sunday" from the Daily report rules' week off days (0 = Sunday).
export function weekOffText(weekOff = []) {
  const names = WEEKDAYS.filter((d) => weekOff.includes(d.value)).map((d) => d.label);
  return names.length ? names.join(", ") : "None";
}

// Read only: the day types a person can plan (they come from the Daily report settings).
// data: GET /day-rules ({ rules, dayTypes }) or null; failed: it could not be read.
export default function TourDayTypes({ data, failed, editable }) {
  const types = (data?.dayTypes || []).filter((d) => d.isActive !== false);
  return (
    <div className="wk-dr-block" id="tour-day-types">
      <div className="wk-dr-block-hd">
        <h3 className="wk-dr-block-title">Day types in the plan</h3>
        {editable && (
          <a className="wk-lnk" href="#day-rules">
            Edit day types
            <Icon name="arrow_forward" size={16} />
          </a>
        )}
      </div>
      <p className="wk-card-bd wk-help wk-tpr-note">
        Day types come from the Daily report settings. A holiday is planned with the Holiday day
        type. Field days are the day types that expect visits.
      </p>
      {failed && <p className="wk-card-bd wk-muted">The day types could not be read.</p>}
      {types.length > 0 && (
        <div className="wk-table-wrap">
          <table className="wk-table wk-tpr-types">
            <thead>
              <tr>
                {["Day type", "Field day (visits expected)", "Counts as", "Shown to reps"]
                  .map((h) => <th key={h} scope="col">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {types.map((d) => (
                <tr key={d.id}>
                  <td><span className="wk-tag">{d.name}</span></td>
                  <td>{yesNo(d.visitsExpected)}</td>
                  <td>{countsLabel(d.countsAs)}</td>
                  <td>{yesNo(d.shownToReps)}</td>
                </tr>
              ))}
              <tr>
                <td><span className="wk-tag">Week off</span></td>
                <td colSpan={3}>
                  {`${weekOffText(data?.rules?.weekOff ?? [0])} (cannot be planned)`}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
