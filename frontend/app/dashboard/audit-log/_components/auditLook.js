// How the Audit log shows each area (the event category the server gives every entry), and
// the numbers above the list. Everything here comes from the loaded page and its filters.

export const CATEGORY_LOOKS = Object.freeze({
  SECURITY: { icon: "login", tone: "info" },
  PEOPLE: { icon: "group", tone: "accent" },
  PLATFORM: { icon: "domain", tone: "warn" },
  CLIENTS: { icon: "storefront", tone: "neutral" },
  VISITS: { icon: "location_on", tone: "ok" },
  SETTINGS: { icon: "settings", tone: "neutral" },
});

const FAILED_SIGN_IN = "AUTH_LOGIN_FAILED";

// { label, tone } for an entry's area pill. A failed sign-in is always shown in red.
export function areaOf(item, categories = []) {
  const label = categories.find((c) => c.key === item.category)?.label || item.category || "Other";
  if (item.eventType === FAILED_SIGN_IN) return { label, tone: "bad" };
  return { label, tone: CATEGORY_LOOKS[item.category]?.tone || "neutral" };
}

const countDistinct = (values) => new Set(values).size;

// The stat strip: the entries matching the filters (server total) and, from the loaded page,
// how many people and companies appear and how many sign-ins failed.
export function auditStats(data, rangeLabel) {
  const items = data?.items || [];
  const scope = items.length >= (data?.total || 0) ? "in these entries" : "on this page";
  const people = countDistinct(items.filter((i) => i.actor?.id != null).map((i) => i.actor.id));
  const companies = countDistinct(items.filter((i) => i.company).map((i) => i.company.id));
  const failed = items.filter((i) => i.eventType === FAILED_SIGN_IN).length;
  return [
    {
      label: "Entries", value: data?.total || 0, icon: "history", tone: "acc", note: rangeLabel,
    },
    {
      label: "People", value: people, icon: "group", tone: "gr", note: scope,
    },
    {
      label: "Companies", value: companies, icon: "domain", tone: "gr", note: scope,
    },
    {
      label: "Failed sign-ins",
      value: failed,
      icon: "lock",
      tone: failed ? "rd" : "gr",
      note: scope,
      noteTone: failed ? "down" : undefined,
    },
  ];
}
