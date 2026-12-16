import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import SubmissionDetails, { visitBoxes } from "./SubmissionDetails";

jest.mock("@/lib/apiClient", () => ({
  api: { get: jest.fn(), patch: jest.fn() },
  getErrorMessage: (err, fallback) => err?.response?.data?.message || fallback,
}));

const mockUseCustomFields = jest.fn(() => ({ fields: [], loading: false, reload: jest.fn() }));
jest.mock("@/hooks/useCustomFields", () => ({
  useCustomFields: (...args) => mockUseCustomFields(...args),
}));

function mockSubmission(overrides) {
  api.get.mockResolvedValue({
    data: {
      success: true,
      data: {
        id: 9, companyId: 4, reviewStatus: "Approved", notes: "Met the doctor", ...overrides,
      },
    },
  });
}

function renderDetails() {
  render(
    <SubmissionDetails
      submissionId={9}
      title="Report"
      isStaff
      onReviewed={jest.fn()}
      showToast={jest.fn()}
    />,
  );
}

describe("SubmissionDetails", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("links a safe photo and reads the submission company's fields", async () => {
    // Arrange
    mockSubmission({ photoUrl: "https://files.example.com/p.jpg" });

    // Act
    renderDetails();

    // Assert
    expect(await screen.findByRole("link", { name: "View photo" }))
      .toHaveAttribute("href", "https://files.example.com/p.jpg");
    expect(mockUseCustomFields).toHaveBeenLastCalledWith("SUBMISSION", 4);
  });

  it("does not link off-site protocol-relative or backslash URLs", async () => {
    // Arrange
    mockSubmission({ photoUrl: "//evil.example/p.jpg", signatureUrl: "/\\evil.example" });

    // Act
    renderDetails();

    // Assert
    expect(await screen.findByText("Met the doctor")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View photo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View signature" })).not.toBeInTheDocument();
  });

  it("heads a pending report with its sender and the visit's times", async () => {
    // Arrange
    mockSubmission({
      reviewStatus: "Pending",
      submittedByName: "Ravi Kumar",
      submittedAtUtc: "2026-10-21T11:00:00Z",
      checkInAtUtc: "2026-10-21T09:00:00Z",
      checkOutAtUtc: "2026-10-21T10:10:00Z",
      rating: 4,
    });

    // Act
    renderDetails();

    // Assert
    expect(await screen.findByText("Ravi Kumar")).toBeInTheDocument();
    expect(screen.getByText("Awaiting review")).toBeInTheDocument();
    const spent = screen.getByText("Time spent").parentElement;
    expect(within(spent).getByText("1h 10m")).toBeInTheDocument();
    expect(screen.getByText("4 / 5")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your decision" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reject" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument();
  });

  it("hides the decision once a report is reviewed", async () => {
    // Arrange
    mockSubmission({ reviewComment: "Fine", reviewedByName: "Mona" });

    // Act
    renderDetails();

    // Assert
    expect(await screen.findByText("Fine")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(screen.queryByText("Time spent")).not.toBeInTheDocument();
  });

  it("shows the server message and re-enables the buttons when a review fails", async () => {
    // Arrange
    mockSubmission({ reviewStatus: "Pending" });
    api.patch.mockRejectedValue({ response: { data: { message: "Too late." } } });
    const showToast = jest.fn();
    const user = userEvent.setup();
    render(
      <SubmissionDetails
        submissionId={9}
        title="Report"
        isStaff
        onReviewed={jest.fn()}
        showToast={showToast}
      />,
    );

    // Act
    await user.type(await screen.findByLabelText("Review comment"), "  ");
    await user.click(screen.getByRole("button", { name: "Reject" }));

    // Assert
    expect(api.patch).toHaveBeenCalledWith("/submissions/9/review", {
      status: "Rejected", comment: null,
    });
    expect(showToast).toHaveBeenCalledWith("Too late.", "error");
    expect(screen.getByRole("button", { name: "Reject" })).toBeEnabled();
  });

  it("lists only the visit boxes it has values for", () => {
    // Arrange
    const submission = { checkInAtUtc: "2026-10-21T09:00:00Z", rating: null };

    // Act
    const boxes = visitBoxes(submission).map((b) => b.label);

    // Assert
    expect(boxes).toEqual(["Check-in"]);
  });
});
