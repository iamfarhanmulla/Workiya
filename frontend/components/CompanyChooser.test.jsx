import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import CompanyChooser from "./CompanyChooser";

jest.mock("@/lib/apiClient", () => ({ api: { get: jest.fn() } }));

const COMPANIES = [{ Id: 6, Name: "Shree Pharma" }, { Id: 7, Name: "Acme FMCG" }];

describe("CompanyChooser", () => {
  it("lists the companies and reports the chosen id", async () => {
    // Arrange
    api.get.mockResolvedValue({ data: { success: true, data: COMPANIES } });
    const onChange = jest.fn();
    const user = userEvent.setup();
    render(<CompanyChooser value={null} onChange={onChange} />);
    await screen.findByRole("option", { name: "Shree Pharma" });

    // Act
    await user.selectOptions(screen.getByLabelText("Company"), "6");
    await user.selectOptions(screen.getByLabelText("Company"), "");

    // Assert
    expect(api.get).toHaveBeenCalledWith("/companies");
    expect(onChange.mock.calls).toEqual([[6], [null]]);
  });

  it("stays empty when the companies cannot be loaded", async () => {
    // Arrange
    api.get.mockRejectedValue(new Error("offline"));

    // Act
    render(<CompanyChooser value={null} onChange={jest.fn()} />);

    // Assert
    expect(await screen.findByRole("option", { name: "Choose a company" })).toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(1);
  });
});
