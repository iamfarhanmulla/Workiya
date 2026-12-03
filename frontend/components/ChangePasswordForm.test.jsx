import { configureStore } from "@reduxjs/toolkit";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { api } from "@/lib/apiClient";
import authReducer, { selectUser } from "@/store/authSlice";
import ChangePasswordForm, { changeProblem } from "./ChangePasswordForm";

const mockPush = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { post: jest.fn() },
}));

const USER = { id: 30, email: "eve@globex.test", mustChangePassword: false };

function renderForm() {
  const store = configureStore({ reducer: { auth: authReducer } });
  render(
    <Provider store={store}>
      <ChangePasswordForm />
    </Provider>,
  );
  return store;
}

describe("ChangePasswordForm", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("replaces the temporary password and opens the dashboard", async () => {
    // Arrange
    api.post.mockResolvedValue({ data: { data: { user: USER } } });
    const store = renderForm();
    const user = userEvent.setup();

    // Act
    await user.type(screen.getByLabelText("Temporary password"), "Tide-Mango-4821");
    await user.type(screen.getByLabelText("New password"), "eve-own-pass");
    await user.type(screen.getByLabelText("Confirm new password"), "eve-own-pass");
    await user.click(screen.getByRole("button", { name: /save and continue/i }));

    // Assert
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/auth/change-password", {
      currentPassword: "Tide-Mango-4821", newPassword: "eve-own-pass",
    }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/dashboard"));
    expect(selectUser(store.getState())).toEqual(USER);
  });

  it("shows the server's answer for a wrong temporary password", async () => {
    // Arrange
    api.post.mockRejectedValue(Object.assign(new Error("bad"), {
      response: { status: 400, data: { message: "Your current password is not correct." } },
    }));
    renderForm();
    const user = userEvent.setup();

    // Act
    await user.type(screen.getByLabelText("Temporary password"), "wrong-one");
    await user.type(screen.getByLabelText("New password"), "eve-own-pass");
    await user.type(screen.getByLabelText("Confirm new password"), "eve-own-pass");
    await user.click(screen.getByRole("button", { name: /save and continue/i }));

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent("not correct");
    expect(mockPush).not.toHaveBeenCalled();
  });

  it.each([
    [{ current: "", password: "abcdefgh", confirm: "abcdefgh" }, /temporary password/],
    [{ current: "x", password: "short", confirm: "short" }, /at least 8/],
    [{ current: "x", password: "abcdefgh", confirm: "abcdefgX" }, /do not match/],
    [{ current: "abcdefgh", password: "abcdefgh", confirm: "abcdefgh" }, /not the temporary/],
  ])("explains what to fix before calling the API (%o)", (fields, message) => {
    // Act
    const problem = changeProblem(fields);

    // Assert
    expect(problem).toMatch(message);
  });
});
