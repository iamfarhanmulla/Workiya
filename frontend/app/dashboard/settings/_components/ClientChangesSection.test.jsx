import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DEFAULT_CLIENT_CHANGE_RULES, getClientChangeRules, saveClientChangeRules,
} from "@/lib/clientChanges";
import ClientChangesSection from "./ClientChangesSection";
import { checkForm, toBody, toForm } from "./clientChangesForm";

jest.mock("@/lib/clientChanges", () => ({
  ...jest.requireActual("@/lib/clientChanges"),
  getClientChangeRules: jest.fn(),
  saveClientChangeRules: jest.fn(),
}));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({
    t: (key) => ({ "account.singular": "Doctor", "account.plural": "Doctors" }[key] || key),
  }),
}));

const RULES = { ...DEFAULT_CLIENT_CHANGE_RULES, removalReasons: ["Retired", "Duplicate"] };

beforeEach(() => {
  jest.clearAllMocks();
  getClientChangeRules.mockResolvedValue(RULES);
  saveClientChangeRules.mockResolvedValue(RULES);
});

describe("clientChangesForm", () => {
  it("cleans the reasons and refuses an empty list", () => {
    // Arrange
    const form = toForm({ ...RULES, removalReasons: [" Retired ", "", "Retired", "Moved"] });
    // Act
    const body = toBody(form);
    const problem = checkForm({ ...form, removalReasons: [" "] });
    // Assert
    expect(body.removalReasons).toEqual(["Retired", "Moved"]);
    expect(body.approver).toBe("MANAGER");
    expect(problem).toBe("Keep at least one reason for removing.");
    expect(checkForm(form)).toBe("");
  });
});

describe("ClientChangesSection", () => {
  it("saves the switches, the approver and an added removal reason", async () => {
    // Arrange
    const notify = jest.fn();
    const user = userEvent.setup();
    render(<ClientChangesSection companyId={7} notify={notify} />);
    await screen.findByText("Retired");

    // Act
    await user.click(screen.getByLabelText("Employees can ask to remove doctors"));
    await user.click(screen.getByRole("button", { name: "Admins only" }));
    await user.click(screen.getByRole("button", { name: "Need their manager's approval" }));
    await user.click(screen.getByRole("button", { name: /Edit/ }));
    await user.type(screen.getByLabelText("New reason"), "Closed");
    await user.click(screen.getByRole("button", { name: /^Add$/ }));
    await user.click(screen.getByRole("button", { name: /Save changes/ }));

    // Assert
    await waitFor(() => expect(saveClientChangeRules).toHaveBeenCalledWith({
      ...RULES,
      allowRemove: false,
      approver: "ADMINS",
      managerChangesNeedApproval: true,
      removalReasons: ["Retired", "Duplicate", "Closed"],
    }, 7));
    expect(getClientChangeRules).toHaveBeenCalledWith(7);
    expect(notify).toHaveBeenCalledWith("Client change rules saved.", "success");
  });

  it("does not save without a removal reason", async () => {
    // Arrange
    const notify = jest.fn();
    const user = userEvent.setup();
    render(<ClientChangesSection companyId={null} notify={notify} />);
    await screen.findByText("Retired");

    // Act
    await user.click(screen.getByRole("button", { name: /Edit/ }));
    await user.click(screen.getByRole("button", { name: "Remove Retired" }));
    await user.click(screen.getByRole("button", { name: "Remove Duplicate" }));
    await user.click(screen.getByRole("button", { name: /Save changes/ }));

    // Assert
    expect(notify).toHaveBeenCalledWith("Keep at least one reason for removing.", "error");
    expect(saveClientChangeRules).not.toHaveBeenCalled();
  });
});
