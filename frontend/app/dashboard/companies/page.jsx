"use client";

import { ToastContainer } from "@/components/Toast";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ListBody } from "@/components/DataStates";
import ListToolbar from "@/components/ListToolbar";
import PageHeader from "@/components/PageHeader";
import Paged from "@/components/Paged";
import usePlanOptions from "@/hooks/usePlanOptions";
import { INDUSTRY_LABELS, MODULE_SHORT } from "@/lib/platform";
import CompaniesTable from "./_components/CompaniesTable";
import CompanyFormModal from "./_components/CompanyFormModal";
import CompanyViewModal from "./_components/CompanyViewModal";
import useCompaniesPage from "./_components/useCompaniesPage";
import { PLAN_OPTIONS, VIEW_CHIPS, viewCounts } from "./_components/companyForm";

const toOptions = (labels) => Object.entries(labels).map(([value, label]) => ({ value, label }));

// All / Active / Needs attention / Inactive, each with its count.
function ViewChips({ page }) {
  const counts = viewCounts(page.companies.items);
  return (
    <div className="wk-filter-chips" role="group" aria-label="Show companies">
      {VIEW_CHIPS.map((chip) => (
        <button
          key={chip.value}
          type="button"
          className="wk-filter-chip"
          aria-pressed={page.filters.view === chip.value}
          onClick={() => page.setFilter("view")(chip.value)}
        >
          {chip.label}
          <span className="wk-filter-chip-count">{counts[chip.value]}</span>
        </button>
      ))}
    </div>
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
      placeholder="Name, city or country…"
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

export default function CompaniesPage() {
  const page = useCompaniesPage();
  const actions = {
    onView: page.openView,
    onEdit: page.openEdit,
    onToggle: page.toggleStatus,
    onDelete: page.askDelete,
  };
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={page.toasts} />
        <PageHeader
          title="Companies"
          sub="Every organisation on WorKiya, its plan, modules and health"
        >
          <button
            type="button"
            className="wk-btn wk-btn--secondary"
            onClick={page.companies.reload}
          >
            <span className="material-symbols-outlined" aria-hidden="true">refresh</span>
            Refresh
          </button>
          <button type="button" className="wk-btn wk-btn--primary" onClick={page.openAdd}>
            <span className="material-symbols-outlined" aria-hidden="true">add_business</span>
            Add company
          </button>
        </PageHeader>
        <ViewChips page={page} />
        <section className="wk-card wk-results" aria-label="Companies">
          <CompanyFilters page={page} />
          <ListBody
            list={page.companies}
            plural="companies"
            shown={page.shown.length}
            emptyTitle="No companies match your search"
            emptyText="Try another name, filter or chip."
          >
            <Paged items={page.shown}>
              {(rows) => <CompaniesTable companies={rows} actions={actions} />}
            </Paged>
          </ListBody>
        </section>
        <CompanyDialogs page={page} />
      </div>
    </div>
  );
}
