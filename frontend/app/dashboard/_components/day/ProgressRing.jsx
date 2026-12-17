// A small ring: done of total, with the numbers in the middle and a spoken label.
export default function ProgressRing({ done, total, label }) {
  const r = 26;
  const length = 2 * Math.PI * r;
  const pct = total > 0 ? Math.min(1, done / total) : 0;
  return (
    <svg className="wk-rd-ring" viewBox="0 0 64 64" role="img" aria-label={label}>
      <circle className="wk-rd-ring-track" cx="32" cy="32" r={r} />
      <circle
        className="wk-rd-ring-fill"
        cx="32"
        cy="32"
        r={r}
        strokeDasharray={`${length * pct} ${length}`}
        transform="rotate(-90 32 32)"
      />
      <text x="32" y="37" textAnchor="middle" className="wk-rd-ring-text">
        {`${done}/${total}`}
      </text>
    </svg>
  );
}
