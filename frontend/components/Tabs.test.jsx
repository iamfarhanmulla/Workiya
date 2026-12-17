import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Tabs, { tabPanelProps } from "./Tabs";

const ITEMS = [
  { key: "health", label: "Health" },
  { key: "emails", label: "Failed emails", count: 3 },
  { key: "security", label: "Security", count: 0 },
];

function Harness() {
  const [active, setActive] = useState("health");
  return (
    <>
      <Tabs items={ITEMS} active={active} onChange={setActive} label="System" idPrefix="sys" />
      <div {...tabPanelProps("sys", active)}>{`Panel ${active}`}</div>
    </>
  );
}

describe("Tabs", () => {
  it("names tabs by label only and shows counts in a badge", () => {
    // Arrange / Act
    render(<Harness />);

    // Assert
    expect(screen.getByRole("tablist", { name: "System" })).toBeInTheDocument();
    const emails = screen.getByRole("tab", { name: "Failed emails" });
    expect(emails).toHaveTextContent("3");
    expect(screen.getByRole("tab", { name: "Security" })).toHaveTextContent("0");
    expect(screen.getByRole("tab", { name: "Health" })).toHaveAttribute("aria-selected", "true");
  });

  it("selects a tab on click and moves with the arrow keys", async () => {
    // Arrange
    render(<Harness />);
    const user = userEvent.setup();

    // Act
    await user.click(screen.getByRole("tab", { name: "Failed emails" }));
    await user.keyboard("{ArrowRight}");

    // Assert
    const security = screen.getByRole("tab", { name: "Security" });
    expect(security).toHaveAttribute("aria-selected", "true");
    expect(security).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Health" })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowLeft}{Enter}");
    expect(security).toHaveAttribute("aria-selected", "true");
  });

  it("jumps to the first and last tab with Home and End", async () => {
    // Arrange
    render(<Harness />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: "Failed emails" }));

    // Act
    await user.keyboard("{End}");
    const atEnd = screen.getByRole("tab", { name: "Security" }).getAttribute("aria-selected");
    await user.keyboard("{Home}");

    // Assert
    expect(atEnd).toBe("true");
    expect(screen.getByRole("tab", { name: "Health" })).toHaveFocus();
  });

  it("links each tab to its panel", () => {
    // Arrange / Act
    render(<Harness />);

    // Assert
    const tab = screen.getByRole("tab", { name: "Health" });
    const panel = screen.getByRole("tabpanel", { name: "Health" });
    expect(tab).toHaveAttribute("aria-controls", panel.id);
    expect(panel).toHaveTextContent("Panel health");
  });
});
