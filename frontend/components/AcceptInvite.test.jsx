import { configureStore } from "@reduxjs/toolkit";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { api } from "@/lib/apiClient";
import authReducer, { selectUser } from "@/store/authSlice";
import { MESSAGES } from "@/hooks/usePasswordReset";
import { installBrowserStubs } from "@/test-utils/browserStubs";
import AcceptInvite from "./AcceptInvite";

const mockPush = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { post: jest.fn() },
}));

const TOKEN = "A".repeat(43);
const INVITE = {
  email: "priya@acme.test",
  firstName: "Priya",
  companyName: "Acme Pharma",
  roleName: "Employee",
  inviterName: "Ravi Sharma",
  managerName: "Ravi Sharma",
};
const USER = { id: 50, email: INVITE.email, roleCode: "EMPLOYEE" };

function renderPage(hash = `#token=${TOKEN}`) {
  window.history.replaceState(null, "", `/accept-invite${hash}`);
  const store = configureStore({ reducer: { auth: authReducer } });
  render(
    <Provider store={store}>
      <AcceptInvite />
    </Provider>,
  );
  return store;
}

describe("AcceptInvite", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    installBrowserStubs();
  });

  it("shows who invited you, clears the token from the address bar and signs you in", async () => {
    // Arrange
    api.post.mockImplementation((url) => Promise.resolve(url === "/auth/invite/details"
      ? { data: { data: { invite: INVITE } } }
      : { data: { data: { user: USER } } }));
    const store = renderPage();
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Join Acme Pharma" });

    // Act
    await user.type(screen.getByLabelText("New password"), "my-own-pass");
    await user.type(screen.getByLabelText("Confirm new password"), "my-own-pass");
    await user.click(screen.getByRole("button", { name: /create my account/i }));

    // Assert
    expect(window.location.hash).toBe("");
    expect(screen.getByText("priya@acme.test")).toBeInTheDocument();
    expect(screen.getByText(/Role: Employee · Team: Ravi Sharma/)).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith("/auth/invite/details", { token: TOKEN });
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/auth/invite/accept", {
      token: TOKEN, newPassword: "my-own-pass",
    }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/dashboard"));
    expect(selectUser(store.getState())).toEqual(USER);
  });

  it("checks the passwords before calling the API", async () => {
    // Arrange
    api.post.mockResolvedValue({ data: { data: { invite: INVITE } } });
    renderPage();
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Join Acme Pharma" });

    // Act
    await user.type(screen.getByLabelText("New password"), "my-own-pass");
    await user.type(screen.getByLabelText("Confirm new password"), "different");
    await user.click(screen.getByRole("button", { name: /create my account/i }));

    // Assert
    expect(screen.getByRole("alert")).toHaveTextContent(MESSAGES.confirm);
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a link without a token", ""],
    ["a link the server rejects", `#token=${TOKEN}`],
  ])("explains %s and offers sign in", async (_label, hash) => {
    // Arrange
    api.post.mockRejectedValue(Object.assign(new Error("bad"), { response: { status: 400 } }));

    // Act
    renderPage(hash);

    // Assert
    expect(await screen.findByRole("heading", { name: "This invite link no longer works" }))
      .toBeInTheDocument();
    expect(screen.getByRole("link", { name: /go to sign in/i })).toHaveAttribute("href", "/login");
  });
});
