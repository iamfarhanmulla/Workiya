import ComingSoon from "@/components/ComingSoon";

export const metadata = { title: "Leaves · Workiya" };

const POINTS = [
  {
    icon: "beach_access",
    title: "Ask for leave",
    text: "People ask for leave from the app and follow its status.",
  },
  {
    icon: "how_to_reg",
    title: "Approve with a comment",
    text: "Managers approve or turn down each request with a comment.",
  },
  {
    icon: "calendar_month",
    title: "Balances and calendar",
    text: "Leave left per person and a calendar of who is away.",
  },
  {
    icon: "event_busy",
    title: "Plans stay honest",
    text: "Planned work is flagged when the person it is for is on leave.",
  },
];

export default function LeavesPage() {
  return (
    <ComingSoon
      title="Leaves"
      sub="Leave requests and approvals"
      crumbs={[{ label: "Attendance" }, { label: "Leaves" }]}
      icon="beach_access"
      points={POINTS}
    />
  );
}
