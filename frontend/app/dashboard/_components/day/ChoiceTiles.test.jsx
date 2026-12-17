import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ChoiceTiles from "./ChoiceTiles";

const OPTIONS = [
  { value: 1, label: "Field work", icon: "route" },
  { value: 2, label: "Meeting", icon: "groups" },
];

describe("ChoiceTiles", () => {
  it("is a labelled radio group that reports the picked value", async () => {
    // Arrange
    const onChange = jest.fn();
    const user = userEvent.setup();
    render(
      <ChoiceTiles
        name="t"
        legend="What kind of day is it?"
        options={OPTIONS}
        value={2}
        onChange={onChange}
      />,
    );

    // Act
    await user.click(screen.getByRole("radio", { name: "Field work" }));

    // Assert
    expect(screen.getByRole("group", { name: "What kind of day is it?" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Meeting" })).toBeChecked();
    expect(onChange).toHaveBeenCalledWith(1);
  });
});
