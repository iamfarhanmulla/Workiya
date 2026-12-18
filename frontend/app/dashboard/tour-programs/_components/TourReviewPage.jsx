"use client";

import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import Icon from "@/components/Icon";
import { useToast, ToastContainer } from "@/components/Toast";
import useStableNotify from "@/hooks/useStableNotify";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useCan } from "@/hooks/useCan";
import { useTerminology } from "@/hooks/useTerminology";
import { CompanyScopeProvider } from "@/hooks/companyScope";
import { CompanyGate, NotAvailable } from "@/components/days/DayBits";
import useDayCompany from "@/components/days/useDayCompany";
import useBranches from "@/components/days/useBranches";
import useModuleOff from "@/components/days/useModuleOff";
import { monthLabel, tourWords } from "@/lib/tourPrograms";
import { inSentence, reviewMonthOptions } from "@/lib/tourReview";
import ReviewBody from "./ReviewBody";
import useTourList from "./useTourList";
import { subLine } from "./reviewModel";

function HeaderActions({ list }) {
  const n = list.selection.ids.length;
  return (
    <>
      <select
        className="wk-select wk-tpr-month"
        aria-label="Month"
        value={list.month}
        onChange={(e) => list.setMonth(e.target.value)}
      >
        {reviewMonthOptions().map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
      </select>
      <button type="button" className="wk-btn wk-btn--secondary" onClick={list.exportCsv}>
        <Icon name="download" />
        Export CSV
      </button>
      <button
        type="button"
        className="wk-btn wk-btn--primary"
        disabled={n === 0}
        onClick={list.approve}
      >
        <Icon name="done_all" />
        {`Approve selected (${n})`}
      </button>
    </>
  );
}

// The company's words, ready for the page ({ singular, plural, inSentence forms }).
function pageWords(t) {
  const tour = tourWords(t);
  const raw = (key, fallback) => (t(key) && t(key) !== key ? t(key) : fallback);
  return {
    ...tour,
    singularLow: inSentence(tour.singular),
    clients: inSentence(raw("account.plural", "Clients")),
    visits: raw("activity.plural", "Visits"),
  };
}

// Why the page is not shown: an employee, a person who may not review, or no module.
function blockedText(user, moduleOff, canReview, words) {
  if (!user) return null;
  if (moduleOff) return { title: `${words.plural} are not turned on` };
  if (user.roleCode === "EMPLOYEE" || !canReview) {
    return { title: `Reviewing ${inSentence(words.plural)} is not part of your role` };
  }
  return null;
}

// /dashboard/tour-programs: Managers (with Approve), Company Admins and the Super Admin (with a
// company picked) see every person's plan for a month, approve the clean ones together,
// remind the late ones and answer change requests.
export default function TourReviewPage() {
  const user = useCurrentUser();
  const scope = useDayCompany();
  const { t } = useTerminology(scope.companyId);
  const words = pageWords(t);
  const { toasts, notify } = useStableNotify(useToast());
  const can = useCan();
  const moduleOff = useModuleOff("TOUR_PROGRAMS");
  const blocked = blockedText(user, moduleOff, can("TOUR_PROGRAMS", "APPROVE"), words);
  const on = Boolean(user) && !blocked;
  const list = useTourList(scope, notify, on);
  const branches = useBranches(on && scope.ready, scope.companyId);
  const isManager = user?.roleCode === "MANAGER";
  const crumbs = [{ label: "Field work" }, { label: words.plural }];
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <PageHeader
          title={words.plural}
          sub={subLine(list.data, monthLabel(list.month), isManager)}
          crumbs={crumbs}
        >
          {on && scope.ready && <HeaderActions list={list} />}
        </PageHeader>
        {blocked && <NotAvailable title={blocked.title} />}
        {blocked && user?.roleCode !== "SUPER_ADMIN" && !moduleOff && (
          <Link href="/dashboard/tour-program" className="wk-btn wk-btn--secondary">
            {`Open my ${words.singularLow}`}
          </Link>
        )}
        {on && (
          <CompanyGate scope={scope} what={inSentence(words.plural)}>
            <CompanyScopeProvider value={scope.isSuper ? scope.companyId : null}>
              <ReviewBody
                list={list}
                scope={scope}
                branches={branches}
                words={words}
                notify={notify}
                isManager={isManager}
                t={t}
              />
            </CompanyScopeProvider>
          </CompanyGate>
        )}
      </div>
    </div>
  );
}
