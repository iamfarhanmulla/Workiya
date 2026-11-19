import { render, screen } from "@testing-library/react";
import { installBrowserStubs } from "@/test-utils/browserStubs";
import ForgotPasswordPage, { metadata } from "./page";

describe("ForgotPasswordPage", () => {
  beforeEach(() => installBrowserStubs());

  it("asks for the work email, with a way back to sign in", () => {
    // Act
    render(<ForgotPasswordPage />);

    // Assert
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Forgot your password?");
    expect(screen.getByLabelText("Work email")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /send code/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute("href", "/login");
    expect(metadata.title).toBe("WorKiya Reset password");
  });
});
