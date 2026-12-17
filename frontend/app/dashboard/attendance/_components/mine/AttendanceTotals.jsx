const TILES = [
  { key: "present", label: "Present", tone: "success" },
  { key: "half", label: "Half day", tone: "warning" },
  { key: "leave", label: "Leave", tone: "info" },
  { key: "absent", label: "Absent", tone: "danger" },
];

// The month's totals, straight from the API.
export default function AttendanceTotals({ totals }) {
  return (
    <ul className="wk-rd-totals" aria-label="This month">
      {TILES.map((tile) => (
        <li key={tile.key} className={`wk-rd-total wk-rd-total--${tile.tone}`}>
          <b>{totals?.[tile.key] ?? 0}</b>
          <small>{tile.label}</small>
        </li>
      ))}
    </ul>
  );
}
