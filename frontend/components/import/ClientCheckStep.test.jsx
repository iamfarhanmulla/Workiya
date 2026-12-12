import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { downloadClientProblems } from "@/lib/clientSheet";
import ClientCheckStep from "./ClientCheckStep";

jest.mock("@/lib/clientSheet", () => ({ downloadClientProblems: jest.fn() }));

const PROBLEM = {
  sheet: "Doctors", row: 3, name: "", status: "problem", problem: "Name is missing.",
};
const MATCH = {
  sheet: "Doctors", row: 4, name: "Dr Ravi", status: "match", problem: "Match the spelling below.",
};
const NEW = {
  sheet: "Doctors",
  row: 5,
  name: "Dr Neha",
  status: "new",
  newArea: { name: "Kothrud", branchName: "Pune" },
};
const READY = {
  sheet: "Chemists", row: 2, name: "Care", status: "ready",
};
const UNKNOWNS = [
  {
    key: "category:1|gold",
    kind: "category:1",
    text: "Gold",
    count: 2,
    label: "Category (Doctor)",
    choices: [{ value: 7, label: "Core" }],
  },
  {
    key: "speciality|cardio",
    kind: "speciality",
    text: "Cardio",
    count: 1,
    label: "Speciality",
    choices: [{ value: "Cardiology", label: "Cardiology" }],
  },
];

function fakeFlow(overrides = {}) {
  return {
    check: {
      rows: [PROBLEM, MATCH, NEW, READY],
      unknowns: UNKNOWNS,
      summary: {
        total: 4, ready: 2, problems: 2, newAreas: 1,
      },
    },
    matches: { "speciality|cardio": null },
    setMatch: jest.fn(),
    ...overrides,
  };
}

const bodyRows = () => within(screen.getAllByRole("table").at(-1)).getAllByRole("row").slice(1);

describe("ClientCheckStep", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("sums up the check and lists the rows that need a look first", () => {
    // Arrange / Act
    render(<ClientCheckStep flow={fakeFlow()} />);

    // Assert
    expect(screen.getByText("Ready to import").previousSibling).toHaveTextContent("2");
    expect(screen.getByText("Spellings to match").previousSibling).toHaveTextContent("2");
    expect(bodyRows().map((r) => r.textContent)).toEqual([
      "Doctors · 3—Name is missing.",
      "Doctors · 4Dr RaviMatch the spelling below.",
    ]);
  });

  it("filters the rows to new areas or all of them", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<ClientCheckStep flow={fakeFlow()} />);

    // Act
    await user.click(screen.getByRole("button", { name: "New areas" }));
    const newOnly = bodyRows().map((r) => r.textContent);
    await user.click(screen.getByRole("button", { name: "All" }));

    // Assert
    expect(newOnly).toEqual(["Doctors · 5Dr NehaNew area: Kothrud (Pune)"]);
    expect(bodyRows()).toHaveLength(4);
    expect(screen.getByText("Chemists · 2").closest("tr")).toHaveTextContent("Ready");
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
  });

  it("downloads the rows that need a look", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<ClientCheckStep flow={fakeFlow()} />);

    // Act
    await user.click(screen.getByRole("button", { name: /download rows that need a look/i }));

    // Assert
    expect(downloadClientProblems).toHaveBeenCalledWith([PROBLEM, MATCH]);
  });

  it("sends the chosen meaning of each spelling", async () => {
    // Arrange
    const flow = fakeFlow();
    const user = userEvent.setup();
    render(<ClientCheckStep flow={flow} />);
    const gold = screen.getByRole("combobox", { name: 'What "Gold" means' });
    const cardio = screen.getByRole("combobox", { name: 'What "Cardio" means' });

    // Act
    await user.selectOptions(gold, "Core");
    await user.selectOptions(gold, "Leave empty");
    await user.selectOptions(cardio, "Cardiology");
    await user.selectOptions(cardio, "Choose…");

    // Assert
    expect(cardio).toHaveDisplayValue("Leave empty");
    expect(flow.setMatch.mock.calls).toEqual([
      ["category:1|gold", 7],
      ["category:1|gold", null],
      ["speciality|cardio", "Cardiology"],
      ["speciality|cardio", undefined],
    ]);
  });

  it("hides the matching table and download when nothing needs a look", () => {
    // Arrange
    const many = Array.from({ length: 120 }, (_, i) => ({ ...READY, row: i + 2 }));
    const flow = fakeFlow({
      check: {
        rows: many,
        unknowns: [],
        summary: {
          total: 120, ready: 120, problems: 0, newAreas: 0,
        },
      },
      matches: {},
    });

    // Act
    render(<ClientCheckStep flow={flow} />);

    // Assert
    expect(screen.queryByText("Match these spellings to your lists")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /download rows/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Need a look 0" })).toBeInTheDocument();
  });

  it("shows at most 100 rows and says how many there are", () => {
    // Arrange
    const many = Array.from({ length: 120 }, (_, i) => ({ ...PROBLEM, row: i + 2 }));
    const flow = fakeFlow({ check: { ...fakeFlow().check, rows: many } });

    // Act
    render(<ClientCheckStep flow={flow} />);

    // Assert
    expect(bodyRows()).toHaveLength(100);
    expect(screen.getByText("Showing 100 of 120.")).toBeInTheDocument();
  });
});
