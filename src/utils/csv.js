/**
 * CSV export for the accounts screens.
 *
 * The accounts API has no export endpoint, so a report is built from the rows
 * the admin is looking at. That is deliberate: the export must match the view,
 * including its filters, rather than quietly exporting a different slice.
 *
 * Values are written as text and escaped per RFC 4180. A number is never
 * formatted with thousands separators here -- `10,000` inside a CSV is two
 * cells, not one amount.
 */

/**
 * One CSV cell: quoted only when it carries a comma, a quote or a newline.
 *
 * Formula injection protection: prepend a single quote to string values that
 * start with characters spreadsheet programs interpret as formulas (=, +, -, @).
 * This is per OWASP CSV Injection prevention recommendations. Finite numbers
 * stay numeric; only formula-leading strings are neutralized.
 */
export function csvCell(value) {
  const numeric = typeof value === "number" && Number.isFinite(value);
  const text = value === null || value === undefined ? "" : String(value);
  // Prefix formula-like strings with a single quote so spreadsheets treat them
  // as text. Quoting alone does not neutralize a formula.
  const formulaChars = /^[=+\-@\t\r]/;
  const needsFormulaPrefix = !numeric && formulaChars.test(text);
  const escaped = text.replaceAll('"', '""');
  const safe = needsFormulaPrefix ? `'${escaped}` : escaped;
  if (/[",\r\n]/.test(text)) return `"${safe}"`;
  return safe;
}

/**
 * A currency value for a CSV cell: plain digits and two decimals.
 *
 * Not `formatCurrency` -- a thousands separator would split one amount across
 * two cells, and an empty cell means "nothing recorded", not zero.
 */
export function csvMoney(value) {
  if (value === null || value === undefined || value === "") return "";
  const number = Number(value);
  return Number.isFinite(number) ? number.toFixed(2) : "";
}

/** A whole CSV document from an array of rows. CRLF keeps Excel happy. */
export function toCsv(rows) {
  return (rows || []).map((row) => (row || []).map(csvCell).join(",")).join("\r\n");
}

/**
 * Trigger a download of `rows` as `filename`.
 *
 * A BOM is prepended so Excel reads the file as UTF-8; without it a name with
 * an accent is mangled on Windows, which is exactly the column the office
 * reconciles against.
 */
export function downloadCsv(filename, rows) {
  if (typeof document === "undefined") return false;
  const blob = new Blob([`\uFEFF${toCsv(rows)}`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return true;
}
