import { render, screen } from "@testing-library/react";
import { MEETING, workDay } from "@/test-utils/workDayFixtures";
import StartedDay from "./StartedDay";

const LABELS = { activity: "Visit", activities: "Visits" };
const REAL_TIMERS = ["setTimeout", "clearTimeout", "setImmediate", "clearImmediate",
  "queueMicrotask", "nextTick"];

describe("StartedDay", () => {
  afterEach(() => jest.useRealTimers());

  it("ticks the time at work and shows the note of a meeting day", () => {
    // Arrange
    jest.useFakeTimers({ now: new Date("2026-12-17T07:00:00Z"), doNotFake: REAL_TIMERS });
    const day = workDay({
      dayType: MEETING,
      meetingNote: "Monthly review",
      companions: [{ id: 9, name: "Sanjay Patil" }],
    });

    // Act
    render(<StartedDay day={day} labels={LABELS} />);
    const before = screen.getByText(/at work/).textContent;
    jest.advanceTimersByTime(60000);

    // Assert
    expect(before).toBe("3h 18m at work");
    expect(screen.getByText("Monthly review")).toBeInTheDocument();
    expect(screen.getByText("Working with Sanjay Patil")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});
