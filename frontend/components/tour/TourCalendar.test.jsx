import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TourCalendar from "@/components/tour/TourCalendar";
import { dayMode } from "@/components/tour/tourModel";
import {
  AREA_B, AREA_J, client, DAY_TYPES, fieldDay, program,
} from "@/test-utils/tourFixtures";

const AREA_C = { id: 13, name: "C" };

function renderCalendar(p, props = {}) {
  const onOpen = jest.fn();
  const utils = render(
    <TourCalendar
      program={p}
      sub="26 working days"
      legendNote="Click a day to plan it"
      dayTypes={DAY_TYPES}
      modeOf={(day) => dayMode(p, day)}
      onOpen={onOpen}
      {...props}
    />,
  );
  return { user: userEvent.setup(), onOpen, ...utils };
}

describe("TourCalendar", () => {
  afterEach(() => {
    delete window.matchMedia;
  });

  it("shows the month grid with day cells, week offs and the legend", () => {
    // Arrange
    const p = program({}, {
      "2027-01-20": fieldDay([client(1, "A"), client(2, "B")], [AREA_J, AREA_B, AREA_C], {
        joint: { id: 9, name: "Sanjay Patil" },
        changeRequest: { id: 4, status: "PENDING" },
      }),
      "2027-01-05": fieldDay([client(1, "A")], [AREA_J], { done: 1 }),
    });

    // Act
    renderCalendar(p);

    // Assert
    expect(screen.getByRole("heading", { name: "January 2027" })).toBeInTheDocument();
    expect(screen.getByText("26 working days")).toBeInTheDocument();
    const wide = screen.getByRole("button", { name: /^Wed 20 Jan, Field work/ });
    expect(within(wide).getByText("+1")).toBeInTheDocument();
    expect(within(wide).getByText("Waiting")).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: /^Tue 5 Jan/ })).getByText("1/1"))
      .toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sun 3 Jan, week off" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^Fri 15 Jan, Meeting/ }))
      .toHaveTextContent("Cycle meeting");
    expect(within(screen.getByRole("button", { name: /^Mon 18 Jan/ })).getByText("Plan"))
      .toBeInTheDocument();
    expect(screen.getAllByText("Dec")).toHaveLength(4);
    expect(screen.getByText("Holiday")).toBeInTheDocument();
    expect(screen.getByText("Click a day to plan it")).toBeInTheDocument();
  });

  it("opens a plannable day and steps months", async () => {
    // Arrange
    const onPrev = jest.fn();
    const { user, onOpen } = renderCalendar(program(), { onPrev, onNext: null });

    // Act
    await user.click(screen.getByRole("button", { name: /^Mon 18 Jan/ }));
    await user.click(screen.getByRole("button", { name: "Previous month" }));

    // Assert
    expect(onOpen).toHaveBeenCalledWith("2027-01-18", expect.any(HTMLElement));
    expect(onPrev).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Next month" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^Mon 4 Jan/ })).toBeDisabled();
  });

  it("lists the days by week with the List toggle", async () => {
    // Arrange
    const p = program({}, {
      "2027-01-14": fieldDay([client(1, "A")], [AREA_J, AREA_B], {
        comments: [{
          id: 1, body: "Add 2 visits", by: { name: "Sanjay Patil" }, at: "2026-12-17T04:00:00Z",
        }],
      }),
    });
    const { user, onOpen } = renderCalendar(p);

    // Act
    await user.click(screen.getByRole("button", { name: "List" }));
    const week = screen.getByRole("group", { name: "Week 3 · 11 to 17 Jan" });
    await user.click(within(week).getByRole("button", { name: /^Thu 14 Jan/ }));

    // Assert
    expect(screen.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("group", { name: "Week 1 · 1 to 3 Jan" })).toBeInTheDocument();
    expect(within(week).getByText("Jayanagar · Basavanagudi")).toBeInTheDocument();
    expect(within(week).getByText("Sanjay: Add 2 visits")).toBeInTheDocument();
    expect(onOpen).toHaveBeenCalledWith("2027-01-14", expect.any(HTMLElement));
  });

  it("forces the list on a phone and hides the toggle", () => {
    // Arrange
    window.matchMedia = jest.fn(() => ({
      matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn(),
    }));

    // Act
    renderCalendar(program());

    // Assert
    expect(screen.queryByRole("group", { name: "View" })).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Week 5 · 25 to 31 Jan" })).toBeInTheDocument();
  });
});
