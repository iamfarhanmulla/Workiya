"use client";

import { useCurrentUser } from "@/hooks/useCurrentUser";
import MyAttendance from "./_components/mine/MyAttendance";
import TeamAttendance from "./_components/team/TeamAttendance";

// A field person sees their own month; managers, admins and the Super Admin see the team grid.
export default function AttendancePage() {
  const user = useCurrentUser();
  if (!user) return null;
  if (user.roleCode === "EMPLOYEE") return <MyAttendance />;
  return <TeamAttendance />;
}
