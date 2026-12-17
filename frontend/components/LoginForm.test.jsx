import { configureStore } from "@reduxjs/toolkit";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { api } from "@/lib/apiClient";
import { COMPANY_CODE_KEY } from "@/lib/companyCode";
import authReducer, { selectUser } from "@/store/authSlice";
import LoginForm, { MESSAGES, findMissing } from "./LoginForm";

const mockPush = jest.fn();

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { post: jest.fn() },
}));

const USER = { id: 3, email: "user@example.com", roleCode: "EMPLOYEE" };
const WRONG = "Invalid company code, username or password.";

function renderForm() {
  const store = configureStore({ reducer: { auth: authReducer } });
  render(
    <Provider store={store}>
      <LoginForm />
    </Provider>,
  );
  return store;
}

async function fillAndSubmit(user, { code = "ACME", login = "user@example.com", remember } = {}) {
  if (code) await user.type(screen.getByLabelText("Company code"), code);
  if (login) await user.type(screen.getByLabelText("Username or email"), login);
  await user.type(screen.getByLabelText("Password"), "Secret#123");
  if (remember) await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: /sign in/i }));
}

const signedIn = (user = USER) => ({ data: { success: true, data: { user } } });

describe("LoginForm", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });

  it("submits company code, login and password, stores the user and navigates", async () => {
    // Arrange
    api.post.mockResolvedValue(signedIn());
    const store = renderForm();
    const user = userEvent.setup();

    // Act
    await fillAndSubmit(user, { remember: true });

    // Assert
    expect(api.post).toHaveBeenCalledWith("/auth/login", {
      companyCode: "ACME",
      login: "user@example.com",
      password: "Secret#123",
      rememberMe: true,
    });
    expect(selectUser(store.getState())).toEqual(USER);
    expect(mockPush).toHaveBeenCalledWith("/dashboard");
  });

  it("accepts a username instead of an email and sends rememberMe false", async () => {
    // Arrange
    api.post.mockResolvedValue(signedIn());
    renderForm();
    const user = userEvent.setup();

    // Act
    await fillAndSubmit(user, { login: "ravi.k" });

    // Assert
    expect(api.post.mock.calls[0][1]).toMatchObject({ login: "ravi.k", rememberMe: false });
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });

  it("shows the server error message and does not navigate", async () => {
    // Arrange
    api.post.mockRejectedValue({
      response: { status: 401, data: { success: false, message: WRONG } },
    });
    const store = renderForm();
    const user = userEvent.setup();

    // Act
    await fillAndSubmit(user);

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent(WRONG);
    expect(selectUser(store.getState())).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
    expect(localStorage.getItem(COMPANY_CODE_KEY)).toBeNull();
  });

  it("shows and hides the password", async () => {
    // Arrange
    renderForm();
    const user = userEvent.setup();
    const password = screen.getByLabelText("Password");

    // Act
    await user.click(screen.getByRole("button", { name: "Show password" }));

    // Assert
    expect(password).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toBeInTheDocument();
  });

  it("blocks an empty form with a message under each field and focuses the first", async () => {
    // Arrange
    renderForm();
    const user = userEvent.setup();

    // Act
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    // Assert
    expect(api.post).not.toHaveBeenCalled();
    const code = screen.getByLabelText("Company code");
    await waitFor(() => expect(code).toHaveAttribute("aria-invalid", "true"));
    expect(code).toHaveAccessibleDescription(MESSAGES.companyCode);
    expect(code).toHaveFocus();
    expect(screen.getByLabelText("Username or email"))
      .toHaveAccessibleDescription(MESSAGES.login);
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(MESSAGES.password);
  });

  it("flags only the missing field and clears its message once the user types", async () => {
    // Arrange
    renderForm();
    const user = userEvent.setup();
    await fillAndSubmit(user, { login: "" });
    const login = screen.getByLabelText("Username or email");
    await waitFor(() => expect(login).toHaveAccessibleDescription(MESSAGES.login));

    // Act
    await user.type(login, "r");

    // Assert
    expect(login).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText("Company code")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText("Password")).not.toHaveAttribute("aria-invalid");
    expect(api.post).not.toHaveBeenCalled();
  });

  it("trims the code and login and shows the signed-in state on success", async () => {
    // Arrange
    api.post.mockResolvedValue(signedIn());
    renderForm();
    const user = userEvent.setup();

    // Act
    await fillAndSubmit(user, { code: " acme ", login: "  user@example.com " });

    // Assert
    expect(api.post.mock.calls[0][1])
      .toMatchObject({ companyCode: "acme", login: "user@example.com" });
    expect(await screen.findByRole("button", { name: /signed in/i })).toBeDisabled();
  });

  it("remembers the company code on this device after signing in", async () => {
    // Arrange
    api.post.mockResolvedValue(signedIn());
    renderForm();
    const user = userEvent.setup();

    // Act
    await fillAndSubmit(user, { code: "ACME" });

    // Assert
    await waitFor(() => expect(localStorage.getItem(COMPANY_CODE_KEY)).toBe("ACME"));
  });

  it("never remembers the code a Super Admin signs in with", async () => {
    // Arrange
    api.post.mockResolvedValue(signedIn({ ...USER, roleCode: "SUPER_ADMIN" }));
    renderForm();
    const user = userEvent.setup();

    // Act
    await fillAndSubmit(user, { code: "PLATFORM" });

    // Assert
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/dashboard"));
    expect(localStorage.getItem(COMPANY_CODE_KEY)).toBeNull();
  });

  it("pre-fills the remembered code and lets the user clear it", async () => {
    // Arrange
    localStorage.setItem(COMPANY_CODE_KEY, "ACME");
    renderForm();
    const user = userEvent.setup();
    const code = screen.getByLabelText("Company code");
    await waitFor(() => expect(code).toHaveValue("ACME"));

    // Act
    await user.click(screen.getByRole("button", { name: "Not your company?" }));

    // Assert
    expect(code).toHaveValue("");
    expect(code).toHaveFocus();
    expect(localStorage.getItem(COMPANY_CODE_KEY)).toBeNull();
    expect(screen.queryByRole("button", { name: "Not your company?" })).toBeNull();
  });

  it("tells people where the code comes from without showing any code", () => {
    // Act
    renderForm();

    // Assert
    expect(screen.getByLabelText("Company code"))
      .toHaveAccessibleDescription("Your admin gives you this code.");
    expect(screen.getByLabelText("Company code")).toHaveValue("");
  });

  it("shows a connection message when the server is unreachable", async () => {
    // Arrange
    api.post.mockRejectedValue(new Error("Network Error"));
    renderForm();
    const user = userEvent.setup();

    // Act
    await fillAndSubmit(user);

    // Assert
    expect(await screen.findByText("Cannot connect to server.")).toBeInTheDocument();
  });

  it("sends a user with an admin-set password to choose their own", async () => {
    // Arrange
    api.post.mockResolvedValue(signedIn({ ...USER, mustChangePassword: true }));
    renderForm();
    const user = userEvent.setup();

    // Act
    await fillAndSubmit(user);

    // Assert
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/change-password"));
  });
});

describe("findMissing", () => {
  it("treats a code or login of only spaces as empty", () => {
    // Arrange
    const fields = { companyCode: "  ", login: " ", password: "x" };

    // Act
    const missing = findMissing(fields);

    // Assert
    expect(missing).toEqual({ companyCode: MESSAGES.companyCode, login: MESSAGES.login });
  });
});
