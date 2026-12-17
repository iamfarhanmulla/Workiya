"use client";

import { useCurrentUser } from "@/hooks/useCurrentUser";
import MyDailyReports from "./_components/mine/MyDailyReports";
import TeamDailyReports from "./_components/review/TeamDailyReports";

// A field person sees their own daily reports; managers, admins and the Super Admin review
// their team's.
export default function DailyReportsPage() {
  const user = useCurrentUser();
  if (!user) return null;
  if (user.roleCode === "EMPLOYEE") return <MyDailyReports />;
  return <TeamDailyReports />;
}
