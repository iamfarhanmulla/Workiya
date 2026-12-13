import { render, screen } from "@testing-library/react";
import { getTeam } from "@/lib/companySetup";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import TeamScopeNote, { teamNote } from "./TeamScopeNote";

jest.mock("@/lib/companySetup", () => ({ getTeam: jest.fn() }));
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));

describe("TeamScopeNote", () => {
  beforeEach(() => jest.clearAllMocks());

  it("tells a manager how many people their lists cover", async () => {
    // Arrange: the manager and three people below them.
    useCurrentUser.mockReturnValue({ id: 20, roleCode: "MANAGER" });
    getTeam.mockResolvedValue([{ id: 20 }, { id: 30 }, { id: 31 }, { id: 32 }]);

    // Act
    render(<TeamScopeNote />);

    // Assert
    expect(await screen.findByText(/Showing your team · 3 people/)).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("People in other teams are not listed.");
  });

  it("still explains the limit when the team cannot load", async () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 20, roleCode: "MANAGER" });
    getTeam.mockRejectedValue(new Error("offline"));

    // Act
    render(<TeamScopeNote />);

    // Assert
    expect(await screen.findByText(/^Showing your team\. People/)).toBeInTheDocument();
  });

  it.each(["ADMIN", "SUPER_ADMIN", "EMPLOYEE"])("shows nothing to %s", (roleCode) => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 1, roleCode });

    // Act
    const { container } = render(<TeamScopeNote />);

    // Assert
    expect(container).toBeEmptyDOMElement();
    expect(getTeam).not.toHaveBeenCalled();
  });

  it("words one person and several people", () => {
    // Arrange / Act / Assert
    expect(teamNote(1)).toBe("Showing your team · 1 person");
    expect(teamNote(0)).toBe("Showing your team · 0 people");
    expect(teamNote(null)).toBe("Showing your team");
  });
});
