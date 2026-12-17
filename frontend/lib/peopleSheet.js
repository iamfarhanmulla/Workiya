// Reading and writing the "Import people" spreadsheets. The Excel libraries are loaded only
// when an admin opens the import, so the rest of the app does not carry them.

export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_ROWS = 500;

// Template columns; `names` are the header texts accepted when reading a file.
export const COLUMNS = [
  {
    key: "firstName", title: "First name *", width: 18, names: ["first name", "firstname"],
  },
  {
    key: "lastName", title: "Last name", width: 18, names: ["last name", "lastname", "surname"],
  },
  {
    key: "email", title: "Email *", width: 32, names: ["email", "e-mail", "work email"],
  },
  {
    key: "phone", title: "Phone", width: 18, names: ["phone", "mobile", "phone number"],
  },
  {
    key: "role", title: "Role *", width: 14, names: ["role"],
  },
  {
    key: "managerEmail", title: "Manager email", width: 32, names: ["manager email", "manager"],
  },
  {
    key: "designation", title: "Designation", width: 16, names: ["designation", "title"],
  },
  {
    key: "hq", title: "HQ", width: 18, names: ["hq", "head quarter", "branch", "depot"],
  },
];

const EXAMPLES = [
  ["Ravi", "Sharma", "ravi@example.com", "+91 98200 11223", "Manager", "", "ASM", "Nashik 1"],
  ["Kiran", "Joshi", "kiran@example.com", "+91 98200 10001", "Employee", "ravi@example.com",
    "TBM", "Nashik 1"],
  ["Sunil", "Patil", "sunil@example.com", "", "Employee", "", "", ""],
];

const INSTRUCTIONS = [
  "How to fill the People sheet",
  "One person per row. Delete the example rows (they use example.com and are skipped).",
  "First name, Email and Role are required. Role is Manager or Employee.",
  "Email is their sign-in, with your company code. No one else in your company may use it.",
  "Manager email: a manager already in WorKiya, or one added in this same file.",
  "Leave Manager email empty for someone who reports directly to the admin.",
  "Managers can have a Manager email too: the manager above them.",
  "Designation and HQ are optional; they must already exist (Settings, Territory).",
  `Up to ${MAX_ROWS} people per file. People already in WorKiya are skipped, never changed.`,
];

const NO_HEADER = "No header row with an \"Email\" column was found. Use the template.";
const UNREADABLE = "This file could not be read. Save it as .xlsx or .csv and try again.";
const SIGN_IN_NOTE = "Sign in with the company code, the email and the temporary password. "
  + "You will choose your own password straight away.";
const widths = (list) => list.map((width) => ({ width }));

const headerKey = (value) => String(value ?? "").replace(/\*/g, "").trim().toLowerCase();

function cellText(value) {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).trim();
}

// Sheet rows (arrays) -> { rows: [{ row, firstName, ... }], error }. The header row is the
// first one with an "Email" column; `row` is the spreadsheet row number people see.
export function rowsFromSheet(data) {
  const isHeader = (cells) => (cells || []).some((c) => headerKey(c) === "email");
  const headerIndex = data.findIndex(isHeader);
  if (headerIndex < 0) return { rows: [], error: NO_HEADER };
  const headers = data[headerIndex].map(headerKey);
  const positions = COLUMNS.map((col) => headers.findIndex((h) => col.names.includes(h)));
  const rows = [];
  data.slice(headerIndex + 1).forEach((cells, i) => {
    const values = positions.map((p) => (p < 0 ? "" : cellText((cells || [])[p])));
    if (values.every((v) => v === "")) return;
    const entry = { row: headerIndex + i + 2 };
    COLUMNS.forEach((col, c) => {
      entry[col.key] = values[c];
    });
    rows.push(entry);
  });
  if (rows.length === 0) return { rows, error: "The file has no people in it." };
  if (rows.length > MAX_ROWS) {
    const error = `The file has ${rows.length} people. Import at most ${MAX_ROWS} at a time.`;
    return { rows: [], error };
  }
  return { rows, error: "" };
}

// Excel in some countries saves CSV with ";" instead of ",".
function separatorOf(text) {
  const firstLine = text.split(/\r?\n/, 1)[0];
  const count = (ch) => firstLine.split(ch).length - 1;
  return count(";") > count(",") ? ";" : ",";
}

// A small CSV reader: "," or ";" separators, quoted fields with "" escapes, CRLF or LF.
export function parseCsv(content) {
  const text = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  const sep = separatorOf(text);
  const state = { rows: [[]], field: "", quoted: false };
  const endField = () => {
    state.rows[state.rows.length - 1].push(state.field.replace(/\r$/, ""));
    state.field = "";
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (state.quoted && ch === "\"" && text[i + 1] === "\"") {
      state.field += "\"";
      i += 1;
    } else if (ch === "\"") {
      state.quoted = !state.quoted;
    } else if (!state.quoted && ch === sep) {
      endField();
    } else if (!state.quoted && ch === "\n") {
      endField();
      state.rows.push([]);
    } else {
      state.field += ch;
    }
  }
  endField();
  return state.rows;
}

// File -> { rows, error }.
export async function readPeopleFile(file) {
  if (file.size > MAX_FILE_BYTES) return { rows: [], error: "The file is larger than 2 MB." };
  const name = file.name.toLowerCase();
  try {
    if (name.endsWith(".csv")) return rowsFromSheet(parseCsv(await file.text()));
    if (!name.endsWith(".xlsx")) return { rows: [], error: "Choose an .xlsx or .csv file." };
    const { default: readXlsxFile } = await import("read-excel-file/browser");
    const sheets = await readXlsxFile(file);
    const people = sheets.find((s) => s.sheet.toLowerCase() === "people") || sheets[0];
    return rowsFromSheet(people ? people.data : []);
  } catch {
    return { rows: [], error: UNREADABLE };
  }
}

const HEADER_STYLE = { fontWeight: "bold", color: "#FFFFFF", backgroundColor: "#10172E" };
const header = (titles) => titles.map((value) => ({ value, ...HEADER_STYLE }));

async function saveWorkbook(sheets, fileName) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  await writeXlsxFile(sheets).toFile(fileName);
}

export function downloadTemplate() {
  return saveWorkbook([
    {
      sheet: "People",
      data: [header(COLUMNS.map((c) => c.title)), ...EXAMPLES],
      columns: COLUMNS.map((c) => ({ width: c.width })),
      stickyRowsCount: 1,
    },
    {
      sheet: "Instructions",
      data: INSTRUCTIONS.map((line, i) => [i === 0 ? { value: line, fontWeight: "bold" } : line]),
      columns: [{ width: 100 }],
    },
  ], "WorKiya people template.xlsx");
}

// The rows that were skipped, with their problem, ready to fix and upload again.
export function downloadProblems(rows, problemByRow) {
  const titles = [...COLUMNS.map((c) => c.title), "Problem"];
  const data = rows.filter((r) => problemByRow.has(r.row))
    .map((r) => [...COLUMNS.map((c) => r[c.key]), problemByRow.get(r.row)]);
  return saveWorkbook([{
    sheet: "People",
    data: [header(titles), ...data],
    columns: widths([...COLUMNS.map((c) => c.width), 40]),
  }], "WorKiya import problems.xlsx");
}

// people: [{ name, email, role, reportsTo, password }]. companyCode: what they type at sign-in.
export function downloadPasswords(people, companyName, companyCode) {
  const date = new Date().toISOString().slice(0, 10);
  const data = [
    header(["Name", "Email (sign-in)", "Role", "Reports to", "Temporary password"]),
    ...people.map((p) => [p.name, p.email, p.role, p.reportsTo, p.password]),
    [],
    ...(companyCode ? [[`Company code: ${companyCode}`]] : []),
    [SIGN_IN_NOTE],
    ["Keep this file private and delete it once everyone has signed in."],
  ];
  const suffix = companyName ? ` - ${companyName}` : "";
  return saveWorkbook([{
    sheet: "Passwords", data, columns: widths([24, 32, 12, 22, 22]),
  }], `Temporary passwords${suffix} - ${date}.xlsx`);
}
