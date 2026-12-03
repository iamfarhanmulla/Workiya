import { ActiveState } from "@/components/PersonCell";
import { EXPIRED, inviteLabel, inviteState } from "./inviteStatus";

// The Status cell: a pending invite's pill, otherwise Active / Inactive.
export default function InviteStatusPill({ row }) {
  const state = inviteState(row);
  if (!state) return <ActiveState isActive={row.IsActive} />;
  const expired = state === EXPIRED;
  return (
    <span className={`wk-pill ${expired ? "wk-pill--missed" : "wk-pill--pending"}`}>
      <span className="material-symbols-outlined wk-icon--sm" aria-hidden="true">
        {expired ? "timer_off" : "schedule_send"}
      </span>
      {inviteLabel(row)}
    </span>
  );
}
