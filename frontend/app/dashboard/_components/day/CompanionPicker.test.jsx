import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getCompanions } from "@/lib/workDays";
import CompanionPicker from "./CompanionPicker";

jest.mock("@/lib/workDays", () => ({ getCompanions: jest.fn() }));

const PEOPLE = [
  {
    id: 9, name: "Sanjay Patil", designation: "ASM", branch: null, phone: null,
  },
  {
    id: 10, name: "Mona Rao", designation: null, branch: null, phone: null,
  },
];

function Harness({ max }) {
  const [value, setValue] = useState([]);
  return (
    <CompanionPicker id="c" label="Working with" value={value} onChange={setValue} max={max} />
  );
}

describe("CompanionPicker", () => {
  beforeEach(() => getCompanions.mockResolvedValue(PEOPLE));

  it("adds and removes colleagues, starting from Alone", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<Harness />);
    const select = await screen.findByLabelText("Working with");
    await screen.findByRole("option", { name: "Sanjay Patil · ASM" });

    // Act
    await user.selectOptions(select, "9");
    const chip = screen.getByRole("list", { name: "Chosen people" });
    await user.click(screen.getByRole("button", { name: "Remove Sanjay Patil" }));

    // Assert
    expect(chip).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Alone" })).toBeInTheDocument();
  });

  it("stops at the most people allowed", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<Harness max={1} />);
    await screen.findByRole("option", { name: "Mona Rao" });

    // Act
    await user.selectOptions(screen.getByLabelText("Working with"), "10");

    // Assert
    expect(screen.getByLabelText("Working with")).toBeDisabled();
    expect(screen.getByRole("option", { name: "Up to 1 people" })).toBeInTheDocument();
  });

  it("says when colleagues cannot be loaded", async () => {
    // Arrange
    getCompanions.mockRejectedValue({ response: { status: 500, data: {} } });

    // Act
    render(<Harness />);

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load your colleagues.");
  });
});
