import {
  buildTree, teamSummary, teamsOf, visibleIds,
} from "./treeModel";

const PEOPLE = [
  {
    id: 3,
    name: "Ravi Kumar",
    managerId: 2,
    roleCode: "EMPLOYEE",
    designationLevel: 3,
    branchId: 6,
    designationId: 11,
    email: "ravi@x.in",
  },
  {
    id: 2,
    name: "Meena Iyer",
    managerId: 1,
    roleCode: "MANAGER",
    designationLevel: 1,
    branchId: 5,
    designationId: 10,
  },
  {
    id: 1, name: "Asha Rao", managerId: null, roleCode: "ADMIN",
  },
  {
    id: 4,
    name: "Arun Das",
    managerId: 2,
    roleCode: "EMPLOYEE",
    designationLevel: 3,
    branchId: 5,
    designationId: 11,
  },
  {
    id: 5,
    name: "Zoya Khan",
    managerId: 2,
    roleCode: "MANAGER",
    designationLevel: 2,
    branchId: 5,
    designationId: 12,
  },
];

const names = (nodes) => nodes.map((n) => n.name);

describe("treeModel.buildTree", () => {
  it("nests people under their managers, sorted by rank then name, with counts below", () => {
    // Act
    const roots = buildTree(PEOPLE);

    // Assert
    expect(names(roots)).toEqual(["Asha Rao"]);
    expect(roots[0].below).toBe(4);
    const [meena] = roots[0].children;
    expect(meena.below).toBe(3);
    expect(names(meena.children)).toEqual(["Zoya Khan", "Arun Das", "Ravi Kumar"]);
    expect(meena.children[2]).toMatchObject({ children: [], below: 0 });
  });

  it("makes a root of anyone whose manager is missing or who manages themselves", () => {
    // Arrange
    const people = [
      {
        id: 7, name: "Neha", managerId: 99, roleCode: "EMPLOYEE",
      },
      {
        id: 8, name: "Dev", managerId: 8, roleCode: "EMPLOYEE",
      },
      {
        id: 1, name: "Zed", managerId: null, roleCode: "ADMIN",
      },
    ];

    // Act
    const roots = buildTree(people);

    // Assert
    expect(names(roots)).toEqual(["Zed", "Dev", "Neha"]);
    expect(roots.every((r) => r.below === 0)).toBe(true);
  });

  it("returns an empty tree for nobody", () => {
    // Act / Assert
    expect(buildTree([])).toEqual([]);
  });
});

describe("treeModel.visibleIds", () => {
  it("shows everyone without filters", () => {
    // Act
    const shown = visibleIds(PEOPLE, { search: "", branchId: "", designationId: "" });

    // Assert
    expect([...shown].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it("keeps the managers above a match so the tree stays connected", () => {
    // Act
    const byName = visibleIds(PEOPLE, { search: "  ARUN " });
    const byEmail = visibleIds(PEOPLE, { search: "ravi@x" });

    // Assert
    expect([...byName].sort()).toEqual([1, 2, 4]);
    expect([...byEmail].sort()).toEqual([1, 2, 3]);
  });

  it("filters by HQ and designation together", () => {
    // Act
    const shown = visibleIds(PEOPLE, { branchId: "5", designationId: "11" });
    const none = visibleIds(PEOPLE, { branchId: "6", designationId: "12" });

    // Assert
    expect([...shown].sort()).toEqual([1, 2, 4]);
    expect(none.size).toBe(0);
  });

  it("stops climbing when managers form a loop", () => {
    // Arrange
    const loop = [
      { id: 1, name: "A", managerId: 2 },
      { id: 2, name: "B", managerId: 1 },
    ];

    // Act
    const shown = visibleIds(loop, { search: "a" });

    // Assert
    expect([...shown].sort()).toEqual([1, 2]);
  });
});

describe("treeModel.teamsOf", () => {
  it("lists each lead with their shown direct reports, top first", () => {
    // Arrange
    const roots = buildTree(PEOPLE);

    // Act
    const all = teamsOf(roots, new Set([1, 2, 3, 4, 5]));
    const some = teamsOf(roots, new Set([1, 2, 3]));

    // Assert
    expect(all.map((t) => [t.lead.name, names(t.members)])).toEqual([
      ["Asha Rao", ["Meena Iyer"]],
      ["Meena Iyer", ["Zoya Khan", "Arun Das", "Ravi Kumar"]],
    ]);
    expect(some[1].members.map((m) => m.id)).toEqual([3]);
  });
});

describe("treeModel.teamSummary", () => {
  it("counts people, leads, the inactive and who has no manager", () => {
    // Arrange
    const people = [
      ...PEOPLE.map((p) => ({ ...p, isActive: p.id !== 4 })),
      {
        id: 6, name: "Neha Joshi", managerId: null, roleCode: "EMPLOYEE", isActive: true,
      },
    ];

    // Act
    const summary = teamSummary(people);

    // Assert
    expect(summary).toEqual({
      total: 6, active: 5, leads: 2, unplaced: ["Neha Joshi"], inactive: 1,
    });
  });
});
