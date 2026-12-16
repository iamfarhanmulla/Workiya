// The Permissions tabs with counts: modules switched on for the company, and the change
// history total once that tab has loaded it (undefined hides a count).
export default function permissionTabs(view, historyTotal) {
  return [
    {
      key: "modules",
      label: "Modules",
      icon: "extension",
      count: view ? view.modules.filter((m) => m.enabled).length : undefined,
    },
    { key: "roles", label: "Role access", icon: "admin_panel_settings" },
    {
      key: "history", label: "Change history", icon: "history", count: historyTotal,
    },
  ];
}
