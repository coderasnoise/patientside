// CSV helpers for the payment export. UTF-8 with BOM so Excel opens Turkish characters correctly.

export const CSV_BOM = "﻿";
export const CSV_EOL = "\r\n";

// Spreadsheet formula injection: a cell that starts with = + - @ TAB or CR could be run as a formula by
// Excel/Sheets. Such text cells get a leading apostrophe (the OWASP-recommended neutralization).
const DANGEROUS_START = /^[=+\-@\t\r]/;

export function neutralizeFormula(text: string): string {
  return DANGEROUS_START.test(text) ? `'${text}` : text;
}

// One cell: null/undefined -> empty; formula-neutralized; quoted when it contains a comma, quote, CR or LF
// (quotes doubled).
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  const text = neutralizeFormula(String(value));
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsvRow(cells: ReadonlyArray<string | number | boolean | null | undefined>): string {
  return cells.map(escapeCsvCell).join(",") + CSV_EOL;
}
