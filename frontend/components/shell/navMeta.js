import { SETTINGS_LINKS } from "@/components/navConfig";

// Sidebar presentation for the entries from navConfig.buildNav (which stays the single
// source of labels, order and gating): an icon and a section heading per entry. Links are
// keyed by href, groups by their (fixed, non-terminology) label.

export const SECTIONS = {
  dashboards: "Dashboards",
  platform: "Platform",
  people: "Organisation",
  field: "Field work",
  time: "Time & leave",
  insights: "Insights",
  company: "Company",
};

const BY_HREF = {
  "/dashboard": { icon: "dashboard", section: "dashboards" },
  "/dashboard/employees": { icon: "groups", section: "people" },
  "/dashboard/accounts": { icon: "storefront", section: "field" },
  "/dashboard/client-changes": { icon: "git-pull-request", section: "field" },
  "/dashboard/territory": { icon: "map", section: "field" },
  "/dashboard/activities": { icon: "map-pin-check", section: "field" },
  "/dashboard/team-today": { icon: "how_to_reg", section: "field" },
  "/dashboard/daily-reports": { icon: "description", section: "field" },
  "/dashboard/tour-program": { icon: "edit_calendar", section: "field" },
  "/dashboard/tour-programs": { icon: "edit_calendar", section: "field" },
  "/dashboard/reports": { icon: "bar_chart", section: "insights" },
  "/dashboard/settings": { icon: "settings", section: "company" },
  "/dashboard/billing": { icon: "credit_card", section: "company" },
};

const BY_GROUP = {
  Companies: { icon: "domain", section: "platform" },
  People: { icon: "group", section: "people" },
  Team: { icon: "account_tree", section: "people" },
  Attendance: { icon: "event_available", section: "time" },
};

const FALLBACK = { icon: "dashboard", section: "dashboards" };

export function metaFor(entry) {
  if (entry.items) return BY_GROUP[entry.label] || { ...FALLBACK, icon: "category" };
  return BY_HREF[entry.href] || FALLBACK;
}

// Splits the ordered entries into consecutive sections:
// [{ key, title, entries }]. Company settings come last for the roles that have them.
export function sectionize(entries, showSettings) {
  const all = showSettings ? [...entries, ...SETTINGS_LINKS] : entries;
  return all.reduce((list, entry) => {
    const key = metaFor(entry).section;
    const last = list[list.length - 1];
    if (last && last.key === key) {
      last.entries.push(entry);
      return list;
    }
    return [...list, { key, title: SECTIONS[key], entries: [entry] }];
  }, []);
}

// Every link in the menu, flattened for the "Jump to" palette: { label, href, icon, hint }.
export function flattenLinks(entries, showSettings) {
  return sectionize(entries, showSettings).flatMap((section) => section.entries.flatMap(
    (entry) => (entry.items
      ? entry.items.map((item) => ({
        label: item.label, href: item.href, icon: metaFor(entry).icon, hint: entry.label,
      }))
      : [{
        label: entry.label, href: entry.href, icon: metaFor(entry).icon, hint: section.title,
      }]),
  ));
}

const ROLE_TAGS = {
  SUPER_ADMIN: "Super admin", ADMIN: "Admin", MANAGER: "Manager", EMPLOYEE: "Employee",
};

export function roleTag(roleCode) {
  return ROLE_TAGS[roleCode] || "";
}
