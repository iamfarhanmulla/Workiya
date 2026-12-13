import { configureStore } from "@reduxjs/toolkit";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { api } from "@/lib/apiClient";
import { goTo } from "@/lib/navigate";
import authReducer, { setUser } from "@/store/authSlice";
import ViewAsBanner from "./ViewAsBanner";

jest.mock("@/lib/apiClient", () => ({ api: { post: jest.fn() } }));
jest.mock("@/lib/navigate", () => ({ goTo: jest.fn() }));

const VIEWING = {
  id: 10,
  companyId: 2,
  firstName: "Meera",
  lastName: "Rao",
  roleCode: "ADMIN",
  viewAs: {
    actorName: "Farhan M.", companyName: "Medilife", reason: "Import help",
  },
};

function renderBanner(user) {
  const store = configureStore({ reducer: { auth: authReducer } });
  store.dispatch(setUser(user));
  render(<Provider store={store}><ViewAsBanner /></Provider>);
}

const inMinutes = (n) => new Date(Date.now() + n * 60 * 1000).toISOString();

describe("ViewAsBanner", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.post.mockResolvedValue({ data: { success: true } });
  });

  it("says who is being viewed, read-only, and the minutes left", () => {
    // Act
    renderBanner({ ...VIEWING, viewAs: { ...VIEWING.viewAs, expiresAt: inMinutes(28) } });

    // Assert
    expect(screen.getByRole("status")).toHaveTextContent(
      "Viewing Medilife as Meera Rao (Company Admin) · read-only · ends in 28 min",
    );
  });

  it("goes back to the company in the Super Admin's own account on Exit", async () => {
    // Arrange
    renderBanner({ ...VIEWING, viewAs: { ...VIEWING.viewAs, expiresAt: inMinutes(20) } });

    // Act
    await userEvent.setup().click(screen.getByRole("button", { name: "Exit" }));

    // Assert
    expect(api.post).toHaveBeenCalledWith("/auth/view-as/exit");
    expect(goTo).toHaveBeenCalledWith("/dashboard/companies/2");
  });

  it("ends the view by itself when the time is up", async () => {
    // Act
    await act(async () => {
      renderBanner({ ...VIEWING, viewAs: { ...VIEWING.viewAs, expiresAt: inMinutes(-1) } });
    });

    // Assert
    expect(api.post).toHaveBeenCalledWith("/auth/view-as/exit");
    expect(goTo).toHaveBeenCalled();
  });

  it("shows nothing outside a view", () => {
    // Act
    renderBanner({ id: 1, roleCode: "SUPER_ADMIN" });

    // Assert
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
