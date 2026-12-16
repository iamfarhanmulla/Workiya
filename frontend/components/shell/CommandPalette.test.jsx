import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CommandPalette, { filterLinks } from "./CommandPalette";

const mockPush = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush }) }));

const LINKS = [
  {
    label: "Dashboard", href: "/dashboard", icon: "dashboard", hint: "Dashboards",
  },
  {
    label: "Users", href: "/dashboard/users", icon: "group", hint: "People",
  },
  {
    label: "Employees", href: "/dashboard/employees", icon: "group", hint: "People",
  },
];

function renderPalette() {
  const onClose = jest.fn();
  render(<CommandPalette links={LINKS} onClose={onClose} />);
  return { onClose, user: userEvent.setup() };
}

describe("filterLinks", () => {
  it("matches the label or the group, ignoring case and spaces", () => {
    // Arrange / Act
    const byLabel = filterLinks(LINKS, " EMP ");
    const byHint = filterLinks(LINKS, "people");

    // Assert
    expect(byLabel.map((l) => l.label)).toEqual(["Employees"]);
    expect(byHint.map((l) => l.label)).toEqual(["Users", "Employees"]);
    expect(filterLinks(LINKS, "")).toBe(LINKS);
  });
});

describe("CommandPalette", () => {
  beforeEach(() => jest.clearAllMocks());

  it("lists every page and focuses the search box", () => {
    // Arrange / Act
    renderPalette();

    // Assert
    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(screen.getByRole("combobox", { name: "Search pages" })).toHaveFocus();
    expect(screen.getByRole("option", { name: /Dashboard/ }))
      .toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("combobox")).toHaveAttribute("aria-expanded", "true");
  });

  it("moves with the arrow keys and goes to the highlighted page on Enter", async () => {
    // Arrange
    const { onClose, user } = renderPalette();

    // Act
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowUp}{Enter}");

    // Assert
    expect(mockPush).toHaveBeenCalledWith("/dashboard/employees");
    expect(onClose).toHaveBeenCalled();
  });

  it("says when nothing matches and goes nowhere on Enter", async () => {
    // Arrange
    const { user } = renderPalette();

    // Act
    await user.type(screen.getByRole("combobox"), "zzz{Enter}");

    // Assert
    expect(screen.getByText("No page matches that.")).toBeInTheDocument();
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByRole("combobox")).toHaveAttribute("aria-expanded", "false");
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("goes to a page that is clicked", async () => {
    // Arrange
    const { user } = renderPalette();

    // Act
    await user.click(screen.getByRole("option", { name: /Users/ }));

    // Assert
    expect(mockPush).toHaveBeenCalledWith("/dashboard/users");
  });
});
