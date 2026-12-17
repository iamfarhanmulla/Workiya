import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MEETING, workDay } from "@/test-utils/workDayFixtures";
import MissedVisits from "./MissedVisits";

const LABELS = { activity: "Call", activities: "Calls" };
const visit = (activityId, name) => ({
  activityId, client: { name, typeName: "Shop" }, area: null, planned: true, done: false,
});

function Harness({ day, onChange }) {
  const [reasons, setReasons] = useState({});
  const change = (next) => {
    setReasons(next);
    onChange(next);
  };
  return <MissedVisits day={day} reasons={reasons} onChange={change} labels={LABELS} />;
}

describe("MissedVisits", () => {
  it("asks one reason per missed call and free text for Other", async () => {
    // Arrange
    const onChange = jest.fn();
    const user = userEvent.setup();
    const day = workDay({ visitList: [visit(70, "Om Stores"), visit(71, "Sai Mart")] });
    render(<Harness day={day} onChange={onChange} />);

    // Act
    await user.selectOptions(screen.getByLabelText(/Om Stores/), "Other");
    await user.type(screen.getByLabelText("Other reason for Om Stores"), "Moved");

    // Assert
    expect(screen.getByText("2 planned calls not done")).toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith({ 70: { choice: "Other", other: "Moved" } });
  });

  it("asks nothing on a day type without visits expected (a meeting)", () => {
    // Arrange
    const day = workDay({
      dayType: { ...MEETING, visitsExpected: false }, visitList: [visit(70, "Om Stores")],
    });

    // Act
    const { container } = render(
      <MissedVisits day={day} reasons={{}} onChange={jest.fn()} labels={LABELS} />,
    );

    // Assert
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing when every planned call was done", () => {
    // Arrange
    const day = workDay({ visitList: [] });

    // Act
    const { container } = render(
      <MissedVisits day={day} reasons={{}} onChange={jest.fn()} labels={LABELS} />,
    );

    // Assert
    expect(container).toBeEmptyDOMElement();
  });
});
