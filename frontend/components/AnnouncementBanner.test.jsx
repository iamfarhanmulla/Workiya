import { configureStore } from "@reduxjs/toolkit";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { api } from "@/lib/apiClient";
import authReducer, { setUser } from "@/store/authSlice";
import AnnouncementBanner from "./AnnouncementBanner";

jest.mock("@/lib/apiClient", () => ({ api: { get: jest.fn(), post: jest.fn() } }));

function renderFor(user) {
  const store = configureStore({ reducer: { auth: authReducer } });
  store.dispatch(setUser(user));
  render(<Provider store={store}><AnnouncementBanner /></Provider>);
}

describe("AnnouncementBanner", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.get.mockResolvedValue({
      data: {
        success: true,
        data: [{
          id: 5, title: "Maintenance", body: "Sunday 2-3 am", level: "WARNING",
        }],
      },
    });
  });

  it("shows the person's announcements and closes one for good", async () => {
    // Arrange
    api.post.mockResolvedValue({ data: { success: true } });
    renderFor({ id: 20, roleCode: "MANAGER" });

    // Act
    expect(await screen.findByText("Maintenance")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Close: Maintenance" }));

    // Assert
    expect(api.post).toHaveBeenCalledWith("/announcements/5/dismiss");
    expect(screen.queryByText("Maintenance")).not.toBeInTheDocument();
  });

  it("closes it on screen even when the server refuses", async () => {
    // Arrange
    api.post.mockRejectedValue(new Error("read-only"));
    renderFor({ id: 20, roleCode: "MANAGER" });

    // Act
    const close = await screen.findByRole("button", { name: "Close: Maintenance" });
    await userEvent.setup().click(close);

    // Assert
    expect(screen.queryByText("Maintenance")).not.toBeInTheDocument();
  });

  it("asks nothing for the Super Admin", () => {
    // Act
    renderFor({ id: 1, roleCode: "SUPER_ADMIN" });

    // Assert
    expect(api.get).not.toHaveBeenCalled();
  });
});
