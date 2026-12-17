import path from "node:path";
import { render, screen } from "@testing-library/react";
import Icon from "./Icon";
import { FALLBACK_ICON, ICONS } from "./iconMap";
import collectIconNames, { namesIn } from "../test-utils/iconNames";

const root = () => path.join(__dirname, "..");

describe("Icon", () => {
  it("renders a decorative SVG by default", () => {
    // Arrange / Act
    const { container } = render(<Icon name="task_alt" className="extra" />);

    // Assert
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveClass("wk-icon", "extra");
    expect(svg).toHaveAttribute("width", "18");
  });

  it("becomes a named image when given a label", () => {
    // Arrange / Act
    render(<Icon name="warning" label="Needs attention" size={24} />);

    // Assert
    expect(screen.getByRole("img", { name: "Needs attention" })).toHaveAttribute("width", "24");
  });

  it("falls back to a dot for a name it does not know", () => {
    // Arrange
    const { container: unknown } = render(<Icon name="no_such_icon" />);
    const { container: fallback } = render(<FALLBACK_ICON />);

    // Act
    const drawn = unknown.querySelector("svg").innerHTML;

    // Assert
    expect(drawn).toBe(fallback.querySelector("svg").innerHTML);
  });

  it("maps the Material Symbols names the pages use, and the shell names", () => {
    // Arrange
    const names = ["expand_more", "tune", "credit_card", "light_mode", "dark_mode", "add",
      "search", "close", "menu", "logout", "stethoscope", "cancel", "dashboard", "palette"];

    // Act
    const missing = names.filter((n) => !ICONS[n]);

    // Assert
    expect(missing).toEqual([]);
  });

  it("maps every icon name written in the app's source", () => {
    // Arrange
    const dir = root();

    // Act
    const names = collectIconNames(dir);
    const missing = [...names].filter((n) => !ICONS[n]);

    // Assert
    expect(names.size).toBeGreaterThan(100);
    expect(missing).toEqual([]);
  });

  it("finds icon names in ternaries, fallbacks, icon maps and tuples", () => {
    // Arrange
    const names = collectIconNames(root());

    // Act
    const expected = ["toggle_off", "extension", "admin_panel_settings", "calendar_month",
      "factory", "translate", "timer_off", "table_view", "schedule_send"];

    // Assert
    expect(expected.filter((n) => !names.has(n))).toEqual([]);
  });

  it("reads icon props but not iconTone props as icon names", () => {
    // Arrange
    const source = '<StatTile icon="groups" iconTone="ok" />; const t = { iconTone: "rd" };';

    // Act
    const names = namesIn(source);

    // Assert
    expect(names).toEqual(["groups"]);
  });
});
