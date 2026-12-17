// CSV built in the browser from rows already loaded, then saved as a file.

// One cell: quoted when it holds a comma, quote or line break; formulas are defused so a
// spreadsheet does not run them (=, +, -, @ at the start).
export function csvCell(value) {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, "\"\"")}"` : text;
}

// columns: [{ label, value(row) }] -> header line plus one line per row.
export function toCsv(rows, columns) {
  const head = columns.map((c) => csvCell(c.label)).join(",");
  const lines = rows.map((row) => columns.map((c) => csvCell(c.value(row))).join(","));
  return [head, ...lines].join("\r\n");
}

const BOM = String.fromCharCode(0xfeff);

// Saves text as a .csv download (with a BOM so Excel reads UTF-8 names).
export function downloadCsv(filename, text) {
  const blob = new Blob([`${BOM}${text}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
