import {
  act, render, screen, waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { MESSAGES } from "@/hooks/usePasswordReset";
import { COMPANY_CODE_KEY } from "@/lib/companyCode";
import ForgotPasswordForm from "./ForgotPasswordForm";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { post: jest.fn() },
}));

const SENT = "If this account is registered, we have sent a 6-digit code to its email.";
const ACCOUNT = { companyCode: "GLOBEX", login: "eve@globex.test" };

function apiError(status, message) {
  return Object.assign(new Error(message), {
    isAxiosError: true,
    response: { status, data: { success: false, message } },
  });
}

async function askForCode(user, { code = "GLOBEX", login = "eve@globex.test" } = {}) {
  if (code) await user.type(screen.getByLabelText("Company code"), code);
  await user.type(screen.getByLabelText("Username or email"), login);
  await user.click(screen.getByRole("button", { name: /send code/i }));
  await screen.findByLabelText("6-digit code");
}

async function fillCodeStep(user, { code = "012345", password = "new-pass-1", confirm } = {}) {
  await user.type(screen.getByLabelText("6-digit code"), code);
  await user.type(screen.getByLabelText("New password"), password);
  await user.type(screen.getByLabelText("Confirm new password"), confirm ?? password);
  await user.click(screen.getByRole("button", { name: /reset password/i }));
}

describe("ForgotPasswordForm", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.post.mockResolvedValue({ data: { success: true, message: SENT } });
    localStorage.clear();
  });

  it("asks for a code with the trimmed company code and login, then the code step", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);

    // Act
    await askForCode(user, { code: " GLOBEX ", login: "  eve@globex.test " });

    // Assert
    expect(api.post).toHaveBeenCalledWith("/auth/forgot-password", ACCOUNT);
    expect(screen.getByRole("status")).toHaveTextContent(SENT);
    expect(screen.getByRole("button", { name: /resend code in 60s/i })).toBeDisabled();
  });

  it("asks for both boxes before calling the API, with a message under each", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);

    // Act
    await user.click(screen.getByRole("button", { name: /send code/i }));

    // Assert
    const code = screen.getByLabelText("Company code");
    await waitFor(() => expect(code).toHaveAccessibleDescription(MESSAGES.companyCode));
    expect(code).toHaveFocus();
    expect(screen.getByLabelText("Username or email"))
      .toHaveAccessibleDescription(MESSAGES.login);
    expect(api.post).not.toHaveBeenCalled();
  });

  it("accepts a username and pre-fills the code remembered on this device", async () => {
    // Arrange
    localStorage.setItem(COMPANY_CODE_KEY, "GLOBEX");
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);
    await waitFor(() => expect(screen.getByLabelText("Company code")).toHaveValue("GLOBEX"));

    // Act
    await askForCode(user, { code: "", login: "eve.k" });

    // Assert
    expect(api.post).toHaveBeenCalledWith("/auth/forgot-password", {
      companyCode: "GLOBEX", login: "eve.k",
    });
  });

  it("keeps only digits in the code box", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);
    await askForCode(user);

    // Act
    await user.type(screen.getByLabelText("6-digit code"), "12a-34 5678");

    // Assert
    expect(screen.getByLabelText("6-digit code")).toHaveValue("123456");
    expect(screen.getByLabelText("6-digit code")).toHaveAttribute("autocomplete", "one-time-code");
  });

  it("resets the password and offers to sign in", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);
    await askForCode(user);

    // Act
    await fillCodeStep(user);

    // Assert
    expect(api.post).toHaveBeenLastCalledWith("/auth/reset-password", {
      ...ACCOUNT, code: "012345", newPassword: "new-pass-1",
    });
    expect(await screen.findByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("status")).toHaveTextContent(/signed out on every device/i);
  });

  it.each([
    ["a short code", { code: "123" }, MESSAGES.code],
    ["a short password", { password: "short" }, MESSAGES.password],
    ["different passwords", { confirm: "other-pass-1" }, MESSAGES.confirm],
  ])("stops %s before calling the API", async (_label, input, message) => {
    // Arrange
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);
    await askForCode(user);

    // Act
    await fillCodeStep(user, input);

    // Assert
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it("shows the server's answer for a wrong code", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);
    await askForCode(user);
    api.post.mockRejectedValueOnce(apiError(400, "The code is wrong or has expired."));

    // Act
    await fillCodeStep(user);

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent("The code is wrong or has expired.");
    expect(screen.getByLabelText("6-digit code")).toBeInTheDocument();
  });

  it("lets the user resend after the countdown, or go back to change the account", async () => {
    // Arrange
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<ForgotPasswordForm />);
    await askForCode(user);

    // Act
    // One tick at a time: each second schedules the next.
    Array.from({ length: 60 }).forEach(() => act(() => jest.advanceTimersByTime(1000)));
    await user.click(screen.getByRole("button", { name: "Resend code" }));

    // Assert
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
    expect(api.post).toHaveBeenLastCalledWith("/auth/forgot-password", ACCOUNT);
    await user.click(screen.getByRole("button", { name: /use a different account/i }));
    expect(screen.getByLabelText("Username or email")).toHaveValue("eve@globex.test");
    expect(screen.getByLabelText("Company code")).toHaveValue("GLOBEX");
    jest.useRealTimers();
  });
});
