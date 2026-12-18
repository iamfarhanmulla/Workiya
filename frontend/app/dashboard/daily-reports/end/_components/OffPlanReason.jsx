import Icon from "@/components/Icon";
import { lowerWord } from "@/app/dashboard/_components/day/dayCardModel";
import { needsOffPlanReason, offPlanCount, offPlanVisits } from "./endDayModel";

// Visits outside the approved monthly plan: which ones, and one reason for them (needed before
// the day can be sent; only days with visits expected ask). plan: the company's word for it.
export default function OffPlanReason({
  day, value, onChange, labels, plan,
}) {
  if (!needsOffPlanReason(day)) return null;
  const count = offPlanCount(day);
  const word = lowerWord(count === 1 ? labels.activity : labels.activities);
  const title = `${count} ${word} not in your ${plan}`;
  const question = count === 1
    ? `Why was this ${word} not in your ${plan}?`
    : `Why were these ${word} not in your ${plan}?`;
  const names = offPlanVisits(day).map((v) => v.client?.name).filter(Boolean).join(", ");
  return (
    <section className="wk-banner wk-banner--warning wk-rd-missed-box" aria-label={title}>
      <Icon name="route-off" size={18} />
      <div className="wk-rd-grow">
        <strong>{title}</strong>
        {names && <div className="wk-rd-muted">{names}</div>}
        <div className="wk-field wk-tpr-offplan">
          <label htmlFor="day-offplan" className="wk-label">
            {question}
          </label>
          <textarea
            id="day-offplan"
            className="wk-textarea"
            rows={2}
            maxLength={300}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      </div>
    </section>
  );
}
