import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AreasCard, TerritorySummary } from "./TerritoryCards";

const LABELS = {
  "branch.singular": "HQ",
  "branch.plural": "HQs",
  "area.singular": "Area",
  "area.plural": "Areas",
  "account.plural": "Clients",
};
const t = (key) => LABELS[key];

const SUMMARY = {
  branches: 2,
  areas: 9,
  areasByType: { LOCAL: 5, DAY_TRIP: 3, OVERNIGHT: 1 },
  areasWithoutPeople: 2,
  clientsPlaced: 1500,
  clients: 2000,
};

describe("TerritorySummary", () => {
  it("shows nothing before the summary loads", () => {
    // Act
    const { container } = render(<TerritorySummary summary={null} t={t} />);

    // Assert
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the HQ and area counts, empty areas and clients placed", () => {
    // Act
    render(<TerritorySummary summary={SUMMARY} t={t} />);

    // Assert
    expect(screen.getByText("5 HQ · 3 Ex-HQ · 1 Out-station")).toBeInTheDocument();
    expect(screen.getByText("Areas without anyone")).toBeInTheDocument();
    expect(screen.getByText("Need someone")).toHaveClass("wk-strip-note--down");
    expect(screen.getByText("Clients placed")).toBeInTheDocument();
    expect(screen.getByText("1,500")).toBeInTheDocument();
    expect(screen.getByText("of 2,000 clients")).toBeInTheDocument();
  });

  it("does not warn when every area has someone", () => {
    // Act
    render(<TerritorySummary summary={{ ...SUMMARY, areasWithoutPeople: 0 }} t={t} />);

    // Assert
    expect(screen.getByText("All covered")).toHaveClass("wk-strip-note--up");
    expect(screen.queryByText("Need someone")).not.toBeInTheDocument();
  });
});

describe("AreasCard", () => {
  it("asks to choose an HQ when none is selected", () => {
    // Act
    render(<AreasCard data={{ selected: null, areas: [] }} t={t} />);

    // Assert
    expect(screen.getByRole("heading", { name: "Areas" })).toBeInTheDocument();
    expect(screen.getByText("Choose a HQ")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the chosen HQ's details and its add and edit actions", async () => {
    // Arrange
    const onAdd = jest.fn();
    const onEditBranch = jest.fn();
    const user = userEvent.setup();
    const data = {
      selected: {
        id: 1, name: "Pune", state: "MH", areaCount: 3, peopleCount: 2, clientCount: 1200,
      },
      areas: [],
      areasLoading: false,
    };
    render(<AreasCard data={data} t={t} onAdd={onAdd} onEditBranch={onEditBranch} />);

    // Act
    await user.click(screen.getByRole("button", { name: /edit hq/i }));
    await user.click(screen.getByRole("button", { name: /add area/i }));

    // Assert
    expect(screen.getByRole("heading", { name: "Pune · 3 areas" })).toBeInTheDocument();
    expect(screen.getByText("MH · 2 people · 1,200 clients")).toBeInTheDocument();
    expect(screen.getByText("No areas yet")).toBeInTheDocument();
    expect(onEditBranch).toHaveBeenCalled();
    expect(onAdd).toHaveBeenCalled();
  });
});
