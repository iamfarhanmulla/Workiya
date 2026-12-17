import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import PlansPage from "./page";
import { companiesLabel, mostUsedPlan } from "./_components/usePlans";
import { planLook } from "./_components/PlanCard";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
}));
jest.mock("@/hooks/useCurrentUser", () => ({
  ...jest.requireActual("@/hooks/useCurrentUser"),
  useCurrentUser: jest.fn(),
}));

const ok = (data) => Promise.resolve({ data: { success: true, data } });

const CATALOG = {
  groups: [
    { key: "CORE", label: "Core" }, { key: "FIELD_WORK", label: "Field work" },
    { key: "INSIGHTS", label: "Insights & tools" },
  ],
  modules: [
    {
      key: "PEOPLE", name: "People & teams", group: "CORE", core: true,
    },
    {
      key: "VISIT_PLANS", name: "Visit plans", group: "FIELD_WORK", core: false,
    },
    {
      key: "REPORTS", name: "Reports", group: "INSIGHTS", core: false,
    },
  ],
};
const PLANS = [
  {
    id: 1,
    code: "STARTUP",
    name: "Startup",
    description: "Small teams",
    pricePerUser: 149,
    userLimit: 50,
    isActive: true,
    modules: ["REPORTS"],
    companyCount: 5,
  },
  {
    id: 2,
    code: "PROFESSIONAL",
    name: "Professional",
    description: null,
    pricePerUser: 249,
    userLimit: 200,
    isActive: true,
    modules: ["REPORTS", "VISIT_PLANS"],
    companyCount: 7,
  },
];

const card = (name) => screen.getByRole("article", { name });

async function renderPage() {
  const user = userEvent.setup();
  render(<PlansPage />);
  await screen.findByRole("article", { name: "Startup" });
  return user;
}

describe("PlansPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
    api.get.mockImplementation((url) => ok(url === "/plans" ? PLANS : CATALOG));
  });

  it("shows each plan's price, limit, modules and companies", async () => {
    // Arrange / Act
    await renderPage();

    // Assert
    const startup = within(card("Startup"));
    expect(startup.getByText("₹ 149")).toBeInTheDocument();
    expect(startup.getByText("Up to 50 users")).toBeInTheDocument();
    expect(startup.getByText("5 companies")).toBeInTheDocument();
    expect(startup.getByText("Visit plans").closest("li")).toHaveClass("is-off");
    expect(within(card("Professional")).getByText("Most used · 7 companies")).toBeInTheDocument();
    expect(within(card("Professional")).getByText("/ person / month")).toBeInTheDocument();
  });

  it("ticks each plan's optional modules in the Modules by plan table", async () => {
    // Arrange / Act
    await renderPage();

    // Assert
    const table = within(screen.getByRole("table"));
    expect(table.getByRole("columnheader", { name: "Startup 5 companies" })).toBeInTheDocument();
    expect(table.queryByRole("rowheader", { name: "People & teams" })).not.toBeInTheDocument();
    const visitPlans = within(table.getByRole("rowheader", { name: "Visit plans" }).closest("tr"));
    expect(visitPlans.getAllByText(/included/i).map((n) => n.textContent))
      .toEqual(["Not included", "Included"]);
    expect(table.getByText("Field work")).toBeInTheDocument();
  });

  it("adds a plan and reloads the cards", async () => {
    // Arrange
    const user = await renderPage();
    api.post.mockImplementation(() => ok({ id: 3 }));
    await user.click(screen.getByRole("button", { name: "New plan" }));

    // Act
    await user.type(screen.getByRole("textbox", { name: /Plan name/ }), "Growth");
    await user.type(screen.getByRole("spinbutton", { name: /User limit/ }), "80");
    await user.click(screen.getByRole("checkbox", { name: "Reports" }));
    await user.click(screen.getByRole("button", { name: "Save plan" }));

    // Assert
    expect(api.post).toHaveBeenCalledWith("/plans", {
      name: "Growth", description: null, pricePerUser: null, userLimit: 80, modules: ["REPORTS"],
    });
    expect(await screen.findByText("Plan added.")).toBeInTheDocument();
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(4));
  });

  it("does not save a plan without a name", async () => {
    // Arrange
    const user = await renderPage();
    await user.click(screen.getByRole("button", { name: "New plan" }));

    // Act
    await user.click(screen.getByRole("button", { name: "Save plan" }));

    // Assert
    expect(screen.getByRole("alert")).toHaveTextContent("Plan name is required.");
    expect(api.post).not.toHaveBeenCalled();
  });

  it("edits a plan, keeping its modules ticked", async () => {
    // Arrange
    const user = await renderPage();
    api.put.mockImplementation(() => ok({ id: 2 }));
    await user.click(within(card("Professional")).getByRole("button", { name: "Edit plan" }));
    expect(screen.getByRole("checkbox", { name: "Visit plans" })).toBeChecked();

    // Act
    await user.click(screen.getByRole("checkbox", { name: "Offer this plan for new companies" }));
    await user.click(screen.getByRole("button", { name: "Save plan" }));

    // Assert
    expect(api.put).toHaveBeenCalledWith("/plans/2", expect.objectContaining({
      name: "Professional", userLimit: 200, isActive: false, modules: ["REPORTS", "VISIT_PLANS"],
    }));
    expect(await screen.findByText("Plan saved.")).toBeInTheDocument();
  });

  it("is closed to everyone but WorKiya", () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 10, roleCode: "ADMIN" });

    // Act
    render(<PlansPage />);

    // Assert
    expect(screen.getByText("Only WorKiya can change plans")).toBeInTheDocument();
  });
});

describe("planLook", () => {
  it("cycles the tile looks and gives the most used plan the accent tile", () => {
    // Act
    const fifth = planLook(4, false);
    const featured = planLook(1, true);

    // Assert
    expect(fifth).toEqual(planLook(0, false));
    expect(featured).toEqual({ icon: "rocket_launch", tone: "acc" });
  });
});

describe("mostUsedPlan", () => {
  it.each([
    [[{ code: "A", companyCount: 1 }, { code: "B", companyCount: 3 }], "B"],
    [[{ code: "A", companyCount: 2 }, { code: "B", companyCount: 2 }], null],
    [[{ code: "A", companyCount: 0 }], null],
  ])("picks the single leader of %p", (plans, expected) => {
    // Act / Assert
    expect(mostUsedPlan(plans)).toBe(expected);
  });
});

describe("companiesLabel", () => {
  it.each([[1, "1 company"], [0, "0 companies"], [undefined, "0 companies"], [4, "4 companies"]])(
    "says %p as %p",
    (count, expected) => {
      // Act / Assert
      expect(companiesLabel(count)).toBe(expected);
    },
  );
});
