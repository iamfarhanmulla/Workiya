import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CommentPopover, { popoverPlace } from "@/components/tour/CommentPopover";
import { client, fieldDay, SANJAY } from "@/test-utils/tourFixtures";

const DAY = {
  date: "2027-01-12",
  ...fieldDay([client(1, "A"), client(2, "B")]),
  comments: [{
    id: 4,
    date: "2027-01-12",
    body: "Too heavy",
    by: SANJAY,
    at: "2027-01-01T05:00:00Z",
    canDelete: true,
  }],
};

function renderPop(props = {}) {
  const anchor = document.createElement("button");
  document.body.appendChild(anchor);
  const handlers = {
    onAdd: jest.fn().mockResolvedValue(true), onDelete: jest.fn(), onClose: jest.fn(),
  };
  const utils = render(
    <CommentPopover
      day={DAY}
      who="Kiran"
      place={{ left: 10, top: 20 }}
      anchor={anchor}
      busy={false}
      {...handlers}
      {...props}
    />,
  );
  return {
    user: userEvent.setup(), anchor, ...handlers, ...utils,
  };
}

describe("CommentPopover", () => {
  it("adds a comment on the day and clears the box", async () => {
    // Arrange
    const { user, onAdd } = renderPop();
    const box = screen.getByRole("textbox", { name: "Comment on Tue 12 Jan" });
    const focusedFirst = document.activeElement === box;

    // Act
    await user.type(box, " Move 4 to Sat ");
    await user.click(screen.getByRole("button", { name: "Add comment" }));

    // Assert
    expect(focusedFirst).toBe(true);
    expect(screen.getByRole("dialog", { name: "Comment on Tue 12 Jan" }))
      .toHaveStyle({ left: "10px" });
    expect(screen.getByText("Jayanagar · 2 clients · Kiran sees this on the day"))
      .toBeInTheDocument();
    expect(onAdd).toHaveBeenCalledWith("Move 4 to Sat");
    expect(box).toHaveValue("");
  });

  it("deletes my comment, closes on Escape and gives focus back", async () => {
    // Arrange
    const {
      user, anchor, onDelete, onClose, unmount,
    } = renderPop();

    // Act
    await user.click(screen.getByRole("button", { name: "Delete comment" }));
    await user.keyboard("{Escape}");
    unmount();

    // Assert
    expect(onDelete).toHaveBeenCalledWith(DAY.comments[0]);
    expect(onClose).toHaveBeenCalled();
    expect(anchor).toHaveFocus();
  });

  it("places itself under the day inside the calendar box", () => {
    // Arrange
    const anchor = { getBoundingClientRect: () => ({ left: 700, bottom: 300 }) };
    const box = { getBoundingClientRect: () => ({ left: 100, top: 100, width: 800 }) };

    // Act
    const place = popoverPlace(anchor, box);

    // Assert
    expect(place).toEqual({ left: 492, top: 208 });
    expect(popoverPlace(null, box)).toEqual({ left: 8, top: 8 });
  });
});
