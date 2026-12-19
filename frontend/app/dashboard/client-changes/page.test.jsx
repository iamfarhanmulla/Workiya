import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import {
  approveRequests, decideRequest, getClientChange, listClientChanges,
} from "@/lib/clientChanges";
import ClientChangesPage from "./page";

jest.mock("@/lib/clientChanges", () => ({
  ...jest.requireActual("@/lib/clientChanges"),
  listClientChanges: jest.fn(),
  approveRequests: jest.fn(),
  getClientChange: jest.fn(),
  decideRequest: jest.fn(),
}));
jest.mock("@/lib/companySetup", () => ({ listAreas: jest.fn(() => Promise.resolve([])) }));
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({
    t: (key) => ({
      "account.singular": "Client",
      "account.plural": "Clients",
      "area.singular": "Area",
      "area.plural": "Areas",
    }[key] || key),
  }),
}));
jest.mock("@/hooks/useCompanySetup", () => ({
  useCompanySetup: () => ({
    clientTypes: [{
      id: 1, singular: "Doctor", plural: "Doctors", categories: [],
    }],
    features: { territory: false },
    access: null,
  }),
}));

const client = (id, name, extra = {}) => ({
  id, name, clientTypeId: 1, clientTypeName: "Doctor", areaName: "Jayanagar", ...extra,
});
const request = (id, type, extra = {}) => ({
  id,
  type,
  status: "PENDING",
  source: "CLIENTS",
  client: client(100 + id, `Client ${id}`),
  requestedBy: { id: 7, name: "Nandini Desai" },
  changes: {},
  candidates: [],
  possibleDuplicate: false,
  visitCount: 0,
  plannedVisits: { count: 0, firstDate: null },
  sentAt: new Date().toISOString(),
  ageDays: 0,
  ...extra,
});
const CANDIDATE = {
  id: 21,
  name: "Kavitha Reddy",
  category: "B",
  area: "Jayanagar",
  phone: "98450",
  reason: "SAME_PHONE",
};
const EDIT_CHANGES = {
  categoryId: {
    from: 3, to: 4, fromLabel: "Core", toLabel: "Super Core",
  },
  phoneNumber: { from: null, to: "080 2663" },
};
const ITEMS = [
  request(1, "NEW"),
  request(2, "NEW", { possibleDuplicate: true, candidates: [CANDIDATE] }),
  request(3, "EDIT", { changes: EDIT_CHANGES, reason: "Busy now" }),
];
const DATA = {
  items: ITEMS,
  total: 3,
  page: 1,
  pageSize: 15,
  counts: {
    NEW: 2, EDIT: 1, REMOVE: 0, ALL: 3,
  },
  kpis: {
    waiting: 3,
    waitingByType: { NEW: 2, EDIT: 1, REMOVE: 0 },
    over3Days: 0,
    oldestDays: 0,
    oldestNames: [],
    possibleDuplicates: 1,
    doneThisMonth: { approved: 4, rejected: 1 },
  },
};
const detail = (req, extra = {}) => ({
  request: req,
  mayDecide: true,
  client: {
    ...req.client, categoryId: 4, categoryName: "Core", phoneNumber: "98450",
  },
  candidates: req.candidates,
  effect: { plannedVisitsAffected: [], visitsNeededFrom: 2, visitsNeededTo: 3 },
  history: { requests: [], visitsLast6Months: 0, monthsWithVisits: 0 },
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  useCurrentUser.mockReturnValue({ id: 2, roleCode: "MANAGER" });
  listClientChanges.mockResolvedValue(DATA);
  decideRequest.mockResolvedValue({ client: { name: "x" } });
});

describe("ClientChangesPage", () => {
  it("approves the ticked requests together, never a possible duplicate", async () => {
    // Arrange
    approveRequests.mockResolvedValue({ approved: 2, skipped: [] });
    const user = userEvent.setup();
    render(<ClientChangesPage />);
    await screen.findByText("Client 1", { selector: ".wk-person-name" });

    // Act
    await user.click(screen.getByLabelText("Select Client 1"));
    await user.click(screen.getByLabelText("Select Client 3"));
    await user.click(screen.getByRole("button", { name: "Approve selected (2)" }));

    // Assert
    expect(screen.getByLabelText(/Client 2: possible duplicate/)).toBeDisabled();
    expect(screen.getByText("2 new · 1 change · 0 removals")).toBeInTheDocument();
    await waitFor(() => expect(approveRequests).toHaveBeenCalledWith([1, 3], null));
    expect(await screen.findByText("Approved 2.")).toBeInTheDocument();
  });

  it("keeps the existing client for a duplicate and copies the chosen details", async () => {
    // Arrange
    getClientChange.mockResolvedValue(detail(ITEMS[1]));
    const user = userEvent.setup();
    render(<ClientChangesPage />);
    await screen.findByText("Client 2", { selector: ".wk-person-name" });

    // Act
    await user.click(screen.getByRole("button", { name: "Review Client 2" }));
    await user.click(await screen.findByLabelText("Category: Core"));
    const compared = Boolean(screen.queryByText("Already on the list"));
    await user.click(screen.getByRole("button", { name: /Confirm/ }));

    // Assert
    expect(compared).toBe(true);
    await waitFor(() => expect(decideRequest).toHaveBeenCalledWith(2, {
      decision: "MERGE", mergeIntoAccountId: 21, applyToExisting: ["categoryId"],
    }, null));
  });

  it("needs a note to reject", async () => {
    // Arrange
    getClientChange.mockResolvedValue(detail(ITEMS[0]));
    const user = userEvent.setup();
    render(<ClientChangesPage />);
    await screen.findByText("Client 1", { selector: ".wk-person-name" });

    // Act
    await user.click(screen.getByRole("button", { name: "Review Client 1" }));
    await user.click(await screen.findByRole("button", { name: /Reject/ }));
    const blocked = decideRequest.mock.calls.length;
    await user.type(screen.getByLabelText(/Note to Nandini/), "Not in our area");
    await user.click(screen.getByRole("button", { name: /Reject/ }));

    // Assert
    expect(blocked).toBe(0);
    await waitFor(() => expect(decideRequest).toHaveBeenCalledWith(1, {
      decision: "REJECT", note: "Not in our area",
    }, null));
  });

  it("approves only the ticked fields of a change", async () => {
    // Arrange
    getClientChange.mockResolvedValue(detail(ITEMS[2]));
    const user = userEvent.setup();
    render(<ClientChangesPage />);
    await screen.findByText("Client 3", { selector: ".wk-person-name" });

    // Act
    await user.click(screen.getByRole("button", { name: "Review Client 3" }));
    await user.click(await screen.findByLabelText("Approve Phone"));
    const effect = screen.queryByText(/needs 3 visits a month instead of 2/);
    await user.click(screen.getByRole("button", { name: "Approve only category" }));

    // Assert
    expect(effect).not.toBeNull();
    await waitFor(() => expect(decideRequest).toHaveBeenCalledWith(3, {
      decision: "APPROVE", fields: ["categoryId"],
    }, null));
  });

  it("tells an employee the page is not part of their role", async () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 9, roleCode: "EMPLOYEE" });

    // Act
    render(<ClientChangesPage />);

    // Assert
    expect(await screen.findByText(/is not part of your role/)).toBeInTheDocument();
    expect(listClientChanges).not.toHaveBeenCalled();
  });
});
