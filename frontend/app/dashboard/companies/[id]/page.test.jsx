import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { goTo } from "@/lib/navigate";
import CompanyPage from "./page";

jest.mock("next/navigation", () => ({
  useParams: () => ({ id: "7" }),
  usePathname: () => "/dashboard/companies/7",
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: {
    get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(),
  },
}));
jest.mock("@/lib/navigate", () => ({ goTo: jest.fn() }));
jest.mock("@/hooks/useCurrentUser", () => ({
  ...jest.requireActual("@/hooks/useCurrentUser"),
  useCurrentUser: jest.fn(),
}));

const ok = (data) => Promise.resolve({ data: { success: true, data } });

const PAGE = {
  company: {
    Id: 7,
    Name: "Medilife Pharma",
    Key: "medilife",
    City: "Pune",
    Industry: "PHARMA",
    Plan: "STARTUP",
    PlanName: "Startup",
    IsActive: true,
    AdminState: "ACTIVE",
    Health: "INVITED",
    ContactEmail: "hello@medilife.test",
    CreatedAtUtc: "2026-11-01T10:00:00Z",
  },
  stats: {
    people: 48, clients: 120, visitsThisMonth: 310, lastSignInAt: null,
  },
  roles: { admins: 1, managers: 4, employees: 43 },
  seats: { used: 48, limit: 50, left: 2 },
  checklist: [
    { key: "ADMIN_JOINED", done: false },
    { key: "INDUSTRY_SET", done: true },
    { key: "PEOPLE_ADDED", done: true },
    { key: "CLIENTS_ADDED", done: true },
    { key: "FIRST_VISIT", done: true },
  ],
};
const MODULES = {
  plan: {
    code: "STARTUP", name: "Startup", pricePerUser: 149, userLimit: 50, modules: [],
  },
  modules: [],
};
const USERS_LIST = [
  {
    Id: 1,
    CompanyId: 7,
    FirstName: "Meera",
    LastName: "Rao",
    Email: "meera@medilife.test",
    RoleName: "Admin",
    IsActive: true,
  },
  {
    Id: 2,
    CompanyId: 8,
    FirstName: "Other",
    LastName: "Person",
    Email: "o@x.test",
    RoleName: "Employee",
    IsActive: true,
  },
];
const AUDIT = {
  items: [{
    id: 4,
    performedAt: new Date().toISOString(),
    eventType: "COMPANY_PLAN_CHANGED",
    entityType: "CompanyModules",
    company: { id: 7, name: "Medilife Pharma" },
    actor: { name: "Farhan M.", role: "SUPER_ADMIN" },
    oldValue: { plan: "STARTUP" },
    newValue: { plan: "PROFESSIONAL" },
  }],
  total: 1,
  pageSize: 15,
};

function answer(url) {
  if (url === "/companies/7/overview") return ok(PAGE);
  if (url === "/companies/7/modules") return ok(MODULES);
  if (url === "/users") return ok(USERS_LIST);
  if (url === "/audit-logs") return ok(AUDIT);
  if (url === "/plans") return ok([{ code: "STARTUP", name: "Startup", isActive: true }]);
  return ok([]);
}

async function renderPage() {
  const user = userEvent.setup();
  render(<CompanyPage />);
  await screen.findByRole("heading", { name: /Medilife Pharma/ });
  return user;
}

describe("CompanyPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
    api.get.mockImplementation(answer);
  });

  it("shows the company's numbers, setup checklist and details", async () => {
    // Act
    await renderPage();

    // Assert
    expect(screen.getByText("Pharma · Pune · Startup plan")).toBeInTheDocument();
    expect(screen.getByText("Admin invited")).toBeInTheDocument();
    expect(screen.getByText("310")).toBeInTheDocument();
    expect(screen.getByText("4 of 5 done")).toBeInTheDocument();
    const admin = screen.getByText("Company Admin joined").closest("li");
    expect(within(admin).getByText("Not done yet")).toBeInTheDocument();
    expect(screen.getByText("1 admin · 4 managers · 43 employees")).toBeInTheDocument();
  });

  it("lists only this company's people", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("tab", { name: "People" }));

    // Assert
    expect(await screen.findByText("Meera Rao")).toBeInTheDocument();
    expect(screen.queryByText("Other Person")).not.toBeInTheDocument();
  });

  it("shows people against the plan's limit and changes the plan", async () => {
    // Arrange
    const user = await renderPage();
    api.put.mockImplementation(() => ok(MODULES));

    // Act
    await user.click(screen.getByRole("tab", { name: "Plan & limits" }));
    expect(await screen.findByText("48 of 50 users")).toBeInTheDocument();
    expect(screen.getByText("2 places left")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Change plan" }));
    const dialog = await screen.findByRole("dialog", { name: "Change plan" });
    await user.click(within(dialog).getByRole("button", { name: /Change plan/ }));

    // Assert
    expect(api.put).toHaveBeenCalledWith("/companies/7/plan", { plan: "STARTUP" });
  });

  it("shows the company's activity", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("tab", { name: "Activity" }));

    // Assert
    expect(await screen.findByText("Plan STARTUP → PROFESSIONAL")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/audit-logs", { params: { companyId: 7, page: 1 } });
  });

  it("switches between the company's modules and role access", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("tab", { name: "Modules & access" }));

    // Assert
    expect(await screen.findByText("Startup plan")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Role access" }));
    await waitFor(() => expect(api.get)
      .toHaveBeenCalledWith("/companies/7/permissions", { params: { role: "MANAGER" } }));
  });

  it("deactivates the company from the header", async () => {
    // Arrange
    const user = await renderPage();
    api.patch.mockResolvedValue({ data: { success: true } });

    // Act
    await user.click(screen.getByRole("button", { name: "Deactivate" }));

    // Assert
    expect(api.patch).toHaveBeenCalledWith("/companies/7/status", { isActive: 0 });
    expect(await screen.findByText("Company deactivated.")).toBeInTheDocument();
  });

  it("is closed to everyone but WorKiya", () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 10, roleCode: "ADMIN" });

    // Act
    render(<CompanyPage />);

    // Assert
    expect(screen.getByText("Only WorKiya can open a company's page")).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });

  it("opens the company as its admin after a reason", async () => {
    // Arrange
    const user = await renderPage();
    api.post.mockResolvedValue({ data: { success: true } });
    await user.click(screen.getByRole("button", { name: "View as admin" }));
    const dialog = within(screen.getByRole("dialog", { name: "View as admin" }));

    // Act
    await user.click(dialog.getByRole("button", { name: /Start viewing/ }));
    expect(dialog.getByRole("alert")).toHaveTextContent("Say why you are viewing");
    await user.type(dialog.getByRole("textbox", { name: /Why are you viewing/ }), "Import help");
    await user.click(dialog.getByRole("button", { name: /Start viewing/ }));

    // Assert
    expect(api.post).toHaveBeenCalledWith("/companies/7/view-as", { reason: "Import help" });
    expect(goTo).toHaveBeenCalledWith("/dashboard");
  });

  it("cannot view a company whose admin has not joined", async () => {
    // Arrange
    api.get.mockImplementation((url) => (url === "/companies/7/overview"
      ? ok({ ...PAGE, company: { ...PAGE.company, AdminState: "PENDING" } }) : answer(url)));

    // Act
    await renderPage();

    // Assert
    expect(screen.getByRole("button", { name: "View as admin" })).toBeDisabled();
  });
});
