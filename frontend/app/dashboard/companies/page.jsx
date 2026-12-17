"use client";

import { ToastContainer } from "@/components/Toast";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ListBody } from "@/components/DataStates";
import Icon from "@/components/Icon";
import ListToolbar from "@/components/ListToolbar";
import PageHeader from "@/components/PageHeader";
import Paged from "@/components/Paged";
import StatStrip from "@/components/StatStrip";
import Tabs, { tabPanelProps } from "@/components/Tabs";
import usePlanOptions from "@/hooks/usePlanOptions";
import { INDUSTRY_LABELS, MODULE_SHORT } from "@/lib/platform";
import CompaniesTable from "./_components/CompaniesTable";
import CompanyFormModal from "./_components/CompanyFormModal";
import CompanyViewModal from "./_components/CompanyViewModal";
import useCompaniesPage from "./_components/useCompaniesPage";
import { COMPANY_VIEWS, PLAN_OPTIONS, viewCounts } from "./_components/companyForm";
import { companyStrip } from "./_components/companyStats";

const toOptions = (labels) => Object.entries(labels).map(([value, label]) => ({ value, label }));
const TABS_ID = "companies-view";
const CRUMBS = [{ label: "Platform" }, { label: "Companies" }];

// All / Active / Needs attention / Inactive, each with its count.
function ViewTabs({ page }) {
  const counts = viewCounts(page.companies.items);
  return (
    <Tabs
      label="Show companies"
      idPrefix={TABS_ID}
      active={page.filters.view}
      onChange={page.setFilter("view")}
      items={COMPANY_VIEWS.map((v) => ({ key: v.value, label: v.label, count: counts[v.value] }))}
    />
  );
}

function CompanyFilters({ page }) {
  const { filters, setFilter } = page;
  const plans = usePlanOptions();
  const planOptions = plans.length > 0
    ? plans.map((p) => ({ value: p.code, label: p.name })) : PLAN_OPTIONS;
  const select = (key, label, allLabel, options) => ({
    key, label, allLabel, options, value: filters[key], onChange: setFilter(key),
  });
  return (
    <ListToolbar
      search={filters.search}
      onSearch={setFilter("search")}
      searchLabel="Search companies"
      placeholder="Company or city…"
      filters={[
        select("industry", "Industry filter", "All industries", toOptions(INDUSTRY_LABELS)),
        select("plan", "Plan filter", "All plans", planOptions),
        select("module", "Module filter", "Any module", toOptions(MODULE_SHORT)),
      ]}
    />
  );
}

function CompanyDialogs({ page }) {
  return (
    <>
      {page.dialog && (
        <CompanyFormModal
          company={page.dialog.company}
          onClose={page.closeDialog}
          onSaved={page.saved}
          showToast={page.showToast}
        />
      )}
      {page.viewing && (
        <CompanyViewModal
          company={page.viewing}
          onClose={page.closeView}
          onEdit={page.editFromView}
        />
      )}
      <ConfirmModal
        open={!!page.deleteTarget}
        title="Delete company?"
        message="This will permanently remove this company. This action cannot be undone."
        onConfirm={page.confirmDelete}
        onCancel={page.cancelDelete}
      />
    </>
  );
}

// The list card: title, search and filters, view tabs, then the table.
function CompanyList({ page }) {
  const actions = {
    onView: page.openView,
    onEdit: page.openEdit,
    onToggle: page.toggleStatus,
    onDelete: page.askDelete,
  };
  return (
    <section className="wk-card wk-results wk-co-list" aria-labelledby="companies-list-title">
      <div className="wk-card-hd wk-co-list-hd">
        <div>
          <h2 className="wk-card-title" id="companies-list-title">All companies</h2>
          <p className="wk-card-sub">Every company, its plan, modules and health</p>
        </div>
        <CompanyFilters page={page} />
      </div>
      <ViewTabs page={page} />
      <div {...tabPanelProps(TABS_ID, page.filters.view)}>
        <ListBody
          list={page.companies}
          plural="companies"
          shown={page.shown.length}
          emptyTitle="No companies match your search"
          emptyText="Try another name, filter or tab."
        >
          <Paged items={page.shown}>
            {(rows) => <CompaniesTable companies={rows} actions={actions} />}
          </Paged>
        </ListBody>
      </div>
    </section>
  );
}

export default function CompaniesPage() {
  const page = useCompaniesPage();
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={page.toasts} />
        <PageHeader title="Companies" crumbs={CRUMBS}>
          <button
            type="button"
            className="wk-btn wk-btn--secondary"
            onClick={page.companies.reload}
          >
            <Icon name="refresh" />
            Refresh
          </button>
          <button type="button" className="wk-btn wk-btn--primary" onClick={page.openAdd}>
            <Icon name="add_business" />
            Add company
          </button>
        </PageHeader>
        {!page.companies.loading && !page.companies.error && (
          <StatStrip label="Companies at a glance" items={companyStrip(page.companies.items)} />
        )}
        <CompanyList page={page} />
        <CompanyDialogs page={page} />
      </div>
    </div>
  );
}
