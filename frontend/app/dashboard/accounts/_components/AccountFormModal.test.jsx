import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import AccountFormModal from "./AccountFormModal";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { put: jest.fn(), post: jest.fn() },
}));
jest.mock("@/hooks/useCustomFields", () => ({ useCustomFields: () => ({ fields: [] }) }));
jest.mock("@/hooks/useCompanySetup", () => ({
  useCompanySetup: () => ({ clientTypes: [], features: { territory: false } }),
}));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({ t: (key) => key }),
  useSettingsCompany: () => ({ companyId: null, enabled: true }),
}));

const ACCOUNT = { id: 4, name: "Sunita Rao", extraFields: {} };
const needsApproval = {
  response: {
    status: 409,
    data: {
      errorCode: "CHANGE_NEEDS_APPROVAL",
      message: "Your client changes need approval. Send a request instead.",
    },
  },
};

describe("AccountFormModal: changes that need approval", () => {
  it("offers a Manager to send the edit as a request after a 409", async () => {
    // Arrange
    api.put.mockRejectedValue(needsApproval);
    const onNeedsApproval = jest.fn();
    const user = userEvent.setup();
    render(
      <AccountFormModal
        account={ACCOUNT}
        singular="Doctor"
        companies={[]}
        onClose={jest.fn()}
        onSaved={jest.fn()}
        onNeedsApproval={onNeedsApproval}
      />,
    );

    // Act
    await user.clear(screen.getByLabelText(/Doctor Name/));
    await user.type(screen.getByLabelText(/Doctor Name/), "Dr Sunita Rao");
    await user.click(screen.getByRole("button", { name: /Save Doctor/ }));
    await user.click(await screen.findByRole("button", { name: "Send as a request" }));

    // Assert
    expect(screen.getByText(/Send a request instead/)).toBeInTheDocument();
    expect(onNeedsApproval)
      .toHaveBeenCalledWith(expect.objectContaining({ name: "Dr Sunita Rao" }));
  });

  it("shows the plain error when no request can be offered", async () => {
    // Arrange
    api.put.mockRejectedValue(needsApproval);
    const user = userEvent.setup();
    render(
      <AccountFormModal
        account={ACCOUNT}
        singular="Doctor"
        companies={[]}
        onClose={jest.fn()}
        onSaved={jest.fn()}
        onNeedsApproval={null}
      />,
    );

    // Act
    await user.click(screen.getByRole("button", { name: /Save Doctor/ }));

    // Assert
    expect(await screen.findByText(/Send a request instead/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send as a request" })).not.toBeInTheDocument();
  });
});
