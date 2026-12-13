"use client";

import { useState } from "react";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import useStableNotify from "@/hooks/useStableNotify";
import CompaniesTable from "@/app/dashboard/companies/_components/CompaniesTable";
import CompanyFormModal from "@/app/dashboard/companies/_components/CompanyFormModal";
import NeedsAttention from "./NeedsAttention";
import PlatformKpis from "./PlatformKpis";
import RecentActivity from "./RecentActivity";
import WeeklyVisitsChart from "./WeeklyVisitsChart";
import usePlatformDashboard from "./usePlatformDashboard";

const SHORT_LIST = 5;

// Companies needing attention first, then the newest.
function shortList(companies) {
  const needing = companies.filter((c) => (c.Attention || []).length > 0);
  const rest = companies.filter((c) => !(c.Attention || []).length);
  return [...needing, ...rest].slice(0, SHORT_LIST);
}

function CompaniesCard({ companies }) {
  return (
    <section className="wk-card" aria-labelledby="companies-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="companies-title">Companies</h2>
        <Link href="/dashboard/companies">{`See all ${companies.length}`}</Link>
      </div>
      <CompaniesTable companies={shortList(companies)} />
    </section>
  );
}

function Body({ dash }) {
  const { overview, companies } = dash;
  if (overview.error) {
    return <LoadError what="the overview" detail={` ${overview.error}`} onRetry={dash.reloadAll} />;
  }
  if (!overview.data || companies.loading) return <SkeletonRows rows={6} tiles />;
  const needing = companies.items.filter((c) => (c.Attention || []).length > 0).length;
  return (
    <>
      <PlatformKpis totals={overview.data.totals} attention={needing} />
      <div className="wk-platform-grid">
        <NeedsAttention companies={companies.items} onResend={dash.resend} busyKey={dash.busyKey} />
        <WeeklyVisitsChart weeks={overview.data.weekly} />
        <RecentActivity items={overview.data.recent} />
      </div>
      <CompaniesCard companies={companies.items} />
    </>
  );
}

// The Super Admin's dashboard: how WorKiya is doing across every company.
export default function PlatformDashboard({ title }) {
  const { toasts, notify } = useStableNotify(useToast());
  const dash = usePlatformDashboard(notify);
  const [adding, setAdding] = useState(false);
  return (
    <>
      <ToastContainer toasts={toasts} />
      <PageHeader title={title} sub="Here is how WorKiya is doing across all companies">
        <button type="button" className="wk-btn wk-btn--primary" onClick={() => setAdding(true)}>
          <span className="material-symbols-outlined" aria-hidden="true">add_business</span>
          Add company
        </button>
      </PageHeader>
      <Body dash={dash} />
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
