import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import {
  DEFAULT_CLIENT_CHANGE_RULES, getClientChangeRules, listMyRequests, withdrawRequest,
} from "@/lib/clientChanges";
import MyRequestsPage from "./page";

jest.mock("@/lib/clientChanges", () => ({
  ...jest.requireActual("@/lib/clientChanges"),
  getClientChangeRules: jest.fn(),
  listMyRequests: jest.fn(),
  withdrawRequest: jest.fn(),
}));
jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn(() => Promise.resolve({ data: { data: { byType: [] } } })) },
}));
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({
    t: (key) => ({ "account.singular": "Doctor", "account.plural": "Doctors" }[key] || key),
  }),
}));
jest.mock("@/hooks/useCompanySetup", () => ({
  useCompanySetup: () => ({ clientTypes: [], features: {}, access: null }),
}));

const base = {
  source: "CLIENTS",
  changes: {},
  candidates: [],
  visitCount: 0,
  plannedVisits: { count: 0 },
  sentAt: "2026-12-10T10:00:00Z",
  decidedBy: null,
  decisionNote: null,
};
const ITEMS = [
  {
    ...base, id: 1, type: "NEW", status: "PENDING", client: { name: "Revathi Menon" },
  },
  {
    ...base,
    id: 2,
    type: "NEW",
    status: "REJECTED",
    client: { name: "K. Raghu" },
    decidedBy: { name: "Sanjay Patil" },
    decidedAt: "2026-12-08T10:00:00Z",
    decisionNote: "Same as Raghavendra K.",
  },
];
const COUNTS = {
  ALL: 2, PENDING: 1, APPROVED: 0, PARTLY_APPROVED: 0, REJECTED: 1, MERGED: 0, WITHDRAWN: 0,
};

beforeEach(() => {
  jest.clearAllMocks();
  useCurrentUser.mockReturnValue({ id: 5, roleCode: "EMPLOYEE" });
  getClientChangeRules.mockResolvedValue({ ...DEFAULT_CLIENT_CHANGE_RULES, approver: "ADMINS" });
  listMyRequests.mockResolvedValue({
    items: ITEMS, total: 2, page: 1, pageSize: 15, counts: COUNTS,
  });
  withdrawRequest.mockResolvedValue({});
});

describe("MyRequestsPage", () => {
  it("lists the requests with the answer and withdraws a waiting one", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<MyRequestsPage />);
    await screen.findByText("Revathi Menon");

    // Act
    await user.click(screen.getByRole("button", { name: /Withdraw/ }));

    // Assert
    expect(screen.getByText(/Rejected by Sanjay Patil, 8 Dec/)).toBeInTheDocument();
    expect(screen.getByText("Same as Raghavendra K.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Withdraw/ })).toHaveLength(1);
    await waitFor(() => expect(withdrawRequest).toHaveBeenCalledWith(1));
    expect(await screen.findByText(/answered by an admin/)).toBeInTheDocument();
  });

  it("filters by status with a chip", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<MyRequestsPage />);
    await screen.findByText("Revathi Menon");

    // Act
    await user.click(screen.getByRole("button", { name: /Rejected/ }));

    // Assert
    await waitFor(() => expect(listMyRequests).toHaveBeenLastCalledWith({
      status: "REJECTED", page: 1, pageSize: 15,
    }));
    expect(screen.queryByRole("button", { name: /Kept existing/ })).not.toBeInTheDocument();
  });
});
