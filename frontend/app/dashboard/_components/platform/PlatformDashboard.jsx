"use client";

import { useState } from "react";
import { useSelector } from "react-redux";
import Link from "next/link";
import Icon from "@/components/Icon";
import PageHeader from "@/components/PageHeader";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import useStableNotify from "@/hooks/useStableNotify";
import { useTerminology } from "@/hooks/useTerminology";
import { selectUser } from "@/store/authSlice";
import CompaniesTable from "@/app/dashboard/companies/_components/CompaniesTable";
import CompanyFormModal from "@/app/dashboard/companies/_components/CompanyFormModal";
import NeedsAttention from "./NeedsAttention";
import PlanMix from "./PlanMix";
import PlatformKpis from "./PlatformKpis";
import RecentActivity from "./RecentActivity";
import WeeklyVisitsChart from "./WeeklyVisitsChart";
import { estimatedRevenue, fmt, needingCount } from "./platformStats";
import usePlatformDashboard from "./usePlatformDashboard";

const SHORT_LIST = 5;
const CRUMBS = [{ label: "Platform" }, { label: "Overview" }];
const DEFAULT_SUB = "Here is how WorKiya is doing across all companies";

// Companies needing attention first, then the newest.
function shortList(companies) {
  const needing = companies.filter((c) => (c.Attention || []).length > 0);
  const rest = companies.filter((c) => !(c.Attention || []).length);
  return [...needing, ...rest].slice(0, SHORT_LIST);
}

// The greeting with the user's first name under the highlighter stroke.
function Greeting({ title }) {
  const first = useSelector(selectUser)?.firstName;
  if (!first || !title.endsWith(first)) return title;
  return (
    <>
      {title.slice(0, -first.length)}
      <span className="wk-hl">{first}</span>
    </>
  );
}

// "Wednesday, 16 December · 8,420 activities completed across 12 companies this month, 3 need you."
function subLine(totals, needing, t) {
  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long", day: "numeric", month: "long",
  });
  const done = `${fmt(totals.visitsThisMonth)} ${t("activity.plural").toLowerCase()} completed`;
  const across = `across ${fmt(totals.activeCompanies)} companies this month`;
  const who = needing === 1 ? "company needs" : "companies need";
  const need = needing > 0 ? `${needing} ${who} you` : "nothing needs you";
  return `${today} · ${done} ${across}, ${need}.`;
}

function CompaniesCard({ companies }) {
  return (
    <section className="wk-card" aria-labelledby="companies-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="companies-title">Companies</h2>
          <p className="wk-card-sub">Needing attention first</p>
        </div>
        <Link className="wk-lnk" href="/dashboard/companies">
          {`See all ${companies.length}`}
          <Icon name="arrow_forward" size={16} />
        </Link>
      </div>
      <CompaniesTable companies={shortList(companies)} />
    </section>
  );
}

function Body({ dash, t, needing }) {
  const { overview: { data }, companies, plans } = dash;
  const revenue = plans.data ? estimatedRevenue(companies.items, plans.data) : null;
  return (
    <>
      <PlatformKpis overview={data} attention={needing} revenue={revenue} t={t} />
      <div className="wk-pd-row wk-pd-row--31">
        <WeeklyVisitsChart weeks={data.weekly} t={t} />
        <PlanMix companies={companies.items} />
      </div>
      <div className="wk-pd-row">
        <CompaniesCard companies={companies.items} />
      </div>
      <div className="wk-pd-row wk-pd-row--2">
        <NeedsAttention companies={companies.items} onResend={dash.resend} busyKey={dash.busyKey} />
        <RecentActivity items={data.recent} />
      </div>
    </>
  );
}

function Header({ title, sub, onAdd }) {
  return (
    <PageHeader title={<Greeting title={title} />} sub={sub} crumbs={CRUMBS}>
      <button type="button" className="wk-btn wk-btn--soft" onClick={onAdd}>
        <Icon name="add_business" />
        Add company
      </button>
    </PageHeader>
  );
}

// The Super Admin's dashboard: how WorKiya is doing across every company.
export default function PlatformDashboard({ title }) {
  const { toasts, notify } = useStableNotify(useToast());
  const { t } = useTerminology();
  const dash = usePlatformDashboard(notify);
  const [adding, setAdding] = useState(false);
  const { overview, companies, plans } = dash;
  // Plans only feed the revenue estimate: wait for the first answer, not for reloads.
  const ready = overview.data && !companies.loading && !(plans.loading && !plans.data);
  const needing = needingCount(companies.items);
  return (
    <>
      <ToastContainer toasts={toasts} />
      <Header
        title={title}
        sub={ready ? subLine(overview.data.totals, needing, t) : DEFAULT_SUB}
        onAdd={() => setAdding(true)}
      />
      {overview.error && (
        <LoadError what="the overview" detail={` ${overview.error}`} onRetry={dash.reloadAll} />
      )}
      {!overview.error && !ready && <SkeletonRows rows={6} tiles />}
      {!overview.error && ready && <Body dash={dash} t={t} needing={needing} />}
      {adding && (
        <CompanyFormModal
          company={null}
          onClose={() => setAdding(false)}
          showToast={notify}
          onSaved={(message) => {
            setAdding(false);
            notify(message);
            dash.reloadAll();
          }}
        />
      )}
    </>
  );
}
