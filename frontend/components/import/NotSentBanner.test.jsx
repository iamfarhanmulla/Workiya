import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import NotSentBanner from "./NotSentBanner";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { post: jest.fn() },
}));

const batch = (value) => Promise.resolve({ data: { data: value } });

describe("NotSentBanner", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows nothing when every invite went out", () => {
    // Act
    const { container } = render(
      <NotSentBanner count={0} onDone={jest.fn()} showToast={jest.fn()} />,
    );

    // Assert
    expect(container).toBeEmptyDOMElement();
  });

  it("sends batch after batch and stops at the daily limit", async () => {
    // Arrange
    api.post
      .mockReturnValueOnce(batch({
        sent: 10, failed: 0, notSent: 8, quotaLeft: 5,
      }))
      .mockReturnValueOnce(batch({
        sent: 5, failed: 0, notSent: 3, quotaLeft: 0,
      }));
    const onDone = jest.fn();
    const showToast = jest.fn();
    render(<NotSentBanner count={18} onDone={onDone} showToast={showToast} />);

    // Act
    await userEvent.setup().click(screen.getByRole("button", { name: "Send now" }));

    // Assert
    expect(screen.getByText("18 invites are not sent yet.")).toBeInTheDocument();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(api.post).toHaveBeenCalledTimes(2);
    const message = expect.stringMatching(/15 sent\. Today's email limit/);
    expect(showToast).toHaveBeenCalledWith(message, "warning");
  });
});
