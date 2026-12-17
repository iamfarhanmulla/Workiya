const { toUserDto } = require("./userDto");
const { userRow } = require("../../test/helpers/authFixtures");

describe("toUserDto", () => {
  it("maps a user row to the public UserDto without credential fields", () => {
    // Arrange
    const row = userRow();

    // Act
    const dto = toUserDto(row);

    // Assert
    expect(dto).toEqual({
      id: 11,
      companyId: 2,
      companyName: "Globex",
      companyCode: "globex",
      roleId: 4,
      roleCode: "MANAGER",
      roleName: "Manager",
      username: "mgr",
      email: "mgr@example.com",
      displayName: "Mgr",
      firstName: "M",
      middleName: null,
      lastName: "G",
      phoneNumber: null,
      status: 1,
      mustChangePassword: false,
    });
  });

  it("returns null role fields when the row has no role join", () => {
    // Arrange
    const row = userRow({ role_code: undefined, role_name: "" });

    // Act
    const dto = toUserDto(row);

    // Assert
    expect(dto.roleCode).toBeNull();
    expect(dto.roleName).toBeNull();
  });

  it("returns a null companyName and companyCode for a Super Admin with no company", () => {
    // Arrange
    const row = userRow({
      company_id: null, company_name: null, company_key: null, role_code: "SUPER_ADMIN",
    });

    // Act
    const dto = toUserDto(row);

    // Assert
    expect(dto.companyId).toBeNull();
    expect(dto.companyName).toBeNull();
    expect(dto.companyCode).toBeNull();
  });
});
