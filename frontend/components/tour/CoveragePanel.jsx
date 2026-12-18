import Icon from "@/components/Icon";

const pctOf = (part, whole) => (whole ? Math.min(100, Math.round((100 * part) / whole)) : 0);

function Meter({ pct, warn, label }) {
  return (
    <div className={`wk-meter${warn ? " wk-meter--orange" : ""}`} role="img" aria-label={label}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

function CategoryRow({ cat, compact }) {
  const ok = cat.counted >= cat.needed;
  const each = cat.visitsEach !== null && cat.visitsEach !== undefined
    ? ` · ${cat.visitsEach} each` : "";
  return (
    <div className="wk-tp-cov-row">
      <span className="wk-tp-cov-name">
        {cat.name}
        {!compact && <small>{`${cat.clients}${each}`}</small>}
      </span>
      <span className="wk-tp-cov-val">
        {cat.counted}
        <small>{`/${cat.needed}`}</small>
        <Icon
          name={ok ? "check_circle" : "error"}
          size={15}
          className={ok ? "wk-tp-ok" : "wk-tp-warn"}
          label={ok ? "Enough" : "Short"}
        />
      </span>
      <Meter
        pct={pctOf(cat.counted, cat.needed)}
        warn={!ok}
        label={`${cat.name}: ${cat.counted} of ${cat.needed}`}
      />
    </div>
  );
}

function Group({ group, compact }) {
  const name = group.clientType?.plural || "Other clients";
  return (
    <div>
      <div className="wk-tp-cov-grp">
        {name}
        <span>{`${group.counted} of ${group.needed}`}</span>
      </div>
      {group.categories.map((c) => (
        <CategoryRow key={c.id ?? c.name} cat={c} compact={compact} />
      ))}
    </div>
  );
}

// Planned visits against what the clients need: the total, then per client type and category.
// pct null (no visit targets) shows a note instead of a number. children: more sections.
export default function CoveragePanel({
  coverage, title = "Coverage check", sub = "Planned visits vs what your clients need",
  compact = false, children,
}) {
  const hasTargets = coverage && coverage.pct !== null && coverage.pct !== undefined;
  return (
    <section className="wk-card" aria-labelledby="tp-cov-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="tp-cov-title">{title}</h2>
          <div className="wk-card-sub">{sub}</div>
        </div>
      </div>
      <div className="wk-tp-sec">
        {hasTargets ? (
          <>
            <div className="wk-tp-cov-total">
              <b>{`${coverage.pct}%`}</b>
              <span>{`${coverage.counted} of ${coverage.needed} needed visits planned`}</span>
            </div>
            <Meter
              pct={Math.min(100, coverage.pct)}
              warn={false}
              label={`Coverage ${coverage.pct}%`}
            />
            {coverage.groups.map((g) => (
              <Group key={g.clientType?.code || "other"} group={g} compact={compact} />
            ))}
          </>
        ) : (
          <p className="wk-muted">No visit targets are set for these clients yet.</p>
        )}
      </div>
      {children}
    </section>
  );
}
