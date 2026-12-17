import ComingSoon from "@/components/ComingSoon";

export const metadata = { title: "Attendance · Workiya" };

const POINTS = [
  {
    icon: "fingerprint",
    title: "Start and end the day",
    text: "People start and end their day from their phone, with the location saved.",
  },
  {
    icon: "event_available",
    title: "A daily view",
    text: "Each person's day shows as present, late, half day or absent.",
  },
  {
    icon: "groups",
    title: "Team and company",
    text: "Managers see their team's attendance; admins see the whole company.",
  },
  {
    icon: "download",
    title: "Monthly export",
    text: "Download a month of attendance for payroll.",
  },
];

export default function AttendancePage() {
  return (
    <ComingSoon
      title="Attendance"
      sub="Day start and day end for the field team"
      icon="schedule"
      points={POINTS}
    />
  );
}
