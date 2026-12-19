import { buildNav } from "@/components/navConfig";
import {
  flattenLinks, metaFor, roleTag, sectionize,
} from "./navMeta";

const t = (key) => ({ "account.plural": "Doctors", "activity.plural": "Visits" }[key] || key);

describe("navMeta", () => {
  it("puts the Super Admin menu into ordered sections", () => {
    // Arrange
    const entries = buildNav(t, "SUPER_ADMIN", {}, null);

    // Act
    const sections = sectionize(entries, true);

    // Assert
    expect(sections.map((s) => s.title)).toEqual([
      "Dashboards", "Platform", "Organisation", "Field work", "Time & leave", "Insights", "Company",
    ]);
    expect(sections[3].entries.map((e) => e.label)).toEqual([
      "Doctors", "account.singular changes", "Territory", "Visits", "Team today",
      "dailyReport.plural", "tourProgram.plural",
    ]);
    expect(sections[6].entries.map((e) => e.href))
      .toEqual(["/dashboard/settings", "/dashboard/billing"]);
  });

  it("leaves the company section out when settings are hidden", () => {
    // Arrange
    const entries = buildNav(t, "EMPLOYEE", {}, []);

    // Act
    const sections = sectionize(entries, false);

    // Assert
    expect(sections.map((s) => s.title)).toEqual(["Dashboards", "Field work"]);
  });

  it("gives every entry an icon, with fallbacks for unknown ones", () => {
    // Arrange / Act / Assert
    expect(metaFor({ label: "Dashboard", href: "/dashboard" }).icon).toBe("dashboard");
    expect(metaFor({ label: "Team", items: [] }).icon).toBe("account_tree");
    expect(metaFor({ label: "Odd", items: [] }).icon).toBe("category");
    expect(metaFor({ label: "Odd", href: "/x" }).section).toBe("dashboards");
  });

  it("flattens groups for the palette with the group as the hint", () => {
    // Arrange
    const entries = buildNav(t, "ADMIN", {}, null);

    // Act
    const links = flattenLinks(entries, true);

    // Assert
    expect(links).toContainEqual({
      label: "Managers", href: "/dashboard/managers", icon: "group", hint: "People",
    });
    expect(links).toContainEqual({
      label: "Settings", href: "/dashboard/settings", icon: "settings", hint: "Company",
    });
  });

  it("names the role in the brand tag", () => {
    // Arrange / Act / Assert
    expect(roleTag("SUPER_ADMIN")).toBe("Super admin");
    expect(roleTag("MANAGER")).toBe("Manager");
    expect(roleTag(undefined)).toBe("");
  });
});
