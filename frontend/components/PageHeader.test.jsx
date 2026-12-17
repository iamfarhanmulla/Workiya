import { render, screen, within } from "@testing-library/react";
import PageHeader from "./PageHeader";

describe("PageHeader", () => {
  it("shows the title, description and actions", () => {
    // Arrange / Act
    render(
      <PageHeader title="Companies" sub="Every company on WorKiya">
        <button type="button">Add company</button>
      </PageHeader>,
    );

    // Assert
    expect(screen.getByRole("heading", { level: 1, name: "Companies" })).toBeInTheDocument();
    expect(screen.getByText("Every company on WorKiya")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add company" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("shows breadcrumbs with links up to the current page", () => {
    // Arrange / Act
    render(
      <PageHeader
        title="Acme"
        crumbs={[{ label: "Companies", href: "/dashboard/companies" }, { label: "Acme" }]}
      />,
    );

    // Assert
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "Companies" }))
      .toHaveAttribute("href", "/dashboard/companies");
    expect(within(crumbs).getByText("Acme")).toHaveAttribute("aria-current", "page");
  });
});
