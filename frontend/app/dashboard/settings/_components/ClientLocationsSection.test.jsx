import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DEFAULT_CLIENT_CHANGE_RULES, getClientChangeRules, saveClientChangeRules,
} from "@/lib/clientChanges";
import { DEFAULT_LOCATION_RULES } from "@/lib/clientLocations";
import ClientLocationsSection from "./ClientLocationsSection";
import { checkForm, toBody, toForm } from "./clientLocationsForm";

jest.mock("@/lib/clientChanges", () => ({
  ...jest.requireActual("@/lib/clientChanges"),
  getClientChangeRules: jest.fn(),
  saveClientChangeRules: jest.fn(),
}));
jest.mock("@/lib/workDays", () => ({
  getDayRules: jest.fn(async () => ({ rules: { farVisitMeters: 800 } })),
}));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({
    t: (key) => ({ "account.singular": "Doctor", "account.plural": "Doctors" }[key] || key),
  }),
}));

const RULES = {
  ...DEFAULT_CLIENT_CHANGE_RULES,
  ...DEFAULT_LOCATION_RULES,
  removalReasons: ["Retired"],
};

beforeEach(() => {
  jest.clearAllMocks();
  getClientChangeRules.mockResolvedValue(RULES);
  saveClientChangeRules.mockResolvedValue(RULES);
});

describe("clientLocationsForm", () => {
  it("checks the ranges and keeps the other client change rules in the body", () => {
    // Arrange
    const form = { ...toForm(RULES), tagAccuracyM: "30", untaggedVisitMode: "MUST" };
    // Act
    const body = toBody({ ...RULES, approver: "ADMINS" }, form);
    // Assert
    expect(body).toMatchObject({
      approver: "ADMINS", removalReasons: ["Retired"], tagAccuracyM: 30, untaggedVisitMode: "MUST",
    });
    expect(checkForm(form)).toBe("");
    expect(checkForm({ ...form, tagAccuracyM: "4" })).toMatch(/5 to 500/);
    expect(checkForm({ ...form, nearClientWarnM: "abc" })).toMatch(/0 to 500/);
  });
});

describe("ClientLocationsSection", () => {
  it("saves the location rules on top of the latest saved rules", async () => {
    // Arrange
    const notify = jest.fn();
    const user = userEvent.setup();
    render(<ClientLocationsSection companyId={7} notify={notify} />);
    const accuracy = await screen.findByLabelText("GPS accuracy in metres");
    // Act
    await user.click(screen.getByLabelText("First tag needs approval"));
    await user.clear(accuracy);
    await user.type(accuracy, "25");
    await user.click(screen.getByRole("button", { name: "Must tag" }));
    await user.click(screen.getByRole("button", { name: /Save changes/ }));
    // Assert
    await waitFor(() => expect(saveClientChangeRules).toHaveBeenCalledWith({
      ...RULES, firstTagNeedsApproval: false, tagAccuracyM: 25, untaggedVisitMode: "MUST",
    }, 7));
    expect(notify).toHaveBeenCalledWith("Location rules saved.", "success");
  });

  it("shows the far-visit distance from the daily report rules with a link to them", async () => {
    // Arrange
    render(<ClientLocationsSection companyId={null} notify={jest.fn()} />);
    // Act
    const link = await screen.findByRole("link", { name: /Edit in Daily report/ });
    // Assert
    expect(link).toHaveAttribute("href", "#day-rules");
    expect(await screen.findByText("800 m")).toBeInTheDocument();
    expect(screen.getByText("Visits to doctors with no location")).toBeInTheDocument();
  });

  it("refuses an accuracy out of range", async () => {
    // Arrange
    const notify = jest.fn();
    const user = userEvent.setup();
    render(<ClientLocationsSection companyId={7} notify={notify} />);
    const accuracy = await screen.findByLabelText("GPS accuracy in metres");
    // Act
    await user.clear(accuracy);
    await user.type(accuracy, "900");
    await user.click(screen.getByRole("button", { name: /Save changes/ }));
    // Assert
    expect(notify).toHaveBeenCalledWith("GPS accuracy must be 5 to 500 m.", "error");
    expect(saveClientChangeRules).not.toHaveBeenCalled();
  });
});
