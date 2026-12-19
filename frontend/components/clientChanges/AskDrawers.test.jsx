import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import {
  askClientChange, checkDuplicates, DEFAULT_CLIENT_CHANGE_RULES,
} from "@/lib/clientChanges";
import AskAddDrawer from "./AskAddDrawer";
import AskChangeDrawer from "./AskChangeDrawer";
import AskRemoveModal from "./AskRemoveModal";

jest.mock("@/lib/clientChanges", () => ({
  ...jest.requireActual("@/lib/clientChanges"),
  checkDuplicates: jest.fn(),
  askClientChange: jest.fn(),
}));
jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn() },
}));
jest.mock("@/lib/companySetup", () => ({ listAreas: jest.fn(() => Promise.resolve([])) }));
jest.mock("@/hooks/useCustomFields", () => ({ useCustomFields: () => ({ fields: [] }) }));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({
    t: (key) => ({ "account.singular": "Client", "area.singular": "Area" }[key] || key),
  }),
}));
const mockTypes = [{
  id: 1,
  singular: "Doctor",
  plural: "Doctors",
  categories: [
    { id: 3, name: "Core", visitsPerMonth: 2 },
    { id: 4, name: "Super Core", visitsPerMonth: 3 },
  ],
}];
jest.mock("@/hooks/useCompanySetup", () => ({
  useCompanySetup: () => ({ clientTypes: mockTypes, features: { territory: false } }),
}));

const RULES = DEFAULT_CLIENT_CHANGE_RULES;
const ACCOUNT = {
  id: 9,
  name: "Lakshmi Narayan",
  phoneNumber: "98861 40512",
  clientTypeId: 1,
  categoryId: 3,
  categoryName: "Core",
  areaName: "Jayanagar",
  extraFields: {},
};
const sent = { request: { id: 50, client: { name: "x" } }, activityId: null };

const renderAdd = (onSent) => render(
  <AskAddDrawer rules={RULES} approver="your manager" onClose={jest.fn()} onSent={onSent} />,
);
const renderChange = (onSent) => render(
  <AskChangeDrawer account={ACCOUNT} approver="your manager" onClose={jest.fn()} onSent={onSent} />,
);

beforeEach(() => {
  jest.clearAllMocks();
  checkDuplicates.mockResolvedValue({ candidates: [] });
  askClientChange.mockResolvedValue(sent);
});

describe("AskAddDrawer", () => {
  it("warns about a possible duplicate while typing and lets the person dismiss it", async () => {
    // Arrange
    checkDuplicates.mockResolvedValue({
      candidates: [{
        id: 2,
        name: "Ramesh Iyer",
        category: "VIP",
        area: "Jayanagar",
        phone: "98450 22314",
        reason: "SAME_PHONE",
        visitsThisMonth: 3,
        ownerName: "Nandini",
      }],
    });
    const user = userEvent.setup();
    renderAdd(jest.fn());

    // Act
    await user.type(screen.getByLabelText("Name"), "Ramesh Iyar");
    const warning = await screen.findByText("This looks like someone already on the list");
    await user.click(screen.getByRole("button", { name: "No, this is a different doctor" }));

    // Assert
    expect(warning).not.toBeInTheDocument();
    expect(checkDuplicates).toHaveBeenLastCalledWith(expect.objectContaining({
      name: "Ramesh Iyar", clientTypeId: 1,
    }));
  });

  it("sends the new client for approval with its type and reason", async () => {
    // Arrange
    const onSent = jest.fn();
    const user = userEvent.setup();
    renderAdd(onSent);

    // Act
    await user.type(screen.getByLabelText("Name"), "Pallavi Shenoy");
    await user.selectOptions(screen.getByLabelText("Category"), "4");
    await user.type(screen.getByLabelText(/Why add them/), "New in the area");
    await user.click(screen.getByRole("button", { name: /Send for approval/ }));

    // Assert
    await waitFor(() => expect(onSent).toHaveBeenCalledWith(sent.request));
    expect(askClientChange).toHaveBeenCalledWith(expect.objectContaining({
      type: "NEW",
      source: "CLIENTS",
      reason: "New in the area",
      fields: expect.objectContaining({ name: "Pallavi Shenoy", clientTypeId: 1, categoryId: 4 }),
    }));
  });
});

describe("AskChangeDrawer", () => {
  it("highlights a changed field with the current value and needs a reason", async () => {
    // Arrange
    const user = userEvent.setup();
    renderChange(jest.fn());

    // Act
    await user.selectOptions(screen.getByLabelText("Category"), "4");
    await user.click(screen.getByRole("button", { name: /Send for approval/ }));

    // Assert
    expect(screen.getByLabelText("Category")).toHaveClass("wk-cc-chg");
    expect(screen.getByText("Core", { selector: "b" })).toBeInTheDocument();
    expect(screen.getByText(/Super Core needs 3 visits a month instead of 2/)).toBeInTheDocument();
    expect(screen.getByText("Say why it changes.")).toBeInTheDocument();
    expect(askClientChange).not.toHaveBeenCalled();
  });

  it("sends only the changed fields with the reason", async () => {
    // Arrange
    const onSent = jest.fn();
    const user = userEvent.setup();
    renderChange(onSent);

    // Act
    await user.selectOptions(screen.getByLabelText("Category"), "4");
    await user.type(screen.getByLabelText("Reason"), "Sees many patients now");
    await user.click(screen.getByRole("button", { name: /Send for approval/ }));

    // Assert
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(askClientChange).toHaveBeenCalledWith({
      type: "EDIT", accountId: 9, fields: { categoryId: 4 }, reason: "Sees many patients now",
    });
  });
});

describe("AskRemoveModal", () => {
  it("asks which client a duplicate is the same as before sending", async () => {
    // Arrange
    api.get.mockResolvedValue({
      data: { data: { items: [ACCOUNT, { id: 12, name: "Lakshmi N", areaName: "Jayanagar" }] } },
    });
    const onSent = jest.fn();
    const user = userEvent.setup();
    render(
      <AskRemoveModal
        account={ACCOUNT}
        rules={RULES}
        approver="your manager"
        singular="Client"
        onClose={jest.fn()}
        onSent={onSent}
      />,
    );

    // Act
    await user.click(screen.getByRole("button", { name: "Duplicate" }));
    await user.click(screen.getByRole("button", { name: /Send for approval/ }));
    const missingShown = Boolean(screen.queryByText("Choose which one."));
    await user.type(screen.getByLabelText("Which one is it the same as?"), "Lak");
    await user.click(await screen.findByRole("button", { name: /Lakshmi N/ }));
    await user.click(screen.getByRole("button", { name: /Send for approval/ }));

    // Assert
    expect(missingShown).toBe(true);
    expect(screen.queryByRole("button", { name: /^Lakshmi Narayan/ })).not.toBeInTheDocument();
    await waitFor(() => expect(askClientChange).toHaveBeenCalledWith({
      type: "REMOVE",
      accountId: 9,
      removalReason: "Duplicate",
      duplicateOfAccountId: 12,
      reason: null,
    }));
  });
});
