import ChoiceTiles from "@/app/dashboard/_components/day/ChoiceTiles";

const STAYS = [
  { value: "HQ", label: "At HQ", icon: "home_pin" },
  { value: "OUTSTATION", label: "Out-station", icon: "hotel" },
];

// Where the person stays tonight and an optional highlight of the day.
export default function StayHighlight({ form, set }) {
  return (
    <>
      <ChoiceTiles
        name="day-stay"
        legend="Where are you staying tonight?"
        options={STAYS}
        value={form.stay}
        onChange={set("stay")}
        compact
      />
      <div className="wk-field">
        <label htmlFor="day-highlight" className="wk-label">
          Highlight of the day
          <span className="wk-rd-muted"> (optional)</span>
        </label>
        <input
          id="day-highlight"
          className="wk-input"
          maxLength={500}
          value={form.highlight}
          onChange={(e) => set("highlight")(e.target.value)}
        />
      </div>
    </>
  );
}
