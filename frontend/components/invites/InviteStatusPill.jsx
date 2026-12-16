import Icon from "@/components/Icon";
import { ActiveState } from "@/components/PersonCell";
import {
  EXPIRED, NOT_SENT, hasTemporaryPassword, inviteLabel, inviteState,
} from "./inviteStatus";

const LOOKS = {
  [EXPIRED]: ["wk-pill--missed", "timer_off"],
  [NOT_SENT]: ["wk-pill--neutral", "hourglass_top"],
};

// The icon marks the pill, so the plain variant drops the dot.
function Pill({ tone, icon, children }) {
  return (
    <span className={`wk-pill wk-pill--plain ${tone}`}>
      <Icon name={icon} size={14} />
      {children}
    </span>
  );
}

// The Status cell: a pending invite's pill, "Temporary password" until the person picks their
// own, otherwise Active / Inactive.
export default function InviteStatusPill({ row }) {
  const state = inviteState(row);
  if (state) {
    const [tone, icon] = LOOKS[state] || ["wk-pill--pending", "schedule_send"];
    return <Pill tone={tone} icon={icon}>{inviteLabel(row)}</Pill>;
  }
  if (hasTemporaryPassword(row)) {
    return <Pill tone="wk-pill--review" icon="key">Temporary password</Pill>;
  }
  return <ActiveState isActive={row.IsActive} />;
}
