// Coverage of a monthly plan (pure): how many of each client's needed visits the plan holds.
// client: { id, name, typeName, typeCode, typePlural, typeSort, category, categoryId,
//           categorySort, visitsEach, areaId, areaName, needed, assigned }
// plannedDates: Map(accountId -> ['YYYY-MM-DD', ...]) of the plan's days.

function toPlanClient(c) {
  return {
    id: c.id,
    name: c.name,
    typeName: c.typeName ?? null,
    category: c.category ?? null,
    areaId: c.areaId ?? null,
    areaName: c.areaName ?? null,
  };
}

function byCategoryThenName(a, b) {
  return (a.categorySort ?? 1e9) - (b.categorySort ?? 1e9)
    || String(a.name).localeCompare(String(b.name))
    || a.id - b.id;
}

function addTo(bucket, needed, counted) {
  Object.assign(bucket, {
    needed: bucket.needed + needed,
    counted: bucket.counted + counted,
  });
}

function typeKey(c) {
  return c.typeCode ?? "";
}

function groupOf(groups, c) {
  const key = typeKey(c);
  if (!groups.has(key)) {
    groups.set(key, {
      sort: c.typeSort ?? 1e9,
      clientType: c.typeCode
        ? { code: c.typeCode, singular: c.typeName, plural: c.typePlural ?? c.typeName }
        : null,
      counted: 0,
      needed: 0,
      cats: new Map(),
    });
  }
  return groups.get(key);
}

function categoryOf(group, c) {
  const key = c.categoryId ?? "none";
  if (!group.cats.has(key)) {
    group.cats.set(key, {
      sort: c.categorySort ?? 1e9,
      id: c.categoryId ?? null,
      name: c.category ?? "No category",
      clients: 0,
      visitsEach: c.visitsEach ?? null,
      counted: 0,
      needed: 0,
    });
  }
  return group.cats.get(key);
}

function toGroups(groups) {
  return [...groups.values()]
    .sort((a, b) => a.sort - b.sort)
    .map((g) => ({
      clientType: g.clientType,
      counted: g.counted,
      needed: g.needed,
      categories: [...g.cats.values()]
        .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
        .map(({ sort, ...cat }) => cat),
    }));
}

// Only clients still assigned to the person count; plannedVisits counts every planned visit.
function coverageOf(clients, plannedDates) {
  const groups = new Map();
  const short = [];
  const total = { counted: 0, needed: 0 };
  clients.filter((c) => c.assigned).forEach((c) => {
    const dates = [...(plannedDates.get(c.id) || [])].sort();
    const cat = categoryOf(groupOf(groups, c), c);
    cat.clients += 1;
    if (c.needed == null) return;
    const counted = Math.min(dates.length, c.needed);
    addTo(total, c.needed, counted);
    addTo(groupOf(groups, c), c.needed, counted);
    addTo(cat, c.needed, counted);
    if (dates.length < c.needed) short.push({ client: c, planned: dates.length, dates });
  });
  let planned = 0;
  plannedDates.forEach((dates) => {
    planned += dates.length;
  });
  return {
    pct: total.needed > 0 ? Math.round((100 * total.counted) / total.needed) : null,
    counted: total.counted,
    needed: total.needed,
    planned,
    groups: toGroups(groups),
    short: short.sort((a, b) => byCategoryThenName(a.client, b.client)).map((s) => ({
      account: toPlanClient(s.client), planned: s.planned, needed: s.client.needed, dates: s.dates,
    })),
  };
}

module.exports = { coverageOf, toPlanClient, byCategoryThenName };
