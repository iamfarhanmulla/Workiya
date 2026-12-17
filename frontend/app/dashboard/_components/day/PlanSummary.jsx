import { lowerWord } from "./dayCardModel";
// Today's plan from GET /days/today: how many visits are planned, where, and per client type
// (the company's own type names).
export default function PlanSummary({ plan, labels }) {
  if (!plan || !plan.planned) {
    return <p className="wk-rd-muted">{`No ${lowerWord(labels.activities)} planned today.`}</p>;
  }
  const where = plan.areas?.length ? ` in ${plan.areas.join(", ")}` : "";
  return (
    <div className="wk-rd-plan">
      <p>
        <b>{`${plan.planned} ${plan.planned === 1 ? labels.activity : labels.activities}`}</b>
        {` planned${where}`}
      </p>
      {plan.byType?.length > 0 && (
        <ul className="wk-rd-chips" aria-label="Planned by type">
          {plan.byType.map((b) => (
            <li key={b.code || b.plural} className="wk-rd-chip">{`${b.count} ${b.plural}`}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
