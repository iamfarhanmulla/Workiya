import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import {
  BranchSelect, CompanyGate, DayStatusPill, FlagIcons, FlagsLegend, NotAvailable, pillClass,
} from "./DayBits";

jest.mock("@/lib/apiClient", () => ({ api: { get: jest.fn() } }));

describe("DayBits", () => {
  beforeEach(() => {
    api.get.mockResolvedValue({ data: { success: true, data: [{ Id: 4, Name: "Acme" }] } });
  });

  it("shows a status as a labelled pill", () => {
    // Act
    render(<><DayStatusPill status="SENT_BACK" /><DayStatusPill status="ODD" /></>);

    // Assert
    expect(screen.getByText("Sent back")).toHaveClass("wk-pill--bad");
    expect(screen.getByText("ODD")).toHaveClass("wk-pill--neutral");
    expect(pillClass("success")).toBe("wk-pill wk-pill--ok");
  });

  it("names each flag icon and says None without flags", () => {
    // Act
    const { rerender } = render(<FlagIcons flags={[{ code: "LATE", text: "Started 11:02" }]} />);
    const late = screen.getByRole("img", { name: "Started late or sent late" });
    rerender(<FlagIcons flags={[]} />);

    // Assert
    expect(late.parentElement).toHaveAttribute("title", "Started 11:02");
    expect(screen.getByText("None")).toBeInTheDocument();
  });

  it("explains every flag in the legend", () => {
    // Act
    render(<FlagsLegend />);

    // Assert
    expect(screen.getByText("Planned visit not done")).toBeInTheDocument();
    expect(screen.getByText("Day closed automatically")).toBeInTheDocument();
    expect(screen.getByText("Not in the monthly plan")).toBeInTheDocument();
  });

  it("names the off-plan flag with the company's word, or leaves it out", () => {
    // Arrange
    const t = (k) => ({ "tourProgram.singular": "Tour program" }[k] || k);

    // Act
    const flags = [{ code: "OFF_PLAN", text: "2 visits" }];
    const { rerender } = render(<FlagIcons flags={flags} t={t} />);
    const icon = screen.getByRole("img", { name: "Not in tour program" });
    rerender(<FlagsLegend t={t} offPlan={false} />);

    // Assert
    expect(icon.parentElement).toHaveAttribute("title", "2 visits");
    expect(screen.queryByText("Not in tour program")).not.toBeInTheDocument();
    expect(screen.getByText("Km changed by hand")).toBeInTheDocument();
  });

  it("offers branches with the company's words, and nothing without branches", async () => {
    // Arrange
    const onChange = jest.fn();
    const t = (k) => ({ "branch.singular": "HQ", "branch.plural": "HQs" }[k]);
    const user = userEvent.setup();
    const { container, rerender } = render(
      <BranchSelect branches={[{ id: 2, name: "Pune" }]} value="" onChange={onChange} t={t} />,
    );

    // Act
    await user.selectOptions(screen.getByLabelText("HQ"), "2");
    rerender(<BranchSelect branches={[]} value="" onChange={onChange} t={t} />);

    // Assert
    expect(onChange).toHaveBeenCalledWith(2);
    expect(container).toBeEmptyDOMElement();
  });

  it("asks a Super Admin for a company before showing the page", async () => {
    // Arrange
    const scope = {
      isSuper: true, companyId: null, setCompanyId: jest.fn(), ready: false,
    };

    // Act
    render(<CompanyGate scope={scope} what="attendance"><p>Body</p></CompanyGate>);

    // Assert
    expect(await screen.findByRole("option", { name: "Acme" })).toBeInTheDocument();
    expect(screen.getByText("Choose a company to see its attendance")).toBeInTheDocument();
    expect(screen.queryByText("Body")).not.toBeInTheDocument();
  });

  it("shows the page straight away for other roles", () => {
    // Act
    render(
      <>
        <CompanyGate scope={{ isSuper: false, ready: true }} what="x"><p>Body</p></CompanyGate>
        <NotAvailable title="Off" />
      </>,
    );

    // Assert
    expect(screen.getByText("Body")).toBeInTheDocument();
    expect(screen.queryByLabelText("Company")).not.toBeInTheDocument();
    expect(screen.getByText("Off")).toBeInTheDocument();
  });
});
