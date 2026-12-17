// The ordered report ids of the list a manager opened a report from, so the report page can
// offer previous / next. Kept in sessionStorage (this tab only).
export const NAV_KEY = "wk-daily-report-nav";

export function saveReportNav(ids) {
  try {
    window.sessionStorage.setItem(NAV_KEY, JSON.stringify(ids.map(Number)));
  } catch {
    // Storage can be full or blocked; previous / next is then simply not offered.
  }
}

// The stored text -> ids ([] for anything unreadable).
export function parseNav(raw) {
  try {
    const ids = JSON.parse(raw || "[]");
    return Array.isArray(ids) ? ids.map(Number) : [];
  } catch {
    return [];
  }
}

// Where a report sits in the list: { index, total, prev, next } (null when it is not in it).
export function neighbours(ids, id) {
  const index = ids.indexOf(Number(id));
  if (index < 0) return null;
  return {
    index,
    total: ids.length,
    prev: index > 0 ? ids[index - 1] : null,
    next: index < ids.length - 1 ? ids[index + 1] : null,
  };
}

// The report page link.
export function reportHref(id) {
  return `/dashboard/daily-reports/${id}`;
}
