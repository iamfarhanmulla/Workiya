import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LocationLine from "./LocationLine";

const geo = (extra) => ({
  checkIn: null, error: "", locating: false, locate: jest.fn(), ...extra,
});

describe("LocationLine", () => {
  it("shows the found location with its accuracy", () => {
    // Arrange
    const found = geo({ checkIn: { latitude: 1, longitude: 2, accuracyM: 9 } });

    // Act
    render(<LocationLine geo={found} what="Ending" />);

    // Assert
    expect(screen.getByRole("status")).toHaveTextContent("Ending location found · accurate to 9 m");
  });

  it("offers to try again after an error", async () => {
    // Arrange
    const state = geo({ error: "Location permission was denied." });
    const user = userEvent.setup();
    render(<LocationLine geo={state} />);

    // Act
    await user.click(screen.getByRole("button", { name: "Try again" }));

    // Assert
    expect(screen.getByRole("alert")).toHaveTextContent("Location permission was denied.");
    expect(state.locate).toHaveBeenCalled();
  });

  it("says while it is still looking", () => {
    // Arrange / Act
    render(<LocationLine geo={geo({ locating: true })} />);

    // Assert
    expect(screen.getByRole("status")).toHaveTextContent("Finding your location…");
  });
});
