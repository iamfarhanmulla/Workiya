import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import {
  addVisit, askClientChange, checkDuplicates, DEFAULT_CLIENT_CHANGE_RULES,
} from "@/lib/clientChanges";
import AddVisitSheet from "./AddVisitSheet";

jest.mock("@/lib/clientChanges", () => ({
  ...jest.requireActual("@/lib/clientChanges"),
  addVisit: jest.fn(),
  askClientChange: jest.fn(),
  checkDuplicates: jest.fn(),
}));
jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn() },
}));
jest.mock("@/lib/companySetup", () => ({ listAreas: jest.fn(() => Promise.resolve([])) }));
jest.mock("@/hooks/useCustomFields", () => ({ useCustomFields: () => ({ fields: [] }) }));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({
    t: (key) => ({ "account.singular": "Client", "account.plural": "Clients" }[key] || key),
  }),
}));
const mockTypes = [{
  id: 1, singular: "Doctor", plural: "Doctors", categories: [{ id: 3, name: "B" }],
}];
jest.mock("@/hooks/useCompanySetup", () => ({
  useCompanySetup: () => ({ clientTypes: mockTypes, features: { territory: false } }),
}));

const page = (items) => Promise.resolve({ data: { data: { items, total: items.length } } });
const ask = (add = true) => ({
  rules: DEFAULT_CLIENT_CHANGE_RULES, approver: "your manager", add,
});

beforeEach(() => {
  jest.clearAllMocks();
  checkDuplicates.mockResolvedValue({ candidates: [] });
});

describe("AddVisitSheet", () => {
  it("starts a visit to one of the person's own clients", async () => {
    // Arrange
    api.get.mockReturnValue(page([{
      id: 4, name: "Ramesh Iyer", categoryName: "VIP", areaName: "Jayanagar",
    }]));
    addVisit.mockResolvedValue({ activityId: 77, accountId: 4 });
    const onStarted = jest.fn();
    const user = userEvent.setup();
    render(<AddVisitSheet ask={ask()} onClose={jest.fn()} onStarted={onStarted} />);

    // Act
    await user.type(screen.getByLabelText("Search your clients"), "Ram");
    await user.click(await screen.findByRole("button", { name: /Ramesh Iyer/ }));

    // Assert
    await waitFor(() => expect(onStarted).toHaveBeenCalledWith(77));
    expect(addVisit).toHaveBeenCalledWith(4);
    expect(api.get).toHaveBeenCalledWith("/accounts", {
      params: { search: "Ram", page: 1, pageSize: 15 },
    });
  });

  it("adds someone new from the visit and starts the visit straight away", async () => {
    // Arrange
    api.get.mockReturnValue(page([]));
    askClientChange.mockResolvedValue({ request: { id: 5 }, activityId: 88 });
    const onStarted = jest.fn();
    const user = userEvent.setup();
    render(<AddVisitSheet ask={ask()} onClose={jest.fn()} onStarted={onStarted} />);

    // Act
    await user.type(screen.getByLabelText("Search your clients"), "Pallavi");
    await user.click(await screen.findByRole("button", { name: 'Add "Pallavi" as a new client' }));
    await user.type(screen.getByLabelText("Mobile"), "97411 66208");
    await user.click(screen.getByRole("button", { name: /Save and start visit/ }));

    // Assert
    await waitFor(() => expect(onStarted).toHaveBeenCalledWith(88));
    expect(askClientChange).toHaveBeenCalledWith({
      type: "NEW",
      source: "VISIT",
      visitNow: true,
      fields: expect.objectContaining({
        name: "Pallavi", phoneNumber: "97411 66208", clientTypeId: 1,
      }),
    });
  });

  it("does not offer a new client when the rules do not allow it", async () => {
    // Arrange
    api.get.mockReturnValue(page([]));
    const user = userEvent.setup();
    render(<AddVisitSheet ask={ask(false)} onClose={jest.fn()} onStarted={jest.fn()} />);

    // Act
    await user.type(screen.getByLabelText("Search your clients"), "Nobody");
    await screen.findByText('No client called "Nobody"');

    // Assert
    expect(screen.queryByRole("button", { name: /as a new client/ })).not.toBeInTheDocument();
  });
});
