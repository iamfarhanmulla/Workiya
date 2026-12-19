import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SettingsNav, { settingsSections } from "./SettingsNav";

// A section card at a given distance from the top of the screen.
function placeSection(id, top) {
  const el = document.createElement("section");
  el.id = id;
  el.getBoundingClientRect = () => ({ top });
  document.body.appendChild(el);
  return el;
}

describe("settingsSections", () => {
  it("lists the sections in page order, with the company picker for a super admin", () => {
    // Act
    const admin = settingsSections("Call");
    const sup = settingsSections("Call", { isSuper: true });

    // Assert
    expect(admin.map((s) => s.id)).toEqual([
      "industry", "designations", "client-types", "labels", "custom-fields", "visit-types",
      "client-changes", "client-locations",
    ]);
    expect(admin[5].label).toBe("Call types");
    expect(sup[0]).toEqual({ id: "company", label: "Company", icon: "domain" });
  });

  it("starts with the company code for a company admin, never for a super admin", () => {
    // Act
    const admin = settingsSections("Call", { hasCode: true });
    const sup = settingsSections("Call", { isSuper: true, hasCode: true });

    // Assert
    expect(admin[0]).toEqual({ id: "company-code", label: "Company code", icon: "key" });
    expect(sup.map((s) => s.id)).not.toContain("company-code");
  });

  it("adds the daily report rules near the end when the company uses them", () => {
    // Act
    const without = settingsSections("Call");
    const withRules = settingsSections("Call", { dayRules: true });

    // Assert
    expect(without.map((s) => s.id)).not.toContain("day-rules");
    expect(withRules.at(-3))
      .toEqual({ id: "day-rules", label: "Daily reports & attendance", icon: "event_note" });
  });

  it("adds the monthly plan rules before client changes, in the company's words", () => {
    // Act
    const sections = settingsSections("Call", {
      dayRules: true,
      tourRules: true,
      tourLabel: "Tour programs",
      changesLabel: "Doctor changes",
      locationsLabel: "Doctor locations",
    });

    // Assert
    expect(sections.slice(-4).map((s) => s.id))
      .toEqual(["day-rules", "tour-rules", "client-changes", "client-locations"]);
    expect(sections.at(-3)).toEqual({
      id: "tour-rules", label: "Tour programs", icon: "edit_calendar",
    });
    expect(sections.at(-2)).toEqual({
      id: "client-changes", label: "Doctor changes", icon: "git-pull-request",
    });
    expect(sections.at(-1)).toEqual({
      id: "client-locations", label: "Doctor locations", icon: "location_on",
    });
  });
});

describe("SettingsNav", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("marks the first section, then the one that was clicked", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<SettingsNav sections={settingsSections("Visit")} />);
    const first = screen.getByRole("link", { name: "Industry & features" });

    // Act
    await user.click(screen.getByRole("link", { name: "Labels" }));

    // Assert
    expect(first).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Labels" })).toHaveAttribute("aria-current", "true");
    const link = (name) => screen.getByRole("link", { name });
    expect(link("Visit types")).toHaveAttribute("href", "#visit-types");
    expect(link(/Billing/)).toHaveAttribute("href", "/dashboard/billing");
  });

  it("follows the section being read while the page scrolls", () => {
    // Arrange
    render(<SettingsNav sections={settingsSections("Visit")} />);
    placeSection("industry", -600);
    placeSection("designations", -200);
    placeSection("client-types", 90);
    placeSection("labels", 500);

    // Act
    fireEvent.scroll(document);

    // Assert
    expect(screen.getByRole("link", { name: "Client types" }))
      .toHaveAttribute("aria-current", "true");
  });
});
