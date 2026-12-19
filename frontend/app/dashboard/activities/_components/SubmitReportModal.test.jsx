import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import SubmitReportModal from "./SubmitReportModal";

let mockModules = [];
jest.mock("@/hooks/useHasModule", () => ({
  useHasModule: () => (key) => mockModules.includes(key),
}));
jest.mock("@/lib/workDays", () => ({
  getCompanions: jest.fn(async () => [{ id: 9, name: "Sanjay Patil", designation: "ASM" }]),
  getDayRules: jest.fn(async () => ({ rules: { farVisitMeters: 500 } })),
}));

jest.mock("@/lib/apiClient", () => ({
  api: { post: jest.fn() },
  getErrorMessage: (err, fallback) => err?.response?.data?.message || fallback,
}));

const mockUseCustomFields = jest.fn(() => ({ fields: [], loading: false, reload: jest.fn() }));
jest.mock("@/lib/clientChanges", () => ({
  ...jest.requireActual("@/lib/clientChanges"),
  getClientChangeRules: jest.fn(async () => ({
    ...jest.requireActual("@/lib/clientChanges").DEFAULT_CLIENT_CHANGE_RULES,
    allowTag: true,
    tagAccuracyM: 50,
    untaggedVisitMode: "ASK",
  })),
}));
jest.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: () => ({ id: 3, roleCode: "EMPLOYEE" }),
}));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({ t: (key) => ({ "account.singular": "Client" }[key] || key) }),
}));

jest.mock("@/hooks/useCustomFields", () => ({
  useCustomFields: (...args) => mockUseCustomFields(...args),
}));

const PHOTO_TYPE = {
  id: 3, requiresCheckIn: false, minPhotos: 1, requiresSignature: true, isActive: true,
};
const mockUseActivityTypes = jest.fn(() => ({
  types: [PHOTO_TYPE], loading: false, reload: jest.fn(),
}));
jest.mock("@/hooks/useActivityTypes", () => ({
  useActivityTypes: (...args) => mockUseActivityTypes(...args),
}));

const ACTIVITY = {
  id: 5, companyId: 2, activityTypeId: 3, title: "Visit Dr Shah",
};

function renderModal(activity = ACTIVITY) {
  const showToast = jest.fn();
  const onSubmitted = jest.fn();
  render(
    <SubmitReportModal
      activity={activity}
      labels={{ submission: "Visit Report" }}
      onClose={jest.fn()}
      onSubmitted={onSubmitted}
      showToast={showToast}
    />,
  );
  return { showToast, onSubmitted };
}

async function fillAndSubmit(user, photoUrl) {
  await user.type(screen.getByLabelText(/^Photo URL/), photoUrl);
  await user.type(screen.getByLabelText(/^Signature URL/), "/uploads/sign.png");
  await user.click(screen.getByRole("button", { name: /^Submit$/ }));
}

describe("SubmitReportModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockModules = [];
  });

  it("sends who came along when the company has daily reports", async () => {
    // Arrange
    mockModules = ["DAILY_REPORTS"];
    api.post.mockResolvedValue({ data: { data: {} } });
    const user = userEvent.setup();
    renderModal();
    await screen.findByRole("option", { name: "Sanjay Patil · ASM" });

    // Act
    await user.selectOptions(screen.getByLabelText("Who came with you?"), "9");
    await fillAndSubmit(user, "/uploads/photo.jpg");

    // Assert
    expect(api.post).toHaveBeenCalledWith("/activities/5/submissions", expect.objectContaining({
      companionIds: [9],
    }));
  });

  it("leaves the companion picker out without daily reports", () => {
    // Arrange / Act
    renderModal();

    // Assert
    expect(screen.queryByLabelText("Who came with you?")).not.toBeInTheDocument();
  });

  it("reads the activity company's type and fields", () => {
    // Arrange / Act
    renderModal();

    // Assert
    expect(mockUseActivityTypes).toHaveBeenCalledWith(2);
    expect(mockUseCustomFields).toHaveBeenCalledWith("SUBMISSION", 2);
  });

  it("asks for the photo before posting when the type requires one", async () => {
    // Arrange
    const user = userEvent.setup();
    const { showToast } = renderModal();

    // Act
    await user.click(screen.getByRole("button", { name: /^Submit$/ }));

    // Assert
    expect(showToast).toHaveBeenCalledWith(
      "Photo URL is required for this visit type.",
      "warning",
    );
    expect(api.post).not.toHaveBeenCalled();
  });

  it("refuses a protocol-relative photo link", async () => {
    // Arrange
    const user = userEvent.setup();
    const { showToast } = renderModal();

    // Act
    await fillAndSubmit(user, "//evil.example/p.jpg");

    // Assert
    expect(showToast).toHaveBeenCalledWith(
      "Photo URL must be an http(s) URL or a /path.",
      "warning",
    );
    expect(api.post).not.toHaveBeenCalled();
  });

  it("sends the photo and signature links", async () => {
    // Arrange
    api.post.mockResolvedValue({ data: { success: true, data: { id: 11 } } });
    const user = userEvent.setup();
    const { onSubmitted } = renderModal();

    // Act
    await fillAndSubmit(user, "https://files.example.com/p.jpg");

    // Assert
    await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith("Visit Report submitted."));
    expect(api.post).toHaveBeenCalledWith("/activities/5/submissions", expect.objectContaining({
      photoUrl: "https://files.example.com/p.jpg",
      signatureUrl: "/uploads/sign.png",
    }));
  });

  it("points at the location card when the server needs a tag first", async () => {
    // Arrange
    const untagged = {
      ...ACTIVITY, accountId: 9, accountHasLocation: false, accountLocation: null,
    };
    api.post.mockRejectedValue({
      response: {
        status: 422,
        data: { errorCode: "LOCATION_TAG_REQUIRED", message: "Tag the location here first." },
      },
    });
    const user = userEvent.setup();
    const { showToast } = renderModal(untagged);
    await user.click(await screen.findByRole("button", { name: "Not now" }));
    const hidden = !screen.queryByText(/No location saved/);

    // Act
    await fillAndSubmit(user, "/uploads/photo.jpg");

    // Assert
    expect(hidden).toBe(true);
    expect(await screen.findByText(/No location saved for this client yet/)).toBeInTheDocument();
    expect(screen.getByText("Tag the location here before sending the report."))
      .toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Not now" })).not.toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith("Tag the location here first.", "error");
  });
});
