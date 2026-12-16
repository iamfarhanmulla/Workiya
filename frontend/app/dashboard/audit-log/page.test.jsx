import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import AuditLogPage from "./page";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn() },
}));
jest.mock("@/hooks/useCurrentUser", () => ({
  ...jest.requireActual("@/hooks/useCurrentUser"),
  useCurrentUser: jest.fn(),
}));

const ok = (data) => Promise.resolve({ data: { success: true, data } });

const ENTRY = {
  id: 41,
  performedAt: new Date().toISOString(),
  eventType: "COMPANY_MODULES_CHANGED",
  category: "PLATFORM",
  entityType: "CompanyModules",
  entityId: "2",
  targetName: null,
  company: { id: 2, name: "Globex" },
  actor: { id: 1, name: "Farhan M.", role: "SUPER_ADMIN" },
  oldValue: { REPORTS: true },
  newValue: { REPORTS: false },
  ipAddress: "49.36.1.2",
  userAgent: "Mozilla/5.0",
};
const EVENTS = [
  { key: "SECURITY", label: "Sign-in & security", events: ["AUTH_LOGOUT"] },
  { key: "PLATFORM", label: "Companies & plans", events: ["COMPANY_MODULES_CHANGED"] },
];

function answer(page) {
  return (url) => {
    if (url === "/companies") return ok([{ Id: 2, Name: "Globex" }]);
    if (url === "/audit-logs/events") return ok(EVENTS);
    return ok(page);
  };
}

const lastListQuery = () => api.get.mock.calls.filter(([url]) => url === "/audit-logs").at(-1)[1]
  .params;

async function renderPage(page = { items: [ENTRY], total: 1, pageSize: 15 }) {
  api.get.mockImplementation(answer(page));
  const user = userEvent.setup();
  render(<AuditLogPage />);
  await screen.findByRole("table");
  return user;
}

describe("AuditLogPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
  });

  it("lists the last 7 days with who, company, event and what changed", async () => {
    // Arrange / Act
    await renderPage();

    // Assert
    const row = within(screen.getByRole("table")).getByText("Globex").closest("tr");
    expect(within(row).getByText("Farhan M.")).toBeInTheDocument();
    expect(within(row).getByText("Super Admin")).toBeInTheDocument();
    expect(within(row).getByText("COMPANY_MODULES_CHANGED")).toBeInTheDocument();
    expect(within(row).getByText("reports: on → off")).toBeInTheDocument();
    expect(within(row).getByText(/^Today, /)).toBeInTheDocument();
    expect(lastListQuery()).toMatchObject({ page: 1, from: expect.any(String) });
  });

  it("filters by company, event group and time, starting again at page 1", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.selectOptions(screen.getByRole("combobox", { name: "Company filter" }), "2");
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Event filter" }),
      "CATEGORY:PLATFORM",
    );
    await user.selectOptions(screen.getByRole("combobox", { name: "Time filter" }), "All");

    // Assert
    await waitFor(() => expect(lastListQuery()).toEqual({
      page: 1, companyId: "2", category: "PLATFORM",
    }));
  });

  it("sums up the entries and shows each area, company and IP", async () => {
    // Arrange / Act
    await renderPage();

    // Assert
    const strip = within(screen.getByRole("region", { name: "Audit log summary" }));
    expect(strip.getByText("Last 7 days")).toBeInTheDocument();
    expect(strip.getByText("Failed sign-ins")).toBeInTheDocument();
    const row = within(within(screen.getByRole("table")).getByText("Globex").closest("tr"));
    expect(row.getByText("Companies & plans")).toHaveClass("wk-pill--warn");
    expect(row.getByText("49.36.1.2")).toHaveClass("wk-mono");
  });

  it("filters by area with the chips", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("button", { name: "Companies & plans" }));

    // Assert
    await waitFor(() => expect(lastListQuery()).toMatchObject({ category: "PLATFORM" }));
    expect(screen.getByRole("button", { name: "Companies & plans" }))
      .toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "false");
  });

  it("searches after a pause in typing", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.type(screen.getByRole("textbox", { name: "Search the audit log" }), "meera");

    // Assert
    await waitFor(() => expect(lastListQuery()).toMatchObject({ search: "meera" }));
  });

  it("shows everything about an entry, before and after", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("button", { name: "View" }));

    // Assert
    const dialog = screen.getByRole("dialog", { name: "Company modules changed" });
    expect(within(dialog).getByText("49.36.1.2")).toBeInTheDocument();
    expect(within(dialog).getByText("Mozilla/5.0")).toBeInTheDocument();
    const reports = within(dialog).getByText("reports").closest("tr");
    expect(within(reports).getByText("on")).toBeInTheDocument();
    expect(within(reports).getByText("off")).toBeInTheDocument();
  });

  it("pages through more than 15 entries", async () => {
    // Arrange
    const user = await renderPage({ items: [ENTRY], total: 31, pageSize: 15 });

    // Act
    await user.click(screen.getByRole("button", { name: "Next page" }));

    // Assert
    await waitFor(() => expect(lastListQuery()).toMatchObject({ page: 2 }));
  });

  it("says when nothing matches and turns Export off", async () => {
    // Arrange / Act
    api.get.mockImplementation(answer({ items: [], total: 0, pageSize: 15 }));
    render(<AuditLogPage />);

    // Assert
    expect(await screen.findByText("No entries")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Export CSV/ })).toBeDisabled();
  });

  it("downloads the matching entries as CSV", async () => {
    // Arrange
    const user = await renderPage();
    global.URL.createObjectURL = jest.fn(() => "blob:audit");
    global.URL.revokeObjectURL = jest.fn();
    const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    api.get.mockImplementation((url) => (url === "/audit-logs/export"
      ? Promise.resolve({ data: new Blob(["x"]) }) : answer({ items: [ENTRY], total: 1 })(url)));

    // Act
    await user.click(screen.getByRole("button", { name: /Export CSV/ }));

    // Assert
    expect(await screen.findByText("Audit log exported.")).toBeInTheDocument();
    const [, config] = api.get.mock.calls.find(([url]) => url === "/audit-logs/export");
    expect(config.responseType).toBe("blob");
    expect(config.params.page).toBeUndefined();
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });

  it("is closed to everyone but WorKiya", () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 10, roleCode: "ADMIN" });

    // Act
    render(<AuditLogPage />);

    // Assert
    expect(screen.getByText("Only WorKiya can see the audit log")).toBeInTheDocument();
  });
});
