"use client";

import { useSelector } from "react-redux";
import { selectUser } from "@/store/authSlice";
import { useTerminology } from "@/hooks/useTerminology";
import StaffDashboard from "./_components/StaffDashboard";
import MyDay from "./_components/MyDay";
import PlatformDashboard from "./_components/platform/PlatformDashboard";
import DashboardHeader from "./_components/staff/DashboardHeader";
import { greeting } from "./_components/dashboardStats";

export default function DashboardPage() {
  const user = useSelector(selectUser);
  const { t } = useTerminology();
  const firstName = user?.firstName || "";

  // WorKiya's own admin sees every company at once.
  if (user?.roleCode === "SUPER_ADMIN") {
    const name = firstName ? `, ${firstName}` : "";
    return (
      <div className="wk-app">
        <div className="wk-main">
          <PlatformDashboard title={`${greeting(new Date().getHours())}${name}`} />
        </div>
      </div>
    );
  }

  // No role yet means the user is still loading: only the greeting until it is known.
  // A field person's My day draws its own page head.
  let body = <DashboardHeader crumb="Overview" firstName={firstName} />;
  if (user?.roleCode === "EMPLOYEE") body = <MyDay t={t} />;
  else if (user) body = <StaffDashboard t={t} roleCode={user.roleCode} firstName={firstName} />;
  return (
    <div className="wk-app">
      <div className="wk-main">{body}</div>
    </div>
  );
}
