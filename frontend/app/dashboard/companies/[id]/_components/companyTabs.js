// The company page's tabs with counts where the page already knows them: people in the
// company, optional modules switched on, and audit entries.
const TABS = Object.freeze([
  { key: "overview", label: "Overview", icon: "dashboard" },
  { key: "people", label: "People", icon: "group" },
  { key: "access", label: "Modules & access", icon: "extension" },
  { key: "plan", label: "Plan & limits", icon: "workspace_premium" },
  { key: "activity", label: "Activity", icon: "history" },
]);

const asCount = (n) => (n == null || Number.isNaN(Number(n)) ? undefined : Number(n));

// company: the overview's company row; modules: useCompanyModules; activity: useCompanyActivity.
export function companyTabs(company, modules, activity) {
  const switchedOn = modules.view
    ? modules.view.modules.filter((m) => !m.core && m.enabled).length
    : company.Modules?.length;
  const counts = {
    people: asCount(company.TotalUsers),
    access: asCount(switchedOn),
    activity: asCount(activity.total),
  };
  return TABS.map((tab) => ({ ...tab, count: counts[tab.key] }));
}

export const TAB_KEYS = TABS.map((tab) => tab.key);
