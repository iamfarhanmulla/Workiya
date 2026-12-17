import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { downloadPasswords } from "@/lib/peopleSheet";
import ImportModal from "./ImportModal";
import { chunk, importOrder } from "./usePeopleImport";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { post: jest.fn() },
}));
jest.mock("@/lib/peopleSheet", () => ({
  ...jest.requireActual("@/lib/peopleSheet"),
  downloadTemplate: jest.fn(),
  downloadProblems: jest.fn(),
  downloadPasswords: jest.fn(() => Promise.resolve()),
}));

const CSV = [
  "First name,Last name,Email,Phone,Role,Manager email",
  "Kiran,Joshi,kiran@acme.test,,Employee,ravi@acme.test",
  "Ravi,Sharma,ravi@acme.test,,Manager,",
  "Bad,Row,bad,,Employee,",
].join("\n");

const CHECK = {
  rows: [
    {
      row: 2, status: "ready", problem: null, role: "EMPLOYEE",
    },
    {
      row: 3, status: "ready", problem: null, role: "MANAGER",
    },
    {
      row: 4, status: "problem", problem: "Email is not valid.", role: "EMPLOYEE",
    },
  ],
  summary: {
    total: 3, ready: 2, problems: 1, managers: 1, employees: 1,
  },
};

const data = (value) => Promise.resolve({ data: { success: true, data: value } });

function csvFile() {
  const file = new File([CSV], "team.csv", { type: "text/csv" });
  file.text = () => Promise.resolve(CSV);
  return file;
}

async function openAndCheck(user) {
  const admin = { id: 10, roleCode: "ADMIN", companyCode: "ACME" };
  render(<ImportModal user={admin} onClose={jest.fn()} onFinished={jest.fn()} />);
  await user.upload(screen.getByLabelText("Choose a file"), csvFile());
  await screen.findByText("3 people found");
  await user.click(screen.getByRole("button", { name: /check file/i }));
  await screen.findByRole("heading", { name: "Check before importing" });
}

describe("ImportModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("puts managers first and splits rows into batches of 25", () => {
    // Arrange
    const rows = [{ role: "Employee" }, { role: " manager " }, { role: "Employee" }];

    // Act
    const ordered = importOrder(rows);
    const batches = chunk(Array.from({ length: 60 }, (_, i) => i));

    // Assert
    expect(ordered[0].role).toBe(" manager ");
    expect(batches.map((b) => b.length)).toEqual([25, 25, 10]);
  });

  it("checks the file, then imports with temporary passwords that must be downloaded", async () => {
    // Arrange
    api.post.mockImplementation((url) => {
      if (url === "/invites/import/check") return data(CHECK);
      return data({
        results: [
          { row: 3, id: 51, password: "Cedar-Lotus-5820" },
          { row: 2, id: 52, password: "Tide-Mango-4821" },
        ],
      });
    });
    const user = userEvent.setup();
    await openAndCheck(user);

    // Act
    await user.click(screen.getByRole("radio", { name: /give temporary passwords/i }));
    await user.click(screen.getByRole("button", { name: /import 2 people/i }));
    await screen.findByRole("heading", { name: "Import finished" });
    const viewList = screen.getByRole("button", { name: /view the list/i });
    const lockedBefore = viewList.disabled;
    await user.click(screen.getByRole("button", { name: /download passwords/i }));

    // Assert
    expect(api.post).toHaveBeenCalledWith("/invites/import/check", expect.objectContaining({
      rows: expect.arrayContaining([expect.objectContaining({ row: 4, email: "bad" })]),
    }));
    const batch = api.post.mock.calls.find(([url]) => url === "/invites/import")[1];
    expect(batch).toMatchObject({ access: "PASSWORDS" });
    expect(batch.rows.map((r) => r.row)).toEqual([3, 2]);
    expect(screen.getByText("2 people added")).toBeInTheDocument();
    expect(lockedBefore).toBe(true);
    expect(downloadPasswords).toHaveBeenCalledWith([
      expect.objectContaining({
        name: "Ravi Sharma", role: "Manager", password: "Cedar-Lotus-5820",
      }),
      expect.objectContaining({
        name: "Kiran Joshi", reportsTo: "ravi@acme.test", password: "Tide-Mango-4821",
      }),
    ], undefined, "ACME");
    await waitFor(() => expect(viewList).toBeEnabled());
  });

  it("imports invites and sends them in batches until none are left", async () => {
    // Arrange
    const sends = [{
      sent: 1, failed: 0, notSent: 1, quotaLeft: 10,
    }, {
      sent: 1, failed: 0, notSent: 0, quotaLeft: 9,
    }];
    api.post.mockImplementation((url) => {
      if (url === "/invites/import/check") return data(CHECK);
      if (url === "/invites/send-pending") return data(sends.shift());
      return data({
        results: [{ row: 3, id: 51, password: null }, { row: 2, id: 52, password: null }],
      });
    });
    const user = userEvent.setup();
    await openAndCheck(user);

    // Act
    await user.click(screen.getByRole("button", { name: /import 2 people/i }));
    await screen.findByRole("heading", { name: "Import finished" });

    // Assert
    expect(api.post.mock.calls.filter(([url]) => url === "/invites/send-pending")).toHaveLength(2);
    const results = within(screen.getByText("Invite emails sent").closest("div"));
    expect(results.getByText("2")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /download passwords/i })).not.toBeInTheDocument();
  });

  it("shows the problem rows and stays on the check step when the server refuses", async () => {
    // Arrange
    api.post.mockImplementation((url) => (url === "/invites/import/check"
      ? data(CHECK)
      : Promise.reject(Object.assign(new Error("x"), {
        response: { status: 403, data: { message: "Only admins can import people." } },
      }))));
    const user = userEvent.setup();
    await openAndCheck(user);

    // Act
    await user.click(screen.getByRole("button", { name: /problems 1/i }));
    const problemShown = screen.getAllByRole("row").length;
    await user.click(screen.getByRole("button", { name: /import 2 people/i }));

    // Assert
    expect(problemShown).toBe(2);
    expect(screen.getByText("Email is not valid.")).toBeInTheDocument();
    expect(await screen.findByText("Only admins can import people.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Check before importing" })).toBeInTheDocument();
  });

  it("shows a row whose email someone in the company already uses on that email", async () => {
    // Arrange
    const taken = {
      ...CHECK,
      rows: [CHECK.rows[0], { row: 3, status: "problem", errorCode: "EMAIL_TAKEN" }, CHECK.rows[2]],
    };
    api.post.mockImplementation(() => data(taken));
    const user = userEvent.setup();

    // Act
    await openAndCheck(user);

    // Assert
    const row = screen.getByRole("row", { name: /ravi sharma/i });
    expect(within(row).getByText("This email is already used in this company."))
      .toBeInTheDocument();
    expect(within(row).getByRole("cell", { name: "ravi@acme.test" }))
      .toHaveClass("wk-import-taken");
  });
});
