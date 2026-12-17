"use client";

import PageHeader from "@/components/PageHeader";
import { greeting } from "../dashboardStats";

const TODAY_FORMAT = {
  weekday: "long", day: "numeric", month: "short", year: "numeric",
};

// The dashboards' page head: "Dashboards › {crumb}", a greeting with the first name
// highlighted and today's date, followed by an optional one-line summary.
export default function DashboardHeader({
  crumb, firstName, detail, children,
}) {
  const now = new Date();
  const title = (
    <>
      {/* Time-of-day text differs between the prerendered HTML and the browser. */}
      <span suppressHydrationWarning>{`${greeting(now.getHours())}${firstName ? ", " : ""}`}</span>
      {firstName && <span className="wk-hl">{firstName}</span>}
    </>
  );
  const sub = (
    <span suppressHydrationWarning>
      {`${now.toLocaleDateString("en-IN", TODAY_FORMAT)}${detail ? ` · ${detail}` : ""}`}
    </span>
  );
  return (
    <PageHeader title={title} sub={sub} crumbs={[{ label: "Dashboards" }, { label: crumb }]}>
      {children}
    </PageHeader>
  );
}
