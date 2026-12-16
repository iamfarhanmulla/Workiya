// Builds the "who reports to whom" tree from the flat /team list.
// people: [{ id, name, managerId, roleCode, designationLevel, ... }].

// Admins first, then by designation level (top first), then by name.
function byRank(a, b) {
  const rank = (p) => (p.roleCode === "ADMIN" ? -1 : p.designationLevel ?? 99);
  return rank(a) - rank(b) || a.name.localeCompare(b.name);
}

// Returns the roots: admins, plus anyone whose manager is not in the list. Each node gets
// `children` and `below` (everyone under it, at any depth).
export function buildTree(people) {
  const nodes = new Map(people.map((p) => [p.id, { ...p, children: [], below: 0 }]));
  const roots = [];
  nodes.forEach((node) => {
    const parent = node.managerId ? nodes.get(node.managerId) : null;
    if (parent && parent !== node) parent.children.push(node);
    else roots.push(node);
  });
  // Copies each node with sorted children and its count; `seen` guards against loops.
  const finish = (node, seen) => {
    const kids = node.children.filter((c) => !seen.has(c.id)).sort(byRank);
    kids.forEach((c) => seen.add(c.id));
    const children = kids.map((c) => finish(c, seen));
    const below = children.reduce((sum, c) => sum + 1 + c.below, 0);
    return { ...node, children, below };
  };
  // People in a reporting loop have no root above them: show each loop from its first member.
  const seen = new Set();
  const out = [];
  const take = (root) => {
    if (seen.has(root.id)) return;
    seen.add(root.id);
    out.push(finish(root, seen));
  };
  roots.sort(byRank).forEach(take);
  [...nodes.values()].sort(byRank).forEach(take);
  return out;
}

// The ids of nodes that match the filters, and every manager above them, so the tree stays
// connected. filters: { search, branchId, designationId }.
export function visibleIds(people, filters) {
  const term = (filters.search || "").trim().toLowerCase();
  const matches = (p) => (!term || p.name.toLowerCase().includes(term)
      || (p.email || "").toLowerCase().includes(term))
    && (!filters.branchId || p.branchId === Number(filters.branchId))
    && (!filters.designationId || p.designationId === Number(filters.designationId));
  const byId = new Map(people.map((p) => [p.id, p]));
  const shown = new Set();
  people.filter(matches).forEach((p) => {
    let current = p;
    while (current && !shown.has(current.id)) {
      shown.add(current.id);
      current = current.managerId ? byId.get(current.managerId) : null;
    }
  });
  return shown;
}

// Everyone who leads someone, top of the tree first: one team card each. Only leads and
// members in `shown` count. Returns [{ lead, members }] (members: direct reports).
export function teamsOf(roots, shown) {
  const out = [];
  const walk = (node) => {
    if (!shown.has(node.id)) return;
    const members = node.children.filter((c) => shown.has(c.id));
    if (members.length > 0) out.push({ lead: node, members });
    node.children.forEach(walk);
  };
  roots.forEach(walk);
  return out;
}

// Numbers for the summary strip. Nobody "lacks a manager" if they are an admin, or if their
// manager is simply outside this list (a manager sees only their own part of the tree).
export function teamSummary(people) {
  const leads = new Set(people.map((p) => p.managerId).filter(Boolean));
  const unplaced = people.filter((p) => !p.managerId && p.roleCode !== "ADMIN");
  return {
    total: people.length,
    active: people.filter((p) => p.isActive).length,
    leads: people.filter((p) => leads.has(p.id)).length,
    unplaced: unplaced.map((p) => p.name),
    inactive: people.filter((p) => !p.isActive).length,
  };
}
