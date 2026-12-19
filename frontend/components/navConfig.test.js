import {
  buildNav, isActive, isGroupActive,
} from "./navConfig";

const t = (key) => `T:${key}`;
const labels = (entries) => entries.map((e) => e.label);

describe("buildNav", () => {
  it("gives a SUPER_ADMIN companies, people, territory and reports", () => {
    // Arrange / Act
    const nav = buildNav(t, "SUPER_ADMIN");

    // Assert
    expect(labels(nav)).toEqual([
      "Dashboard", "Companies", "People", "T:account.plural", "T:account.singular changes",
      "Territory", "T:activity.plural", "Team today", "T:dailyReport.plural",
      "T:tourProgram.plural", "Attendance", "Reports",
    ]);
    expect(nav.find((e) => e.label === "People").items.map((i) => i.href)).toEqual([
      "/dashboard/users", "/dashboard/managers", "/dashboard/employees", "/dashboard/team",
    ]);
  });

  it("gives an ADMIN everything except companies", () => {
    // Arrange / Act
    const nav = buildNav(t, "ADMIN");

    // Assert
    expect(labels(nav)).not.toContain("Companies");
    expect(labels(nav)).toContain("People");
  });

  it("gives a MANAGER a Team link to employees instead of the People menu", () => {
    // Arrange / Act
    const nav = buildNav(t, "MANAGER");

    // Assert
    expect(nav.find((e) => e.label === "Team"))
      .toEqual({ label: "Team", href: "/dashboard/employees" });
    expect(labels(nav)).not.toContain("People");
    expect(labels(nav)).toContain("Reports");
  });

  it("gives an EMPLOYEE no people or reports links", () => {
    // Arrange / Act
    const nav = buildNav(t, "EMPLOYEE");

    // Assert
    expect(labels(nav))
      .toEqual([
        "Dashboard", "T:account.plural", "T:activity.plural", "T:dailyReport.plural",
        "T:tourProgram.singular", "Attendance",
      ]);
  });

  it("adds Territory and Team structure for an ADMIN when the company uses them", () => {
    // Arrange / Act
    const nav = buildNav(t, "ADMIN", { territory: true, teamLevels: true });

    // Assert
    expect(labels(nav)).toEqual([
      "Dashboard", "People", "T:account.plural", "T:account.singular changes", "Territory",
      "T:activity.plural", "Team today", "T:dailyReport.plural", "T:tourProgram.plural",
      "Attendance", "Reports",
    ]);
    expect(nav.find((e) => e.label === "Territory").href).toBe("/dashboard/territory");
    expect(nav.find((e) => e.label === "People").items.at(-1))
      .toEqual({ label: "Team structure", href: "/dashboard/team" });
  });

  it("leaves Territory and Team structure out when the features are off", () => {
    // Arrange / Act
    const nav = buildNav(t, "ADMIN", { territory: false, teamLevels: false });

    // Assert
    expect(labels(nav)).not.toContain("Territory");
    expect(labels(nav.find((e) => e.label === "People").items)).not.toContain("Team structure");
  });

  it("gives a MANAGER a Team group with Team structure when team levels are on", () => {
    // Arrange / Act
    const nav = buildNav(t, "MANAGER", { territory: true, teamLevels: true });

    // Assert
    expect(nav.find((e) => e.label === "Team")).toEqual({
      label: "Team",
      items: [
        { label: "Employees", href: "/dashboard/employees" },
        { label: "Team structure", href: "/dashboard/team" },
      ],
    });
    expect(labels(nav)).not.toContain("Territory");
  });

  it("gives a SUPER_ADMIN Territory and Team structure even when the features are off", () => {
    // Arrange / Act
    const nav = buildNav(t, "SUPER_ADMIN", { territory: false, teamLevels: false });

    // Assert
    expect(nav.find((e) => e.label === "Territory").href).toBe("/dashboard/territory");
    expect(labels(nav.find((e) => e.label === "People").items)).toContain("Team structure");
  });

  it("gives a SUPER_ADMIN a Companies menu with Permissions, Plans and the Audit log", () => {
    // Arrange / Act
    const nav = buildNav(t, "SUPER_ADMIN", {}, null);

    // Assert
    expect(nav.find((e) => e.label === "Companies").items.map((i) => i.href)).toEqual([
      "/dashboard/companies", "/dashboard/permissions", "/dashboard/plans", "/dashboard/audit-log",
      "/dashboard/system",
    ]);
  });

  it("leaves out Reports and Attendance when the company has neither module", () => {
    // Arrange / Act
    const nav = buildNav(t, "MANAGER", {}, ["PEOPLE", "CLIENTS", "VISITS"]);

    // Assert
    expect(labels(nav)).toEqual([
      "Dashboard", "Team", "T:account.plural", "T:account.singular changes", "T:activity.plural",
    ]);
  });

  it("shows Client changes only to people who may decide them", () => {
    // Arrange
    const decides = (key, action) => key === "CLIENTS"
      || (key === "CLIENT_CHANGES" && action === "APPROVE");

    // Act
    const manager = buildNav(t, "MANAGER", {}, null, decides);
    const employee = buildNav(t, "EMPLOYEE", {}, null, (key) => key.startsWith("CLIENT"));

    // Assert
    expect(manager.find((e) => e.href === "/dashboard/client-changes")?.label)
      .toBe("T:account.singular changes");
    expect(employee.some((e) => e.href === "/dashboard/client-changes")).toBe(false);
  });

  it("lists only the Attendance pages the company has", () => {
    // Arrange / Act
    const nav = buildNav(t, "EMPLOYEE", {}, ["ATTENDANCE"]);

    // Assert
    expect(nav.find((e) => e.label === "Attendance").items)
      .toEqual([{ label: "Attendance", href: "/dashboard/attendance" }]);
  });

  it("gives an EMPLOYEE their daily reports and attendance when the modules are on", () => {
    // Arrange / Act
    const nav = buildNav(t, "EMPLOYEE", {}, ["DAILY_REPORTS", "ATTENDANCE", "LEAVES"]);

    // Assert
    expect(nav.find((e) => e.href === "/dashboard/daily-reports").label)
      .toBe("T:dailyReport.plural");
    expect(labels(nav)).not.toContain("Team today");
    expect(nav.find((e) => e.label === "Attendance").items.map((i) => i.href))
      .toEqual(["/dashboard/attendance", "/dashboard/leaves"]);
  });

  it("gives a MANAGER Team today and Daily reports only with the module and access", () => {
    // Arrange
    const allowed = new Set(["DAILY_REPORTS.VIEW"]);
    const can = (key, action) => allowed.has(`${key}.${action}`);

    // Act
    const withAccess = buildNav(t, "MANAGER", {}, ["DAILY_REPORTS", "ATTENDANCE"], can);
    const noModule = buildNav(t, "MANAGER", {}, ["ATTENDANCE"], can);

    // Assert
    expect(labels(withAccess)).toEqual(["Dashboard", "Team today", "T:dailyReport.plural"]);
    expect(labels(noModule)).toEqual(["Dashboard"]);
  });

  it("gives monthly plans by module and access: own plan or the team's plans", () => {
    // Arrange
    const access = (list) => (key, action) => list.includes(`${key}.${action}`);
    const modules = ["TOUR_PROGRAMS"];

    // Act
    const employee = buildNav(t, "EMPLOYEE", {}, modules);
    const reviewer = buildNav(t, "MANAGER", {}, modules);
    const planner = buildNav(t, "MANAGER", {}, modules, access(["TOUR_PROGRAMS.ADD"]));
    const admin = buildNav(t, "ADMIN", {}, modules);
    const noModule = buildNav(t, "EMPLOYEE", {}, ["DAILY_REPORTS"]);

    // Assert
    expect(employee.find((e) => e.label === "T:tourProgram.singular").href)
      .toBe("/dashboard/tour-program");
    expect(reviewer.find((e) => e.label === "T:tourProgram.plural").href)
      .toBe("/dashboard/tour-programs");
    expect(labels(reviewer)).not.toContain("T:tourProgram.singular");
    expect(labels(planner)).toEqual(["Dashboard", "T:tourProgram.singular"]);
    expect(labels(admin)).toContain("T:tourProgram.plural");
    expect(labels(noModule)).not.toContain("T:tourProgram.singular");
  });

  it("needs both the territory feature and the Territory module", () => {
    // Arrange / Act
    const withoutModule = buildNav(t, "ADMIN", { territory: true }, ["REPORTS"]);
    const withModule = buildNav(t, "ADMIN", { territory: true }, ["TERRITORY"]);

    // Assert
    expect(labels(withoutModule)).not.toContain("Territory");
    expect(labels(withModule)).toContain("Territory");
  });

  it("follows a company's Role access for managers and employees", () => {
    // Arrange
    const allowed = new Set(["CLIENTS.VIEW", "TERRITORY.VIEW", "TERRITORY.EDIT"]);
    const can = (key, action) => allowed.has(`${key}.${action}`);

    // Act
    const manager = buildNav(t, "MANAGER", { territory: true }, null, can);
    const employee = buildNav(t, "EMPLOYEE", {}, null, () => false);

    // Assert
    expect(labels(manager)).toEqual(["Dashboard", "T:account.plural", "Territory", "Attendance"]);
    expect(labels(employee)).toEqual(["Dashboard", "Attendance"]);
  });

  it("shows only the dashboard while the role is unknown", () => {
    // Arrange / Act
    const nav = buildNav(t, undefined);

    // Assert
    expect(nav).toEqual([{ label: "Dashboard", href: "/dashboard" }]);
  });
});

describe("isActive", () => {
  it.each([
    ["/dashboard", "/dashboard", true],
    ["/dashboard/accounts", "/dashboard", false],
    ["/dashboard/accounts/12", "/dashboard/accounts", true],
    ["/dashboard/accountsx", "/dashboard/accounts", false],
  ])("path %s with link %s is %s", (pathname, href, expected) => {
    // Arrange / Act / Assert
    expect(isActive(pathname, href)).toBe(expected);
  });

  it("marks a group active when one of its links is", () => {
    // Arrange
    const group = buildNav(t, "ADMIN").find((e) => e.label === "Attendance");

    // Act / Assert
    expect(isGroupActive("/dashboard/leaves", group)).toBe(true);
    expect(isGroupActive("/dashboard/reports", group)).toBe(false);
  });
});
