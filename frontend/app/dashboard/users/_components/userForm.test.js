import {
  EMPTY_FORM, filterUsers, formProblem, managerOptions, roleTone, toBody, toForm, userCounts,
  userViewCounts, statusOf,
} from "./userForm";

const USERS = [
  {
    Id: 1,
    FirstName: "Asha",
    LastName: "Rao",
    Email: "asha@x.in",
    RoleName: "Manager",
    CompanyId: 5,
    IsActive: true,
  },
  {
    Id: 2,
    FirstName: "Ravi",
    LastName: "Kumar",
    Email: "ravi@x.in",
    RoleName: "Employee",
    CompanyId: 5,
    ManagerId: 1,
    ManagerName: " Asha Rao ",
    IsActive: false,
  },
  {
    Id: 3,
    FirstName: "Meena",
    LastName: "Iyer",
    Email: "meena@y.in",
    RoleName: "Employee",
    CompanyId: 6,
    ManagerId: 1,
    ManagerName: "Asha Rao",
    IsActive: true,
  },
];

const ALL = {
  search: "", role: "All", company: "All", status: "All",
};

describe("formProblem", () => {
  it.each([
    [{ ...EMPTY_FORM }, false, "First name is required."],
    [{ ...EMPTY_FORM, firstName: "A" }, false, "Email is required."],
    [{ ...EMPTY_FORM, firstName: "A", email: "a@b.in" }, false, "Role is required."],
    [{
      ...EMPTY_FORM, firstName: "A", email: "a@b.in", roleId: 2,
    }, false, "Password is required."],
    [{ ...EMPTY_FORM, email: "a@b.in", roleId: 2 }, true, ""],
  ])("reports the first missing field (%#)", (form, isEdit, expected) => {
    // Arrange / Act / Assert
    expect(formProblem(form, isEdit)).toBe(expected);
  });
});

describe("formProblem for a SUPER_ADMIN", () => {
  it("asks for the company before anything else", () => {
    // Arrange
    const form = { ...EMPTY_FORM, email: "a@b.in", roleId: 2 };

    // Act / Assert
    expect(formProblem(form, true, true)).toBe("Company is required.");
    expect(formProblem({ ...form, companyId: 5 }, true, true)).toBe("");
  });
});

describe("toBody", () => {
  it("leaves out an empty password when editing, keeps it when adding", () => {
    // Arrange
    const form = { ...EMPTY_FORM, email: "a@b.in" };

    // Act / Assert
    expect(toBody(form, true)).not.toHaveProperty("password");
    expect(toBody(form, false)).toHaveProperty("password", "");
  });
});

describe("toForm", () => {
  it("maps an API row to form values with an empty password", () => {
    // Arrange / Act
    const form = toForm(USERS[1]);

    // Assert
    expect(form).toMatchObject({
      firstName: "Ravi", email: "ravi@x.in", password: "", managerId: 1, isActive: 0,
    });
  });
});

describe("filterUsers", () => {
  it.each([
    [{ ...ALL, search: "KUMAR" }, [2]],
    [{ ...ALL, role: "Employee" }, [2, 3]],
    [{ ...ALL, company: "6" }, [3]],
    [{ ...ALL, status: "INACTIVE", company: "5" }, [2]],
    [{ ...ALL, status: "ACTIVE" }, [1, 3]],
  ])("filters by search, role, company and status (%#)", (filters, ids) => {
    // Arrange / Act
    const result = filterUsers(USERS, filters);

    // Assert
    expect(result.map((u) => u.Id)).toEqual(ids);
  });
});

describe("managerOptions and userCounts", () => {
  it("lists each manager once and counts roles and active users", () => {
    // Arrange / Act
    const options = managerOptions(USERS);
    const counts = userCounts(USERS);

    // Assert
    expect(options).toEqual([{ value: "1", label: "Asha Rao" }]);
    expect(counts).toEqual({
      total: 3,
      companies: 2,
      active: 2,
      admins: 0,
      managers: 1,
      employees: 2,
      waiting: 0,
      expired: 0,
      tempPassword: 0,
    });
  });
});

describe("statusOf", () => {
  it.each([
    [{ InviteStatus: "Invited", IsActive: true }, "INVITED"],
    [{ InviteStatus: "NotSent", IsActive: true }, "NOT_SENT"],
    [{ InviteStatus: "Expired", IsActive: true }, "EXPIRED"],
    [{ IsActive: false }, "INACTIVE"],
    [{ IsActive: true, MustChangePassword: true }, "TEMP_PASSWORD"],
    [{ IsActive: true }, "ACTIVE"],
  ])("reads %p as %s", (user, expected) => {
    // Act / Assert
    expect(statusOf(user)).toBe(expected);
  });

  it("counts people waiting to join and on a temporary password", () => {
    // Act
    const counts = userCounts([
      { RoleCode: "ADMIN", InviteStatus: "Expired", CompanyId: 1 },
      { RoleCode: "EMPLOYEE", InviteStatus: "Invited", CompanyId: 1 },
      {
        RoleCode: "EMPLOYEE", IsActive: true, MustChangePassword: true, CompanyId: 1,
      },
    ]);

    // Assert
    expect(counts).toMatchObject({
      admins: 1, waiting: 2, expired: 1, tempPassword: 1, companies: 1,
    });
  });

  it("finds people by phone", () => {
    // Act / Assert
    expect(filterUsers([{ Id: 9, PhoneNumber: "98765 43210", IsActive: true }], {
      ...ALL, search: "43210",
    }).map((u) => u.Id)).toEqual([9]);
  });
});

describe("status tabs", () => {
  const PEOPLE = [
    { Id: 1, IsActive: true },
    { Id: 2, InviteStatus: "Invited" },
    { Id: 3, InviteStatus: "Expired" },
    { Id: 4, IsActive: true, MustChangePassword: true },
    { Id: 5, IsActive: false },
  ];

  it("counts every status tab, with all open invites under Invited", () => {
    // Arrange / Act
    const counts = userViewCounts(PEOPLE);

    // Assert
    expect(counts).toEqual({
      All: 5, ACTIVE: 1, WAITING: 2, TEMP_PASSWORD: 1, INACTIVE: 1,
    });
  });

  it("filters to every open invite, or to one exact status", () => {
    // Arrange / Act
    const waiting = filterUsers(PEOPLE, { ...ALL, status: "WAITING" });
    const expired = filterUsers(PEOPLE, { ...ALL, status: "EXPIRED" });

    // Assert
    expect(waiting.map((u) => u.Id)).toEqual([2, 3]);
    expect(expired.map((u) => u.Id)).toEqual([3]);
  });
});

describe("roleTone", () => {
  it.each([
    [{ RoleCode: "ADMIN", RoleName: "Company Admin" }, "accent"],
    [{ RoleName: "Manager" }, "info"],
    [{ RoleCode: "EMPLOYEE" }, "neutral"],
    [{ RoleName: "Auditor" }, "neutral"],
  ])("gives each role its pill tone (%#)", (user, tone) => {
    // Arrange / Act
    const result = roleTone(user);

    // Assert
    expect(result).toBe(tone);
  });
});
