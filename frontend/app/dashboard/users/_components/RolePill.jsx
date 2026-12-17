import { roleTone } from "./userForm";

// The person's role as a coloured pill (the role name is always written out).
export default function RolePill({ user }) {
  if (!user.RoleName) return <span className="wk-muted">—</span>;
  const tone = `wk-pill wk-pill--${roleTone(user)} wk-pill--plain`;
  return <span className={tone}>{user.RoleName}</span>;
}
