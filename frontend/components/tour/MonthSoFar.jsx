import { fmtDayList, monthLabel } from "@/lib/tourPrograms";
import { monthSoFar } from "./tourModel";

// "<Month> so far": visits done on the approved field days already past. Only the numbers
// the days carry (planned and done); nothing is shown before the first such day.
export default function MonthSoFar({ program }) {
  const sofar = monthSoFar(program);
  if (!sofar || !sofar.planned) return null;
  const pct = Math.round((100 * sofar.done) / sofar.planned);
  const range = sofar.from === sofar.to ? fmtDayList([sofar.from])
    : `${Number(sofar.from.slice(8))} to ${fmtDayList([sofar.to])}`;
  return (
    <section className="wk-card" aria-labelledby="tp-sofar-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="tp-sofar-title">
            {`${monthLabel(program.month, true)} so far`}
          </h2>
          <div className="wk-card-sub">{range}</div>
        </div>
      </div>
      <div className="wk-tp-sec">
        <div className="wk-tp-cov-total">
          <b>{`${pct}%`}</b>
          <span>{`${sofar.done} visits done · ${sofar.planned} planned`}</span>
        </div>
        <div className="wk-meter" role="img" aria-label={`${pct}% of planned visits done`}>
          <span style={{ width: `${Math.min(100, pct)}%` }} />
        </div>
      </div>
    </section>
  );
}
