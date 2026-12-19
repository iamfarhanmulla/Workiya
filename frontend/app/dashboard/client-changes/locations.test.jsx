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
  useCompanySetup: () => ({ clientTypes: [], features: { territory: false }, access: null }),
}));

const SAVED = { latitude: 12.9421, longitude: 77.5689 };
const location = (kind, extra = {}) => ({
  kind,
  latitude: 12.9425,
  longitude: 77.5692,
  accuracyM: 12,
  from: kind === "MOVE" ? SAVED : null,
  address: null,
  distanceFromSavedM: kind === "MOVE" ? 1400 : null,
  checks: [],
  evidence: {
    near: 4, withGps: 4, maxNearM: 80, last3Near: kind === "MOVE" ? true : null,
  },
  nearestClient: { id: 30, name: "Kavya Medicals", distanceM: 140 },
  ...extra,
});
const request = (id, loc, extra = {}) => ({
  id,
  type: "LOCATION",
  status: "PENDING",
  source: "VISIT",
  activityId: 50 + id,
  client: {
    id: 100 + id, name: `Client ${id}`, clientTypeName: "Doctor", areaName: "Jayanagar",
  },
  requestedBy: { id: 7, name: "Nandini Desai" },
  needsLook: (loc.checks || []).length > 0,
  location: loc,
  sentAt: new Date().toISOString(),
  ageDays: 0,
  ...extra,
});
const WEAK = location("FIRST", { accuracyM: 64, checks: ["WEAK_GPS"], evidence: { withGps: 0 } });
const ITEMS = [
  request(1, location("FIRST")),
  request(2, location("MOVE", { accuracyM: 9, address: "Sri Sai Complex" }), {
    reason: "Shifted from 1 December",
  }),
  request(3, WEAK),
];
const DATA = {
  items: ITEMS,
  total: 3,
  page: 1,
  pageSize: 15,
  counts: { LOCATION: 3, ALL: 3 },
  kpis: { waiting: 3, waitingByType: { LOCATION: 3 } },
  locationKpis: {
    waiting: 3,
    waitingByKind: { FIRST: 2, MOVE: 1 },
    needsLook: 1,
    clientsWithLocation: 412,
    clientsTotal: 480,
    farVisitsThisMonth: 37,
    farVisitMeters: 500,
  },
};
const detail = (req) => ({
  request: req,
  mayDecide: true,
  client: { ...req.client, address: "22 Bull Temple Road", ...SAVED },
  checkIns: [{
    latitude: 12.9426,
    longitude: 77.5693,
    at: "2026-12-01T05:00:00Z",
    byName: "N",
    distanceFromNewM: 15,
  }],
});

async function openLocations(user) {
  render(<ClientChangesPage />);
  await user.click(await screen.findByRole("button", { name: /^Locations/ }));
  await screen.findByText("Client 1", { selector: ".wk-person-name" });
}

beforeEach(() => {
  jest.clearAllMocks();
  useCurrentUser.mockReturnValue({ id: 2, roleCode: "MANAGER" });
  listClientChanges.mockResolvedValue(DATA);
  decideRequest.mockResolvedValue({ client: { name: "Client 1" } });
});

describe("Client changes: Locations tab", () => {
  it("asks for type LOCATION and shows the location tiles and checks", async () => {
    // Arrange
    const user = userEvent.setup();
    // Act
    await openLocations(user);
    // Assert
    expect(listClientChanges).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: "PENDING", type: "LOCATION" }),
      null,
    );
    expect(screen.getByText("2 first tags · 1 move")).toBeInTheDocument();
    expect(screen.getByText("86% · 68 still to tag")).toBeInTheDocument();
    expect(screen.getByText("4 of 4 earlier check-ins within 80 m")).toBeInTheDocument();
    expect(screen.getByText("Moved 1.4 km · last 3 check-ins near the new spot"))
      .toBeInTheDocument();
    expect(screen.getByText("Weak GPS (±64 m)")).toBeInTheDocument();
    expect(screen.getAllByText("First tag", { selector: ".wk-cc-req" })).toHaveLength(2);
  });

  it("bulk-approves good rows only; a row that needs a look can't be ticked", async () => {
    // Arrange
    approveRequests.mockResolvedValue({ approved: 2, skipped: [] });
    const user = userEvent.setup();
    await openLocations(user);
    // Act
    await user.click(screen.getByLabelText(/Select every request/));
    await user.click(screen.getByRole("button", { name: "Approve selected (2)" }));
    // Assert
    expect(screen.getByLabelText(/Client 3: needs a closer look/)).toBeDisabled();
    await waitFor(() => expect(approveRequests).toHaveBeenCalledWith([1, 2], null));
  });

  it("filters first tags or moves", async () => {
    // Arrange
    const user = userEvent.setup();
    await openLocations(user);
    // Act
    await user.selectOptions(screen.getByLabelText("Kind of location request"), "MOVE");
    // Assert
    await waitFor(() => expect(listClientChanges).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: "LOCATION", kind: "MOVE" }),
      null,
    ));
  });
});

describe("Client changes: location review", () => {
  it("approves a first tag from the drawer with the diagram and maps link", async () => {
    // Arrange
    getClientChange.mockResolvedValue(detail(ITEMS[0]));
    const user = userEvent.setup();
    await openLocations(user);
    // Act
    await user.click(screen.getByRole("button", { name: "Review Client 1" }));
    const link = await screen.findByRole("link", { name: /Open in Google Maps/ });
    const drawn = Boolean(screen.queryByRole("img", { name: /Location diagram/ }));
    const nearest = Boolean(screen.queryByText("Kavya Medicals, 140 m"));
    const href = link.getAttribute("href");
    const target = link.getAttribute("target");
    await user.click(screen.getByRole("button", { name: /Approve location/ }));
    // Assert
    expect(href).toBe("https://www.google.com/maps?q=12.9425,77.5692");
    expect(target).toBe("_blank");
    expect(drawn).toBe(true);
    expect(nearest).toBe(true);
    await waitFor(() => expect(decideRequest)
      .toHaveBeenCalledWith(1, { decision: "APPROVE" }, null));
  });

  it("approves a move with the address, and needs a note to reject", async () => {
    // Arrange
    getClientChange.mockResolvedValue(detail(ITEMS[1]));
    const user = userEvent.setup();
    await openLocations(user);
    await user.click(screen.getByRole("button", { name: "Review Client 2" }));
    await screen.findByText(/Shifted from 1 December/);
    const box = screen.getByLabelText(/Also update the address to "Sri Sai Complex"/);
    const line = screen.queryByText("1.4 km", { selector: ".wk-geo-line-label" });
    // Act
    await user.click(screen.getByRole("button", { name: /Reject/ }));
    const refused = Boolean(screen.queryByText("Add a note saying why."));
    await user.click(screen.getByRole("button", { name: /Approve move/ }));
    // Assert
    expect(refused).toBe(true);
    expect(box).toBeChecked();
    expect(line).not.toBeNull();
    expect(decideRequest).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(decideRequest).toHaveBeenCalledWith(
      2,
      { decision: "APPROVE", updateAddress: true },
      null,
    ));
  });

  it("rejects a move with a note and without the address", async () => {
    // Arrange
    getClientChange.mockResolvedValue(detail(ITEMS[1]));
    const user = userEvent.setup();
    await openLocations(user);
    await user.click(screen.getByRole("button", { name: "Review Client 2" }));
    // Act
    await user.type(await screen.findByLabelText(/Note to Nandini/), "Same building");
    await user.click(screen.getByRole("button", { name: /Reject/ }));
    // Assert
    await waitFor(() => expect(decideRequest).toHaveBeenCalledWith(
      2,
      { decision: "REJECT", note: "Same building" },
      null,
    ));
  });
});
