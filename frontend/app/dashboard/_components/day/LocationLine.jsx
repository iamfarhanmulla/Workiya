import Icon from "@/components/Icon";

function foundText(checkIn, place) {
  const accuracy = checkIn.accuracyM ? ` · accurate to ${checkIn.accuracyM} m` : "";
  return `${place} location found${accuracy}`;
}

// Live location status under a start / end button. geo: useDayLocation(); what: "Starting"
// or "Ending" (shown in the found line).
export default function LocationLine({ geo, what = "Your" }) {
  if (geo.checkIn) {
    return (
      <p className="wk-rd-loc wk-rd-loc--ok" role="status">
        <span className="wk-rd-dot" aria-hidden="true" />
        {foundText(geo.checkIn, what)}
      </p>
    );
  }
  if (geo.error) {
    return (
      <div className="wk-rd-loc wk-rd-loc--bad" role="alert">
        <Icon name="location_off" size={16} />
        <span>{geo.error}</span>
        <button type="button" className="wk-btn wk-btn--secondary wk-btn--xs" onClick={geo.locate}>
          Try again
        </button>
      </div>
    );
  }
  return (
    <p className="wk-rd-loc" role="status">
      <Icon name="my_location" size={16} />
      {geo.locating ? "Finding your location…" : "Location not picked up yet"}
    </p>
  );
}
