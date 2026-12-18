import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CoveragePanel from "@/components/tour/CoveragePanel";
import ShortList from "@/components/tour/ShortList";
import DayChecks from "@/components/tour/DayChecks";
import HistoryList, { historyText } from "@/components/tour/HistoryList";
import ChangeRequestsCard, { changeSummary } from "@/components/tour/ChangeRequestsCard";
import MonthSoFar from "@/components/tour/MonthSoFar";
import TourKpis from "@/components/tour/TourKpis";
import {
  AREA_J, client, COVERAGE, fieldDay, NANDINI, program, SANJAY,
} from "@/test-utils/tourFixtures";

describe("CoveragePanel", () => {
  it("shows the total and each category with its target", () => {
    // Act
    render(<CoveragePanel coverage={COVERAGE} />);

    // Assert
    expect(screen.getByRole("heading", { name: "Coverage check" })).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText("2 of 4 needed visits planned")).toBeInTheDocument();
    expect(screen.getByText("Clients")).toBeInTheDocument();
    expect(screen.getByText("2 · 2 each")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Short" })).toBeInTheDocument();
  });

  it("says so when no client has a visit target", () => {
    // Act
    render(<CoveragePanel coverage={{ ...COVERAGE, pct: null }} title="Coverage" compact />);

    // Assert
    expect(screen.getByText(/No visit targets/)).toBeInTheDocument();
  });
});

describe("ShortList", () => {
  it("plans a short client and opens a group of unplanned ones", async () => {
    // Arrange
    const onPlan = jest.fn();
    const short = [
      ...COVERAGE.short,
      { account: client(2, "Kavya Rao"), planned: 0, needed: 1 },
      { account: client(3, "Girish Gowda"), planned: 0, needed: 1 },
    ];
    const user = userEvent.setup();
    render(<ShortList short={short} onPlan={onPlan} />);

    // Act
    await user.click(screen.getByRole("button", { name: "Plan Ramesh Iyer" }));
    await user.click(screen.getByRole("button", { name: /^Show A · Client/ }));
    await user.click(screen.getByRole("button", { name: "Plan Kavya Rao" }));

    // Assert
    expect(screen.getByText("1 of 2 planned (14 Jan)")).toBeInTheDocument();
    expect(screen.getByText("2 not planned")).toBeInTheDocument();
    expect(onPlan.mock.calls.map(([s]) => s.account.name)).toEqual(["Ramesh Iyer", "Kavya Rao"]);
  });

  it("is read only without onPlan and empty without short clients", () => {
    // Act
    const { container } = render(<ShortList short={[]} />);
    render(<ShortList short={COVERAGE.short} />);

    // Assert
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("DayChecks", () => {
  it("opens a dated check and names the reviewer", async () => {
    // Arrange
    const onOpen = jest.fn();
    const checks = [
      {
        key: "a",
        icon: "warning",
        title: "Thu 14 Jan · 2 visits",
        sub: "Too few",
        date: "2027-01-14",
      },
      {
        key: "b", icon: "donut_large", title: "Coverage 50%", sub: null, date: null,
      },
    ];
    const user = userEvent.setup();
    render(<DayChecks checks={checks} onOpen={onOpen} reviewer="Sanjay" />);

    // Act
    await user.click(screen.getByRole("button", { name: "Open Thu 14 Jan · 2 visits" }));

    // Assert
    expect(onOpen).toHaveBeenCalledWith("2027-01-14");
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByText(/Sanjay sees the same list/)).toBeInTheDocument();
  });

  it("says when there is nothing to check", () => {
    // Act
    render(<DayChecks checks={[]} />);

    // Assert
    expect(screen.getByText("Nothing to check.")).toBeInTheDocument();
    expect(screen.getByText(/Your reviewer sees/)).toBeInTheDocument();
  });
});

describe("HistoryList", () => {
  it("lists events newest first with who and notes", () => {
    // Arrange
    const history = [
      {
        event: "SENT_BACK", at: "2026-12-17T04:42:00Z", by: SANJAY, note: "Too heavy", date: null,
      },
      {
        event: "DAY_SAVED",
        at: "2026-12-15T14:35:00Z",
        by: NANDINI,
        note: "9 days edited",
        date: null,
      },
    ];

    // Act
    render(<HistoryList history={history} />);

    // Assert
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Sent back by Sanjay Patil");
    expect(items[0]).toHaveTextContent("Too heavy");
    expect(items[1]).toHaveTextContent("9 days edited by Nandini Desai");
    expect(historyText({ event: "NEW", date: "2027-01-12" }).title).toBe("NEW · Tue 12 Jan");
  });
});

describe("ChangeRequestsCard", () => {
  const CR = {
    id: 5,
    date: "2027-01-15",
    status: "PENDING",
    reasonText: "Leave",
    before: { dayType: "Field work", areas: ["Marathahalli", "Whitefield"], clients: 9 },
    after: { dayType: "Field work", areas: ["Whitefield"], clients: 6 },
    added: [],
    removed: [client(1, "A")],
    createdAt: "2027-01-07T05:00:00Z",
    canCancel: true,
  };

  it("summarises requests and cancels my waiting one", async () => {
    // Arrange
    const onCancel = jest.fn();
    const declined = {
      ...CR, id: 6, status: "DECLINED", canCancel: false, decisionNote: "Keep it",
    };
    const user = userEvent.setup();
    render(<ChangeRequestsCard items={[CR, declined]} onCancel={onCancel} />);

    // Act
    await user.click(screen.getByRole("button", { name: "Cancel request" }));

    // Assert
    expect(onCancel).toHaveBeenCalledWith(5);
    expect(screen.getAllByText("Marathahalli, Whitefield → Whitefield")).toHaveLength(2);
    expect(screen.getByText("Declined")).toBeInTheDocument();
    expect(screen.getByText("\"Keep it\"")).toBeInTheDocument();
  });

  it("describes a change of clients only", () => {
    // Act
    const text = changeSummary({
      ...CR, before: CR.after, added: [client(2, "B")], removed: [],
    });

    // Assert
    expect(text).toBe("Whitefield: 1 added");
  });
});

describe("MonthSoFar and TourKpis", () => {
  it("shows visits done on past approved days", () => {
    // Arrange
    const p = program({ status: "APPROVED" }, {
      "2027-01-04": fieldDay([client(1, "A"), client(2, "B")], [AREA_J], { done: 1 }),
    });

    // Act
    render(<MonthSoFar program={p} />);

    // Assert
    expect(screen.getByRole("heading", { name: "January so far" })).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText("1 visits done · 2 planned")).toBeInTheDocument();
  });

  it("shows the four KPI tiles, and hides coverage without targets", () => {
    // Act
    const { rerender } = render(<TourKpis program={program()} />);
    const tiles = screen.getAllByText(/Days planned|Field days|Planned visits|Coverage/);
    rerender(<TourKpis program={program({ coverage: { ...COVERAGE, pct: null } })} reviewer />);

    // Assert
    expect(tiles).toHaveLength(4);
    expect(screen.queryByText("Coverage")).not.toBeInTheDocument();
    expect(within(screen.getByText("Planned visits").closest(".wk-stat"))
      .getByText("about 2 per field day · Dec: 198")).toBeInTheDocument();
  });
});
