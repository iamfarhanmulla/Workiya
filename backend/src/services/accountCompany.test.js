const accountCompany = require("./accountCompany");

function errorOf(fn) {
  try {
    fn();
  } catch (err) {
    return err;
  }
  return null;
}

describe("accountCompany.forNewAccount", () => {
  it("gives a Super Admin no company, whatever was picked", () => {
    // Act
    const companyId = accountCompany.forNewAccount("SUPER_ADMIN", 3);

    // Assert
    expect(companyId).toBeNull();
  });

  it("keeps the picked company for every other role", () => {
    // Act
    const companyId = accountCompany.forNewAccount("EMPLOYEE", 3);

    // Assert
    expect(companyId).toBe(3);
  });

  it.each([[null], [undefined]])("refuses another role without a company (%p)", (picked) => {
    // Act
    const err = errorOf(() => accountCompany.forNewAccount("ADMIN", picked));

    // Assert
    expect(err).toMatchObject({
      status: 400, errorCode: "COMPANY_REQUIRED", message: "Choose a company first.",
    });
  });
});

describe("accountCompany.forEdit", () => {
  it("keeps a Super Admin without a company", () => {
    // Act
    const companyId = accountCompany.forEdit("SUPER_ADMIN", "SUPER_ADMIN", 4);

    // Assert
    expect(companyId).toBeNull();
  });

  it("passes the picked company through for a company account", () => {
    // Act
    const companyId = accountCompany.forEdit("EMPLOYEE", "MANAGER", 4);

    // Assert
    expect(companyId).toBe(4);
  });

  it.each([
    ["to", "ADMIN", "SUPER_ADMIN"],
    ["from", "SUPER_ADMIN", "ADMIN"],
    ["from (role left empty)", "SUPER_ADMIN", null],
  ])("refuses a switch %s the Super Admin role", (_label, current, next) => {
    // Act
    const err = errorOf(() => accountCompany.forEdit(current, next, 4));

    // Assert
    expect(err).toMatchObject({
      status: 400, errorCode: "VALIDATION_FAILED", message: accountCompany.ROLE_LOCKED,
    });
  });
});
