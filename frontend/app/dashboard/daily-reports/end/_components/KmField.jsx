import Icon from "@/components/Icon";
import { fmtKm } from "@/lib/workDays";

function kmNote(day, form) {
  const auto = day.kmAuto;
  const changed = form.km !== "" && auto !== null && auto !== undefined && Number(form.km) !== auto;
  const how = changed
    ? `Changed by you · worked out: ${fmtKm(auto)}`
    : "Worked out from today's locations (straight line)";
  return [how, day.travelMode?.name].filter(Boolean).join(" · ");
}

// Km for the day: the figure worked out from the day's locations, which the person can change.
export default function KmField({ day, form, set }) {
  return (
    <div className="wk-rd-km">
      <Icon name="route" size={26} />
      <div className="wk-rd-grow">
        {form.editingKm ? (
          <div className="wk-field">
            <label htmlFor="day-km" className="wk-label">Km travelled</label>
            <input
              id="day-km"
              className="wk-input"
              type="number"
              inputMode="decimal"
              min="0"
              max="5000"
              step="0.1"
              value={form.km}
              onChange={(e) => set("km")(e.target.value)}
            />
          </div>
        ) : (
          <strong className="wk-rd-km-value">{form.km === "" ? "—" : fmtKm(form.km)}</strong>
        )}
        <small>{kmNote(day, form)}</small>
      </div>
      {!form.editingKm && (
        <button
          type="button"
          className="wk-btn wk-btn--ghost wk-btn--sm"
          onClick={() => set("editingKm")(true)}
        >
          Change
        </button>
      )}
    </div>
  );
}
