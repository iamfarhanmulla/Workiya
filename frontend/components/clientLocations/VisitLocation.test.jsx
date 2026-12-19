import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  askClientChange, DEFAULT_CLIENT_CHANGE_RULES, getClientChangeRules,
} from "@/lib/clientChanges";
import VisitLocation from "./VisitLocation";
import useVisitLocation from "./useVisitLocation";

jest.mock("@/lib/clientChanges", () => ({
  ...jest.requireActual("@/lib/clientChanges"),
  getClientChangeRules: jest.fn(),
  askClientChange: jest.fn(),
}));
jest.mock("@/lib/workDays", () => ({
  getDayRules: jest.fn(async () => ({ rules: { farVisitMeters: 500 } })),
}));
jest.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: () => ({ id: 3, roleCode: "EMPLOYEE" }),
}));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({ t: (key) => ({ "account.singular": "Doctor" }[key] || key) }),
}));

const SAVED = { latitude: 12.9421, longitude: 77.5689 };
const UNTAGGED = {
  id: 5, accountId: 9, accountName: "Kavya Rao", accountHasLocation: false, accountLocation: null,
};
const TAGGED = {
  ...UNTAGGED, accountName: "Lakshmi N", accountHasLocation: true, accountLocation: SAVED,
};
const FAR_CHECK_IN = { latitude: SAVED.latitude + 0.0126, longitude: SAVED.longitude };

let geo;
function mockGeolocation() {
  geo = { success: null, error: null };
  navigator.geolocation = {
    watchPosition: jest.fn((ok, bad) => {
      geo.success = ok;
      geo.error = bad;
      return 42;
    }),
    clearWatch: jest.fn(),
    getCurrentPosition: jest.fn(),
  };
}
const fix = (accuracy) => act(() => geo.success({
  coords: { latitude: 12.95, longitude: 77.57, accuracy },
}));

function Harness({ activity, checkIn = null, showToast }) {
  const loc = useVisitLocation(activity, checkIn);
  return <VisitLocation activity={activity} checkIn={checkIn} loc={loc} showToast={showToast} />;
}

function renderCard(activity, extra = {}, rules = {}) {
  getClientChangeRules.mockResolvedValue({
    ...DEFAULT_CLIENT_CHANGE_RULES, tagAccuracyM: 50, ...rules,
  });
  const showToast = jest.fn();
  const view = render(<Harness activity={activity} showToast={showToast} {...extra} />);
  return { showToast, ...view };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGeolocation();
  askClientChange.mockResolvedValue({ request: { id: 70, status: "PENDING" } });
});

describe("VisitLocation: first tag", () => {
  it("turns Tag location here on only when the GPS is within the limit", async () => {
    // Arrange
    renderCard(UNTAGGED);
    const button = await screen.findByRole("button", { name: /Tag location here/ });
    // Act
    fix(64);
    const weak = button.disabled;
    fix(12);
    // Assert
    expect(weak).toBe(true);
    expect(button).toBeEnabled();
    expect(navigator.geolocation.watchPosition).toHaveBeenCalledWith(
      expect.any(Function),
      expect.any(Function),
      expect.objectContaining({ enableHighAccuracy: true }),
    );
  });

  it("sends the tag as a LOCATION request and then shows it waiting", async () => {
    // Arrange
    const user = userEvent.setup();
    const { showToast } = renderCard(UNTAGGED);
    await screen.findByRole("button", { name: /Tag location here/ });
    fix(12);
    // Act
    await user.click(screen.getByRole("button", { name: /Tag location here/ }));
    // Assert
    expect(askClientChange).toHaveBeenCalledWith({
      type: "LOCATION",
      accountId: 9,
      activityId: 5,
      latitude: 12.95,
      longitude: 77.57,
      accuracyM: 12,
    });
    expect(await screen.findByText("Location waiting for approval")).toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith("Sent for approval.", "success");
    expect(navigator.geolocation.clearWatch).toHaveBeenCalledWith(42);
  });

  it("hides Not now when tagging is a must, and copes with a denied permission", async () => {
    // Arrange
    renderCard(UNTAGGED, {}, { untaggedVisitMode: "MUST" });
    await screen.findByRole("button", { name: /Tag location here/ });
    // Act
    act(() => geo.error({ code: 1 }));
    // Assert
    expect(screen.queryByRole("button", { name: "Not now" })).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/Location is blocked/);
    expect(screen.getByRole("button", { name: /Tag location here/ })).toBeDisabled();
  });

  it("closes the card on Not now and stops watching the GPS", async () => {
    // Arrange
    const user = userEvent.setup();
    renderCard(UNTAGGED);
    // Act
    await user.click(await screen.findByRole("button", { name: "Not now" }));
    // Assert
    expect(screen.queryByText(/No location saved/)).not.toBeInTheDocument();
    expect(navigator.geolocation.clearWatch).toHaveBeenCalledWith(42);
  });
});

describe("VisitLocation: far from the saved spot", () => {
  it("asks to move with a reason and an address from the sheet", async () => {
    // Arrange
    const user = userEvent.setup();
    renderCard(TAGGED, { checkIn: FAR_CHECK_IN });
    await screen.findByText("You are 1.4 km from the saved location");
    await user.click(screen.getByRole("button", { name: /Doctor has moved/ }));
    fix(9);
    const send = screen.getByRole("button", { name: /Send for approval/ });
    const before = send.disabled;
    // Act
    await user.type(screen.getByLabelText(/What changed/), "Shifted to 30th Cross");
    await user.type(screen.getByLabelText(/New address/), "Sri Sai Complex");
    await user.click(send);
    // Assert
    expect(before).toBe(true);
    expect(askClientChange).toHaveBeenCalledWith(expect.objectContaining({
      type: "LOCATION", accuracyM: 9, reason: "Shifted to 30th Cross", address: "Sri Sai Complex",
    }));
    expect(await screen.findByText("Location waiting for approval")).toBeInTheDocument();
  });

  it("dismisses the warning for a visit elsewhere and shows nothing when near", async () => {
    // Arrange
    const user = userEvent.setup();
    const { rerender, showToast } = renderCard(TAGGED, { checkIn: FAR_CHECK_IN });
    // Act
    await user.click(await screen.findByRole("button", { name: "I met them somewhere else" }));
    // Assert
    expect(screen.queryByText(/from the saved location/)).not.toBeInTheDocument();
    rerender(<Harness activity={TAGGED} checkIn={SAVED} showToast={showToast} />);
    expect(screen.queryByText(/from the saved location/)).not.toBeInTheDocument();
  });

  it("says a location is waiting when one was already asked for", async () => {
    // Arrange
    const pending = { ...TAGGED, pendingLocationRequest: { id: 4, kind: "MOVE" } };
    // Act
    renderCard(pending, { checkIn: FAR_CHECK_IN });
    // Assert
    expect(await screen.findByText("Location waiting for approval")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /has moved/ })).not.toBeInTheDocument();
  });
});
