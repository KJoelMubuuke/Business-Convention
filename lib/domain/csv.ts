/** Makes one value safe for a CSV cell. */
export function csvCell(value: unknown): string {
  let s = String(value ?? "");
  // A cell starting with = + - @ is run as a formula by Excel and Sheets.
  // Plain numbers and phone numbers such as +256 700 000000 are left alone.
  if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?[\d\s()-]+$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv<T>(columns: (keyof T & string)[], rows: T[]): string {
  return [
    columns.join(","),
    ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(",")),
  ].join("\n");
}
