// Numbers the Super Admin dashboard derives from the overview, the company list and the plans.
// Nothing here is invented: each value is counted or summed from API data.

const HERO_WEEKS = 5;

export const fmt = (n) => new Intl.NumberFormat("en-IN").format(n);

// The change pill for the hero: { value: "+12%", dir } or null when last month had none.
export function changePill(change) {
  if (change === null || change === undefined) return null;
  return { value: `${change > 0 ? "+" : ""}${change}%`, dir: change < 0 ? "down" : "up" };
}

// The hero's bars: the last five weeks (the last one is the current week).
export function heroBars(weekly) {
  return weekly.slice(-HERO_WEEKS).map((w) => ({ label: w.label, value: w.visits }));
}

// The small boxes above the weekly chart: this week, last week, the average and the best week.
export function weekBoxes(weekly) {
  if (weekly.length === 0) return [];
  const visits = weekly.map((w) => w.visits);
  const best = weekly.reduce((top, w) => (w.visits > top.visits ? w : top), weekly[0]);
  const boxes = [{ label: "This week", value: fmt(visits[visits.length - 1]) }];
  if (weekly.length > 1) boxes.push({ label: "Last week", value: fmt(visits[visits.length - 2]) });
  const average = Math.round(visits.reduce((a, b) => a + b, 0) / visits.length);
  boxes.push({ label: `${weekly.length}-week average`, value: fmt(average) });
  boxes.push({ label: "Best week", value: best.visits > 0 ? best.label : "None yet" });
  return boxes;
}

// Companies per plan, largest first: [{ name, count, share }]. share: whole percent. More than
// `max` plans: the smallest fold into "Other" so each slice keeps its own colour.
export function planMix(companies, max = 6) {
  const counts = new Map();
  companies.forEach((c) => {
    const name = c.PlanName || c.Plan || "No plan";
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  const total = companies.length;
  const part = (name, count) => ({ name, count, share: Math.round((count / total) * 100) });
  const parts = [...counts.entries()]
    .map(([name, count]) => part(name, count))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  if (parts.length <= max) return parts;
  const rest = parts.slice(max - 1).reduce((sum, p) => sum + p.count, 0);
  return [...parts.slice(0, max - 1), part("Other", rest)];
}

// An estimate of what active companies would pay a month: active users x the plan's price per
// user. Companies on a plan without a price are left out (counted in `unpriced`). null when no
// plan has a price, or when priced plans use more than one currency (the sum would be wrong).
export function estimatedRevenue(companies, plans) {
  const priced = new Map(plans
    .filter((p) => p.pricePerUser !== null && p.pricePerUser !== undefined)
    .map((p) => [p.code, p]));
  const currencies = new Set([...priced.values()].map((p) => p.currency || "INR"));
  if (priced.size === 0 || currencies.size > 1) return null;
  const active = companies.filter((c) => c.IsActive);
  const billed = active.filter((c) => priced.has(c.Plan));
  const amount = billed.reduce(
    (sum, c) => sum + (c.SeatCount || 0) * Number(priced.get(c.Plan).pricePerUser),
    0,
  );
  return {
    amount,
    currency: [...currencies][0],
    companies: billed.length,
    unpriced: active.length - billed.length,
  };
}

// ₹2.86L style, for the revenue card.
export function moneyShort(amount, currency = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency", currency, notation: "compact", maximumFractionDigits: 2,
  }).format(amount);
}

// How many companies have something in Needs attention.
export const needingCount = (companies) => companies
  .filter((c) => (c.Attention || []).length > 0).length;
