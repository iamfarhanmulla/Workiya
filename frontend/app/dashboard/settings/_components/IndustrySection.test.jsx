import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import IndustrySection from "./IndustrySection";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: {
    get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn(),
  },
}));

const mockUser = { current: { id: 1, roleCode: "SUPER_ADMIN" } };
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: () => mockUser.current }));

const mockReloadLabels = jest.fn(() => Promise.resolve());
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({ t: (key) => key, reload: mockReloadLabels }),
}));

const OFF = { territory: false, teamLevels: false, categories: false };
const INDUSTRIES = [
  {
    code: "GENERAL",
    label: "General",
    icon: "work",
    description: "Any business",
    features: OFF,
    clientTypes: [],
    terms: {},
    designations: [],
  },
  {
    code: "PHARMA",
    label: "Pharma",
    icon: "medication",
    description: "Doctors and chemists",
    features: { territory: true, teamLevels: true, categories: true },
    clientTypes: [{
      singular: "Doctor",
      fields: ["Speciality", "Qualification"],
      categories: [{ name: "A", visitsPerMonth: 4 }, { name: "B", visitsPerMonth: null }],
    }],
    terms: { "branch.singular": "HQ", "area.singular": "Area", "account.plural": "Doctors" },
    designations: ["ZM", "ABM", "MR"],
  },
];

const mockSetup = {
  industry: "GENERAL",
  features: OFF,
  industries: INDUSTRIES,
  reload: jest.fn(() => Promise.resolve()),
};
const mockUseCompanySetup = jest.fn(() => mockSetup);
jest.mock("@/hooks/useCompanySetup", () => ({
  useCompanySetup: (...args) => mockUseCompanySetup(...args),
}));

const ok = (data) => Promise.resolve({ data: { success: true, data } });
// Request config of the user's own company (no ?companyId).
const OWN = { params: {} };

function renderSection(companyId) {
  const notify = jest.fn();
  render(<IndustrySection notify={notify} companyId={companyId} />);
  return { notify, user: userEvent.setup() };
}

const valueOf = (term) => screen.getAllByRole("term")
  .find((dt) => dt.textContent === term).nextSibling.textContent;

describe("IndustrySection", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUser.current = { id: 1, roleCode: "SUPER_ADMIN" };
    api.put.mockImplementation(() => ok({}));
  });

  it("previews the current industry and offers to apply it again", () => {
    // Arrange / Act
    renderSection();

    // Assert
    expect(screen.getByRole("radio", { name: /general/i })).toHaveAttribute("aria-checked", "true");
    expect(valueOf("Client types")).toBe("One kind of client");
    expect(valueOf("Territory")).toBe("Off");
    expect(valueOf("Fields")).toBe("—");
    expect(valueOf("Words used")).toBe("Accounts");
    expect(screen.getByRole("button", { name: /apply setup again/i })).toBeInTheDocument();
  });

  it("chooses another industry, takes its features and applies the setup", async () => {
    // Arrange
    const { notify, user } = renderSection();

    // Act
    await user.click(screen.getByRole("radio", { name: /pharma/i }));
    const territoryOn = screen.getByRole("switch", { name: /territory/i }).checked;
    const preview = ["HQ → Area", "Speciality, Qualification", "ZM → ABM → MR", "A 4 · B –"]
      .map((text) => screen.queryByText(text) !== null);
    await user.click(screen.getByRole("button", { name: /use pharma setup/i }));

    // Assert
    expect(territoryOn).toBe(true);
    expect(preview).toEqual([true, true, true, true]);
    expect(api.put).toHaveBeenCalledWith("/setup/industry", {
      industry: "PHARMA",
      features: { territory: true, teamLevels: true, categories: true },
    }, OWN);
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Industry setup applied.", "success"));
    expect(mockSetup.reload).toHaveBeenCalled();
    expect(mockReloadLabels).toHaveBeenCalled();
  });

  it("saves only the switched features", async () => {
    // Arrange
    const { notify, user } = renderSection();

    // Act
    await user.click(screen.getByRole("switch", { name: /team levels/i }));
    await user.click(screen.getByRole("button", { name: /save features only/i }));

    // Assert
    expect(api.put).toHaveBeenCalledWith("/setup/features", {
      features: { ...OFF, teamLevels: true },
    }, OWN);
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Features saved.", "success"));
  });

  it("reads and saves the company a SUPER_ADMIN chose", async () => {
    // Arrange
    const { notify, user } = renderSection(6);

    // Act
    await user.click(screen.getByRole("button", { name: /apply setup again/i }));

    // Assert
    expect(mockUseCompanySetup).toHaveBeenCalledWith(6);
    expect(api.put).toHaveBeenCalledWith("/setup/industry", {
      industry: "GENERAL", features: OFF,
    }, { params: { companyId: 6 } });
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Industry setup applied.", "success"));
  });

  it("shows the server's message when the save fails and lets the admin try again", async () => {
    // Arrange
    api.put.mockRejectedValue(Object.assign(new Error("x"), {
      response: { data: { message: "Only admins can change the setup." } },
    }));
    const { notify, user } = renderSection();
    const save = screen.getByRole("button", { name: /save features only/i });

    // Act
    await user.click(save);

    // Assert
    await waitFor(() => expect(notify)
      .toHaveBeenCalledWith("Only admins can change the setup.", "error"));
    expect(save).toBeEnabled();
    expect(mockSetup.reload).not.toHaveBeenCalled();
  });

  it("shows a company admin the setup read-only: WorKiya decides it", async () => {
    // Arrange
    mockUser.current = { id: 2, roleCode: "ADMIN" };

    // Act
    const { user } = renderSection();
    await user.click(screen.getByRole("radio", { name: /Pharma/ }));

    // Assert
    expect(screen.getByRole("note")).toHaveTextContent(/set by WorKiya/);
    expect(screen.getByRole("radio", { name: /Pharma/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: /General/ })).toBeChecked();
    screen.getAllByRole("switch").forEach((s) => expect(s).toBeDisabled());
    expect(screen.queryByRole("button", { name: /Save features only/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /setup/ })).not.toBeInTheDocument();
    expect(valueOf("Client types")).toBe("One kind of client");
    expect(api.put).not.toHaveBeenCalled();
  });
});
