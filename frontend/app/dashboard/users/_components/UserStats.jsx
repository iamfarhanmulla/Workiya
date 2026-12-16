import StatStrip from "@/components/StatStrip";
import { userCounts } from "./userForm";

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// The numbers above the list, all counted from the loaded users.
export function userStrip(users) {
  const c = userCounts(users);
  return [
    {
      label: "All users",
      value: c.total,
      icon: "group",
      tone: "acc",
      note: `in ${plural(c.companies, "company", "companies")}`,
    },
    {
      label: "Admins & managers",
      value: c.admins + c.managers,
      icon: "supervisor_account",
      tone: "gr",
      note: `${plural(c.admins, "admin", "admins")} · ${plural(c.managers, "manager", "managers")}`,
    },
    {
      label: "Waiting to join",
      value: c.waiting,
      icon: "schedule_send",
      tone: "gr",
      note: c.expired > 0 ? `${c.expired} expired` : "no password yet",
      noteTone: c.expired > 0 ? "down" : undefined,
    },
    {
      label: "Temporary password",
      value: c.tempPassword,
      icon: "key",
      tone: "gr",
      note: "must change it",
    },
  ];
}

export default function UserStats({ users }) {
  return <StatStrip label="Users at a glance" items={userStrip(users)} />;
}
