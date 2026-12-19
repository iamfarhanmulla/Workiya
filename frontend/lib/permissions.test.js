import {
  describeChange, differsFromDefault, roleLabel, withNames,
} from "./permissions";

describe("permissions helpers", () => {
  it("knows when a row differs from its default", () => {
    // Arrange
    const row = {
      granted: ["VIEW"], scope: "TEAM", defaults: { actions: ["VIEW"], scope: "TEAM" },
    };

    // Act / Assert
    expect(differsFromDefault(row)).toBe(false);
    expect(differsFromDefault({ ...row, scope: "COMPANY" })).toBe(true);
    expect(differsFromDefault({ ...row, granted: ["VIEW", "ADD"] })).toBe(true);
  });

  it("describes a change, a reset and a copy", () => {
    // Act
    const changed = describeChange({
      eventType: "PERMISSION_CHANGED",
      oldValue: { role: "EMPLOYEE", CLIENTS: { actions: ["VIEW"], scope: "OWN" } },
      newValue: { role: "EMPLOYEE", CLIENTS: { actions: ["VIEW", "ADD"], scope: "COMPANY" } },
    });
    const reset = describeChange({
      eventType: "PERMISSIONS_RESET",
      oldValue: { role: "MANAGER", REPORTS: { actions: [], scope: "TEAM" } },
      newValue: { role: "MANAGER", REPORTS: { actions: ["VIEW"], scope: "TEAM" } },
    });
    const copied = describeChange({
      eventType: "PERMISSIONS_COPIED", newValue: { fromCompanyId: 4 },
    });

    // Assert
    expect(changed).toBe("Employee · Clients: Add added, whose data Own → Company");
    expect(reset).toBe("Manager · Reset to defaults · Reports: View added");
    expect(copied).toBe("Copied from company 4");
  });

  it("names roles", () => {
    // Act / Assert
    expect(roleLabel("ADMIN")).toBe("Company Admin");
    expect(roleLabel("OTHER")).toBe("OTHER");
  });
});

describe("withNames", () => {
  it("names Client changes and lets it follow the Clients module", () => {
    // Arrange
    const grid = {
      role: "EMPLOYEE",
      modules: [
        { key: "CLIENTS", name: "Clients", moduleEnabled: true },
        { key: "CLIENT_CHANGES", name: "CLIENT_CHANGES", moduleEnabled: false },
      ],
    };
    // Act
    const named = withNames(grid);
    // Assert
    expect(named.modules[1]).toEqual({
      key: "CLIENT_CHANGES", name: "Client changes", moduleEnabled: true,
    });
    expect(named.modules[0]).toBe(grid.modules[0]);
  });
});
