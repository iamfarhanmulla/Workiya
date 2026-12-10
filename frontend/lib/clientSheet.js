// Reading and writing the "Import clients" spreadsheets: one sheet per client type
// (Doctors, Chemists …), or one sheet with a "Type" column. The Excel libraries are loaded
// only when the import opens.
import { parseCsv } from "./peopleSheet";

export const MAX_CLIENT_ROWS = 10000;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

// Letters and digits only, lower case: "Super Core", "SUPER-CORE" and "supercore" are equal.
export const norm = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Base columns; `names` are other header texts accepted when reading (normalised).
export function baseColumns(t) {
  const branch = t("branch.singular");
  const area = t("area.singular");
  return [
    { key: "name", title: "Name *", names: ["name", "doctorname", "clientname", "partyname"] },
    { key: "category", title: "Category", names: ["category", "class", "grade"] },
    { key: "area", title: `${area} *`, names: [norm(area), "area", "beat", "zone", "route"] },
    { key: "branch", title: `${branch} *`, names: [norm(branch), "hq", "headquarter", "branch"] },
    { key: "phoneNumber", title: "Mobile", names: ["mobile", "mobileno", "phone", "contact"] },
    { key: "email", title: "Email", names: ["email", "emailid"] },
    { key: "address", title: "Address", names: ["address"] },
    { key: "city", title: "City", names: ["city", "town"] },
    { key: "state", title: "State", names: ["state"] },
    { key: "latitude", title: "Latitude", names: ["latitude", "lat"] },
    { key: "longitude", title: "Longitude", names: ["longitude", "lng", "lon", "long"] },
  ];
}

// Custom field columns of one client type.
export function fieldColumns(fields) {
  return fields.map((f) => ({
    key: `field:${f.fieldKey}`,
    title: `${f.label}${f.isRequired ? " *" : ""}`,
    names: [norm(f.label), norm(f.fieldKey)],
    field: f,
  }));
}

const headerKey = (value) => norm(String(value ?? "").replace(/\*/g, ""));

function cellText(value) {
  if (value === null || value === undefined) return "";
  return value instanceof Date ? value : String(value).trim();
}

// Sheet rows (arrays) -> [{ row, values: { key: raw } }]. The header row is the first one
// with a "Name" column; `row` is the spreadsheet row number people see.
export function rowsOf(data, columns) {
  const isHeader = (cells) => (cells || []).some((c) => columns[0].names.includes(headerKey(c)));
  const headerIndex = data.findIndex(isHeader);
  if (headerIndex < 0) return null;
  const headers = data[headerIndex].map(headerKey);
  const typeAt = headers.indexOf("type");
  const positions = columns.map((col) => headers.findIndex((h) => col.names.includes(h)));
  const rows = [];
  data.slice(headerIndex + 1).forEach((cells, i) => {
    const values = {};
    columns.forEach((col, c) => {
      values[col.key] = positions[c] < 0 ? "" : cellText((cells || [])[positions[c]]);
    });
    if (typeAt >= 0) values.type = cellText((cells || [])[typeAt]);
    if (Object.values(values).every((v) => v === "")) return;
    rows.push({ row: headerIndex + i + 2, values });
  });
  return rows;
}

// The client type a sheet is for: its name is the type's plural or singular.
export function typeOfSheet(sheetName, types) {
  const key = norm(sheetName);
  return types.find((t) => norm(t.plural) === key || norm(t.singular) === key) ?? null;
}

const UNREADABLE = "This file could not be read. Save it as .xlsx or .csv and try again.";

// File -> { sheets: [{ name, data }] } or { error }.
export async function readClientWorkbook(file) {
  if (file.size > MAX_FILE_BYTES) return { error: "The file is larger than 5 MB." };
  const name = file.name.toLowerCase();
  try {
    if (name.endsWith(".csv")) return { sheets: [{ name: "", data: parseCsv(await file.text()) }] };
    if (!name.endsWith(".xlsx")) return { error: "Choose an .xlsx or .csv file." };
    const { default: readXlsxFile } = await import("read-excel-file/browser");
    const sheets = await readXlsxFile(file);
    return { sheets: sheets.map((s) => ({ name: s.sheet, data: s.data })) };
  } catch {
    return { error: UNREADABLE };
  }
}

// Every client row of the workbook: [{ sheet, row, typeId, values }]. A sheet named after a
// type holds that type; another sheet needs a "Type" column. columnsOf(type) -> its columns.
export function collectRows(sheets, types, columnsOf) {
  const all = [];
  if (types.length === 0) {
    return { rows: [], error: "Add client types first (Settings → Client types)." };
  }
  const anyColumns = columnsOf(null);
  sheets.forEach((s) => {
    if (norm(s.name) === "instructions") return;
    const type = typeOfSheet(s.name, types);
    const rows = rowsOf(s.data, type ? columnsOf(type) : anyColumns) || [];
    rows.forEach((r) => {
      const rowType = type ?? typeOfSheet(r.values.type || "", types);
      all.push({
        sheet: s.name || "Sheet", row: r.row, typeId: rowType?.id ?? null, values: r.values,
      });
    });
  });
  if (all.length === 0) {
    return { rows: [], error: "No clients found. Use the template: one sheet per client type." };
  }
  if (all.length > MAX_CLIENT_ROWS) {
    const error = `The file has ${all.length} clients; import at most ${MAX_CLIENT_ROWS}.`;
    return { rows: [], error };
  }
  return { rows: all, error: "" };
}

const HEADER_STYLE = { fontWeight: "bold", color: "#FFFFFF", backgroundColor: "#10172E" };

async function saveWorkbook(sheets, fileName) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  await writeXlsxFile(sheets).toFile(fileName);
}

const INSTRUCTIONS = (t) => [
  "How to fill this file",
  "One sheet per client type. Keep the sheet names (they say which type the rows are).",
  `Name and ${t("area.singular")} are required. Give the ${t("branch.singular")} too: a new `
    + `${t("area.singular").toLowerCase()} is created under it.`,
  "Category and list values may be spelled differently: the import lets you match them.",
  "Dates of birth and anniversaries: 14 Jul, 14/07 or a full date.",
  `Up to ${MAX_CLIENT_ROWS.toLocaleString("en-IN")} clients per file. Clients already in `
    + "WorKiya (same type, name and area) are skipped, never changed.",
];

// types: client types; fieldsOf(type) -> that type's custom fields.
export function downloadClientTemplate(types, fieldsOf, t) {
  const sheets = types.map((type) => {
    const columns = [...baseColumns(t), ...fieldColumns(fieldsOf(type))];
    return {
      sheet: type.plural.slice(0, 31),
      data: [columns.map((c) => ({ value: c.title, ...HEADER_STYLE }))],
      columns: columns.map(() => ({ width: 20 })),
      stickyRowsCount: 1,
    };
  });
  sheets.push({
    sheet: "Instructions",
    data: INSTRUCTIONS(t).map((line, i) => [i === 0 ? { value: line, fontWeight: "bold" } : line]),
    columns: [{ width: 110 }],
  });
  return saveWorkbook(sheets, "WorKiya clients template.xlsx");
}

// The rows that were not imported, one sheet per type, with the reason, ready to fix.
export function downloadClientProblems(problemRows) {
  const bySheet = new Map();
  problemRows.forEach((r) => {
    const list = bySheet.get(r.sheet) || [];
    list.push([r.row, r.name, r.problem]);
    bySheet.set(r.sheet, list);
  });
  const sheets = [...bySheet].map(([sheet, rows]) => ({
    sheet: String(sheet).slice(0, 31),
    data: [["Row", "Name", "Problem"].map((value) => ({ value, ...HEADER_STYLE })), ...rows],
    columns: [{ width: 8 }, { width: 36 }, { width: 60 }],
  }));
  return saveWorkbook(sheets, "WorKiya client import problems.xlsx");
}
