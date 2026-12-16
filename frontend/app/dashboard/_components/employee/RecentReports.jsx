import Icon from "@/components/Icon";
import { REVIEW_STATUS, StatusPill } from "@/components/status";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import CardHead from "./CardHead";
import { fmtDayTime } from "./myDayStats";

const TILE = {
  Approved: { icon: "check", tone: "ok" },
  Pending: { icon: "hourglass_top", tone: "or" },
  Rejected: { icon: "undo", tone: "rd" },
};

function ReportItem({ report }) {
  const tile = TILE[report.reviewStatus] || TILE.Pending;
  const sentBack = report.reviewStatus === "Rejected" && report.reviewComment;
  const meta = [fmtDayTime(report.submittedAtUtc), sentBack ? `“${report.reviewComment}”` : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="wk-li">
      <span className={`wk-tile wk-tile--${tile.tone}`} aria-hidden="true">
        <Icon name={tile.icon} />
      </span>
      <div className="wk-li-main">
        <b>{report.accountName || report.activityTitle || "Report"}</b>
        <small>{meta}</small>
      </div>
      <StatusPill status={report.reviewStatus} map={REVIEW_STATUS} />
    </li>
  );
}

function Body({ list }) {
  if (list.loading) return <SkeletonRows rows={5} />;
  if (list.error) {
    return (
      <div className="wk-card-bd">
        <LoadError what="your reports" onRetry={list.reload} />
      </div>
    );
  }
  if (!list.data?.length) {
    return (
      <EmptyState
        icon="description"
        title="No reports yet"
        text="Reports you send after a visit show here with their review status."
      />
    );
  }
  return (
    <ul className="wk-card-bd wk-myday-list">
      {list.data.map((r) => <ReportItem key={r.id} report={r} />)}
    </ul>
  );
}

// "My recent reports": the last few reports the person sent and where each one stands.
export default function RecentReports({ list, count }) {
  return (
    <section className="wk-card" aria-labelledby="myday-reports-title">
      <CardHead id="myday-reports-title" title="My recent reports" sub={`Last ${count} you sent`} />
      <Body list={list} />
    </section>
  );
}
