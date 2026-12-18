import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PlanDayDrawer from "@/components/tour/PlanDayDrawer";
import {
  CLIENTS, client, DAY_TYPES, fieldDay, program, RULES, SANJAY,
} from "@/test-utils/tourFixtures";

function renderDrawer(props = {}) {
  const handlers = {
    onClose: jest.fn(),
    onGo: jest.fn(),
    onSave: jest.fn(),
    onClear: jest.fn(),
    onRequestChange: jest.fn(),
  };
  const utils = render(
    <PlanDayDrawer
      program={program()}
      date="2027-01-18"
      mode="edit"
      singular="Monthly plan"
      dayTypes={DAY_TYPES}
      clientsData={CLIENTS}
      jointOptions={[SANJAY]}
      rules={RULES}
      reviewer="Sanjay"
      busy={false}
      {...handlers}
      {...props}
    />,
  );
  return { user: userEvent.setup(), ...handlers, ...utils };
}

describe("PlanDayDrawer in edit mode", () => {
  it("plans an empty day: areas, clients, joint working and a note", async () => {
    // Arrange
    const { user, onSave } = renderDrawer();
    const dialog = screen.getByRole("dialog", { name: "Plan a day · Mon 18 Jan 2027" });
    const focusedFirst = document.activeElement === dialog;

    // Act
    await user.click(within(dialog).getByRole("button", { name: /^Jayanagar/ }));
    await user.click(screen.getByRole("checkbox", { name: /Girish Gowda/ }));
    await user.click(screen.getByRole("checkbox", { name: "Joint working" }));
    await user.type(screen.getByLabelText(/Notes for this day/), "Morning round");
    await user.click(screen.getByRole("button", { name: "Save" }));

    // Assert
    expect(focusedFirst).toBe(true);
    expect(screen.getByText("Monthly plan · Draft · this day: Not planned yet", { exact: false }))
      .toBeInTheDocument();
    expect(screen.getByText("Clients in Jayanagar")).toBeInTheDocument();
    expect(screen.getByText(/Also shows on Sanjay's own plan/)).toBeInTheDocument();
    expect(screen.getByText("1 client")).toBeInTheDocument();
    expect(onSave).toHaveBeenCalledWith({
      dayTypeId: 1, areaIds: [11], accountIds: [3], jointUserId: 9, note: "Morning round",
    }, false);
  });

  it("suggests areas, filters clients and saves and moves on", async () => {
    // Arrange
    const { user, onSave } = renderDrawer();
    const suggestion = screen.getByText(/Jayanagar and Basavanagudi are close/).textContent;

    // Act
    await user.click(screen.getByRole("button", { name: "Use" }));
    await user.click(screen.getByRole("button", { name: /^All/ }));
    await user.type(screen.getByRole("searchbox", { name: "Search clients" }), "vasavi");
    await user.click(screen.getByRole("checkbox", { name: /Vasavi Stores/ }));
    await user.click(screen.getByRole("button", { name: /Save & next day/ }));

    // Assert
    expect(suggestion).toMatch(/^Suggested: /);
    expect(screen.queryByRole("button", { name: "Use" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Basavanagudi/ }))
      .toHaveAttribute("aria-pressed", "true");
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ areaIds: [11, 12], accountIds: [4] }),
      true,
    );
  });

  it("sends no places for a day without visits", async () => {
    // Arrange
    const { user, onSave } = renderDrawer();

    // Act
    await user.click(screen.getByRole("radio", { name: "Meeting" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    // Assert
    expect(screen.queryByText("Areas")).not.toBeInTheDocument();
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      dayTypeId: 2, areaIds: [], accountIds: [],
    }), false);
  });

  it("clears a planned day, steps days and closes on Escape", async () => {
    // Arrange
    const {
      user, onClear, onGo, onClose,
    } = renderDrawer({ date: "2027-01-14" });

    // Act
    await user.click(screen.getByRole("button", { name: "Clear day" }));
    await user.click(screen.getByRole("button", { name: "Next day, Fri 15 Jan" }));
    await user.click(screen.getByRole("button", { name: "Previous day, Wed 13 Jan" }));
    await user.keyboard("{Escape}");

    // Assert
    expect(screen.getByRole("checkbox", { name: /Ramesh Iyer/ })).toBeChecked();
    expect(onClear).toHaveBeenCalled();
    expect(onGo.mock.calls).toEqual([["2027-01-15"], ["2027-01-13"]]);
    expect(onClose).toHaveBeenCalled();
  });

  it("shows a skeleton while the clients load", () => {
    // Act
    renderDrawer({ clientsData: null });

    // Assert
    expect(screen.getByLabelText("Loading")).toBeInTheDocument();
  });
});

describe("PlanDayDrawer in change and view modes", () => {
  const approved = () => program({
    status: "APPROVED", canEdit: false, canRequestChange: true,
  }, {
    "2027-01-20": fieldDay([client(4, "Vasavi Stores")], [{ id: 12, name: "Basavanagudi" }]),
  });

  it("asks for a change with a reason and where removed clients go", async () => {
    // Arrange
    const { user, onRequestChange } = renderDrawer({
      program: approved(), date: "2027-01-14", mode: "change",
    });
    const send = screen.getByRole("button", { name: "Send change request" });
    const disabledFirst = send.disabled;

    // Act
    await user.click(screen.getByRole("checkbox", { name: /Kavya Rao/ }));
    await user.selectOptions(screen.getByLabelText(/Reason/), "MEETING");
    await user.selectOptions(screen.getByLabelText("Move removed clients to"), "2027-01-20");
    await user.click(send);

    // Assert
    expect(disabledFirst).toBe(true);
    expect(screen.getByText("1 removed:")).toBeInTheDocument();
    expect(screen.getByText("Field work · 1 clients")).toBeInTheDocument();
    expect(onRequestChange).toHaveBeenCalledWith(expect.objectContaining({
      month: "2027-01",
      date: "2027-01-14",
      accountIds: [1],
      reasonCode: "MEETING",
      moveRemovedTo: "2027-01-20",
    }));
  });

  it("needs a note for Other and blocks a second request for the day", async () => {
    // Arrange
    const p = approved();
    p.days.find((d) => d.date === "2027-01-14").changeRequest = { id: 3, status: "PENDING" };
    const { user } = renderDrawer({ program: p, date: "2027-01-14", mode: "change" });

    // Act
    await user.click(screen.getByRole("checkbox", { name: /Kavya Rao/ }));
    await user.selectOptions(screen.getByLabelText(/Reason/), "OTHER");

    // Assert
    expect(screen.getByText(/already waiting/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send change request" })).toBeDisabled();
  });

  it("reads a past day with its comments", () => {
    // Arrange
    const p = program({}, {
      "2027-01-05": fieldDay([client(1, "Ramesh Iyer")], undefined, {
        done: 1,
        note: "OPD after 4",
        comments: [{
          id: 1, date: "2027-01-05", body: "Good day", by: SANJAY, at: "2027-01-05T10:00:00Z",
        }],
      }),
    });

    // Act
    renderDrawer({ program: p, date: "2027-01-05", mode: "view" });

    // Assert
    expect(screen.getByRole("dialog", { name: "Day · Tue 5 Jan 2027" })).toBeInTheDocument();
    expect(screen.getByText("1 · 1 of 1 done · Ramesh Iyer")).toBeInTheDocument();
    expect(screen.getByText("Good day")).toBeInTheDocument();
    expect(screen.getByText("OPD after 4")).toBeInTheDocument();
  });
});
