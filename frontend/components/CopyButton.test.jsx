import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CopyButton from "./CopyButton";

describe("CopyButton", () => {
  it("copies the text and says so", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<CopyButton text="ACME" label="Copy company code" />);

    // Act
    await user.click(screen.getByRole("button", { name: "Copy company code" }));

    // Assert
    expect(await navigator.clipboard.readText()).toBe("ACME");
    expect(screen.getByRole("button", { name: "Copied" })).toHaveTextContent("Copied");
  });

  it("shows only the icon when compact", () => {
    // Act
    render(<CopyButton text="ACME" label="Copy company code" compact />);

    // Assert
    const button = screen.getByRole("button", { name: "Copy company code" });
    expect(button).toHaveTextContent("");
    expect(button).toHaveAttribute("title", "Copy company code");
  });

  it("stays quiet when the clipboard is blocked", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<CopyButton text="ACME" label="Copy company code" />);
    jest.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("blocked"));

    // Act
    await user.click(screen.getByRole("button", { name: "Copy company code" }));

    // Assert
    expect(screen.getByRole("button", { name: "Copy company code" })).toBeInTheDocument();
  });
});
