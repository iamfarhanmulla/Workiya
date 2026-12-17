import { render, screen } from "@testing-library/react";
import InviteStatusPill from "./InviteStatusPill";

describe("InviteStatusPill", () => {
  it.each([
    [{ InviteStatus: "Expired" }, "Invite expired", "wk-pill--missed"],
    [{ InviteStatus: "NotSent" }, "Not sent yet", "wk-pill--neutral"],
    [{ InviteStatus: "Invited" }, "Invited", "wk-pill--pending"],
    [{ MustChangePassword: true, IsActive: true }, "Temporary password", "wk-pill--review"],
  ])("shows %o as a plain pill with an icon and the words", (row, label, tone) => {
    // Arrange / Act
    render(<InviteStatusPill row={row} />);

    // Assert
    const pill = screen.getByText(label);
    expect(pill).toHaveClass("wk-pill", "wk-pill--plain", tone);
    expect(pill.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("falls back to Active / Inactive for an accepted person", () => {
    // Arrange / Act
    render(<InviteStatusPill row={{ IsActive: false }} />);

    // Assert
    expect(screen.getByText("Inactive")).toHaveClass("wk-state");
  });
});
