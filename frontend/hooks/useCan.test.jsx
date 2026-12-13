import { renderHook } from "@testing-library/react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useCan } from "./useCan";

jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));
jest.mock("@/hooks/useCompanySetup", () => ({ useCompanySetup: jest.fn() }));

const canFor = (roleCode, access) => {
  useCurrentUser.mockReturnValue(roleCode ? { roleCode } : null);
  useCompanySetup.mockReturnValue({ access });
  return renderHook(() => useCan()).result.current;
};

describe("useCan", () => {
  it("uses the defaults until the company's access arrives", () => {
    // Act
    const manager = canFor("MANAGER", null);
    const employee = canFor("EMPLOYEE", null);

    // Assert
    expect(manager("VISITS", "APPROVE")).toBe(true);
    expect(manager("PEOPLE", "DELETE")).toBe(false);
    expect(employee("CLIENTS", "ADD")).toBe(false);
  });

  it("follows the company's access once it arrives", () => {
    // Act
    const employee = canFor("EMPLOYEE", { CLIENTS: { actions: ["VIEW", "ADD"], scope: "OWN" } });

    // Assert
    expect(employee("CLIENTS", "ADD")).toBe(true);
    expect(employee("VISITS", "VIEW")).toBe(false);
  });

  it("always says yes to admins and no to nobody", () => {
    // Act / Assert
    expect(canFor("ADMIN", { CLIENTS: { actions: [] } })("CLIENTS", "DELETE")).toBe(true);
    expect(canFor("SUPER_ADMIN", null)("PEOPLE", "DELETE")).toBe(true);
    expect(canFor(null, null)("CLIENTS", "VIEW")).toBe(false);
  });
});
