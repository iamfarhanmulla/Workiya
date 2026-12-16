import {
  EMPTY_FORM, employeeCounts, employeeName, employeeStrip, filterEmployees, formProblem,
  statusChange, taskProgress, toBody, toForm,
} from "./employeeForm";

const EMPLOYEES = [
  {
    Id: 1,
    FirstName: "Asha",
    LastName: "Rao",
    Email: "asha@x.in",
    CompanyId: 5,
    TaskCount: 4,
    TaskDone: 4,
    IsActive: true,
  },
  {
    Id: 2,
    FirstName: "Ravi",
    LastName: "Kumar",
    Email: "ravi@x.in",
    CompanyId: 5,
    ManagerId: 9,
    TaskCount: 3,
    TaskDone: 1,
    IsActive: false,
  },
  {
    Id: 3,
    DisplayName: "Meena",
    Email: "meena@y.in",
    CompanyId: 6,
    IsActive: true,
  },
];

const ALL = { search: "", company: "All", status: "All" };

describe("formProblem", () => {
  it.each([
    [{ ...EMPTY_FORM }, false, "First name is required."],
    [{ ...EMPTY_FORM, firstName: "A" }, false, "Email is required."],
    [{ ...EMPTY_FORM, firstName: "A", email: "a@b.in" }, false,
      "Password is required for new employee."],
    [{
      ...EMPTY_FORM, firstName: "A", email: "a@b.in", password: "x",
    }, false, ""],
    [{ ...EMPTY_FORM, email: "a@b.in" }, true, ""],
  ])("reports the first missing field (%#)", (form, isEdit, expected) => {
    // Arrange / Act / Assert
    expect(formProblem(form, isEdit)).toBe(expected);
  });
});

describe("toBody", () => {
  it("leaves out an empty password when editing, keeps it when adding", () => {
    // Arrange
    const form = { ...EMPTY_FORM, email: "a@b.in" };

    // Act / Assert
    expect(toBody(form, true)).not.toHaveProperty("password");
    expect(toBody(form, false)).toHaveProperty("password", "");
    expect(toBody({ ...form, password: "new" }, true)).toHaveProperty("password", "new");
  });
});

describe("toForm", () => {
  it("maps an API row to form values with an empty password", () => {
    // Arrange / Act
    const form = toForm(EMPLOYEES[1]);

    // Assert
    expect(form).toMatchObject({
      firstName: "Ravi", email: "ravi@x.in", password: "", managerId: 9, isActive: 0,
    });
  });
});

describe("filterEmployees", () => {
  it.each([
    [{ ...ALL, search: "KUMAR" }, [2]],
    [{ ...ALL, search: "meena" }, [3]],
    [{ ...ALL, company: "5" }, [1, 2]],
    [{ ...ALL, status: "Active" }, [1, 3]],
    [{ ...ALL, status: "Inactive", company: "5" }, [2]],
  ])("filters by search, company and status (%#)", (filters, ids) => {
    // Arrange / Act
    const result = filterEmployees(EMPLOYEES, filters);

    // Assert
    expect(result.map((e) => e.Id)).toEqual(ids);
  });
});

describe("display helpers", () => {
  it("names, counts and measures task progress", () => {
    // Arrange / Act
    const counts = employeeCounts(EMPLOYEES);

    // Assert
    expect(counts).toEqual({
      total: 3, active: 2, inactive: 1, invited: 0, notSent: 0, tasks: 7, tasksDone: 5, direct: 2,
    });
    expect(employeeName(EMPLOYEES[0])).toBe("Asha Rao");
    expect(employeeName(EMPLOYEES[2])).toBe("Meena");
    expect(employeeName({})).toBe("—");
    expect(taskProgress(EMPLOYEES[1])).toEqual({ done: 1, total: 3, pct: 33 });
    expect(taskProgress(EMPLOYEES[2])).toEqual({ done: 0, total: 0, pct: 0 });
  });
});

describe("employeeStrip", () => {
  it("sums the list into the summary strip and flags expired invites", () => {
    // Arrange
    const expired = { Id: 4, InviteStatus: "Expired", IsActive: true };
    const rows = [...EMPLOYEES, expired];

    // Act
    const items = employeeStrip(employeeCounts(rows), rows);

    // Assert
    expect(items.map((i) => [i.label, i.value])).toEqual([
      ["Employees", 4], ["Tasks done", "5 of 7"], ["Directly under admin", 3], ["Open invites", 1],
    ]);
    expect(items[0].note).toBe("2 active");
    expect(items[3]).toMatchObject({ note: "1 expired", noteTone: "down" });
  });
});

describe("statusChange", () => {
  it("flips the active flag and picks the matching toast", () => {
    // Arrange / Act
    const deactivate = statusChange(EMPLOYEES[0]);
    const activate = statusChange(EMPLOYEES[1]);

    // Assert
    expect(deactivate).toEqual({
      body: { isActive: 0 }, message: "Employee deactivated.", type: "warning",
    });
    expect(activate).toEqual({
      body: { isActive: 1 }, message: "Employee activated.", type: "success",
    });
  });
});
