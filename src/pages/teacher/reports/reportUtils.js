/**
 * Shared formatting and export helpers for the My Reports module.
 *
 * Everything here is presentation only. No figure is calculated beyond what
 * the API already provides (elapsed hours are supplied by the server), so a
 * report cannot disagree with the source module it reads.
 */

import { csvCell } from "../../../utils/csv.js";
import { registerUnicodeFont, getUnicodeFontFamily } from "../../../utils/loadUnicodeFont.js";

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function asDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  // A date-only value is a calendar date, not UTC midnight. Parsing it as
  // local avoids shifting to the previous day west of UTC.
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function monthLabel(value) {
  if (!value) return "—";
  const match = /^(\d{4})-(\d{2})/.exec(String(value));
  if (!match) return String(value);
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `${month} ${match[1]}` : String(value);
}

export function dateShort(value) {
  const date = asDate(value);
  if (!date) return "—";
  return `${String(date.getDate()).padStart(2, "0")} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function dateMedium(value) {
  const date = asDate(value);
  if (!date) return "—";
  return `${MONTHS[date.getMonth()]} ${String(date.getDate()).padStart(2, "0")}, ${date.getFullYear()}`;
}

export function dateLong(value) {
  const date = asDate(value);
  if (!date) return "—";
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][date.getDay()];
  return `${day}, ${String(date.getDate()).padStart(2, "0")} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function dayName(value) {
  const date = asDate(value);
  if (!date) return "—";
  return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][date.getDay()];
}

/** "2025-01-08" -> "2025-01-08" so an <input type="date"> accepts it. */
export function isoDate(value) {
  const date = asDate(value);
  if (!date) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function inr(value, { decimals = 0, useSymbol = true } = {}) {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  const formatted = number.toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return useSymbol ? `₹${formatted}` : `INR ${formatted}`;
}

export function timeLabel(value) {
  if (!value) return "—";
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value));
  if (!match) return String(value);
  let hour = Number(match[1]);
  const suffix = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;
  return `${String(hour).padStart(2, "0")}:${match[2]} ${suffix}`;
}

/** Decimal hours -> "08h 03m" (the attendance table's format). */
export function hoursToClock(value) {
  if (value === null || value === undefined) return "—";
  const total = Math.round(Number(value) * 60);
  if (!Number.isFinite(total)) return "—";
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m`;
}

/** Decimal hours -> "16h 40m" (a workload total, without leading zero). */
export function hoursCompact(value) {
  if (value === null || value === undefined) return "—";
  const total = Math.round(Number(value) * 60);
  if (!Number.isFinite(total)) return "—";
  return `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m`;
}

export function percent(value, digits = 1) {
  if (value === null || value === undefined) return "—";
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return `${number.toFixed(digits)}%`;
}

export function initials(name) {
  return String(name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

/**
 * Pair a report's loaded data with the query object that produced it.
 *
 * Used with React's "adjust state during render" pattern:
 *
 *   const [settled, setSettled] = useState({ data: null, query: null });
 *   if (data !== settled.data) setSettled(pairReportQuery(settled, data, query));
 *   const dataMatchesQuery = reportQueryMatches(settled, query);
 *
 * The query is compared by object identity, not by a serialized key: reapplying
 * unchanged filters still creates a fresh query object and a fresh request, so
 * the guard must invalidate the moment that object exists — not only when the
 * serialized filters change or when `loading` commits. `useApi` drops
 * superseded responses, so whenever `data` changes identity it belongs to the
 * query rendering alongside it.
 */
export function pairReportQuery(settled, data, query) {
  if (data !== settled.data) return { data, query };
  return settled;
}

/** True when the settled data was produced by exactly this query object. */
export function reportQueryMatches(settled, query) {
  return settled.query === query;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** Export a table as CSV, which Excel opens without an extra dependency. */
export function exportCsv(filename, columns, rows) {
  const lines = [
    columns.map((column) => csvCell(column.label)).join(","),
    ...rows.map((row) =>
      columns.map((column) => csvCell(row[column.key])).join(","),
    ),
  ];
  triggerDownload(
    new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" }),
    filename,
  );
}


/**
 * Build the shared PDF document for any report. Sections are
 * `{ heading, columns, rows }` with columns shaped `{ key, label }`.
 */
async function buildPdfDoc({ title, subtitle, schoolName, meta = [], sections = [] }) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  // A missing or blank school name (null, "" or undefined) falls back to a
  // neutral label instead of rendering an empty header.
  const school = typeof schoolName === "string" && schoolName.trim() ? schoolName.trim() : "School";
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const hasUnicode = await registerUnicodeFont(doc);
  const unicodeFont = getUnicodeFontFamily();
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;

  // The optional Unicode font (NotoSansSC) does not contain U+20B9 (₹) and the
  // built-in Helvetica never does, so every amount is rewritten with the text
  // prefix "INR " — correct regardless of whether the font registered.
  const stripRupee = (value) => (typeof value === "string" ? value.replace(/₹/g, "INR ") : value);
  const effectiveMeta = meta.map((item) => ({ ...item, value: stripRupee(item.value) }));
  const effectiveSections = sections.map((section) => ({
    ...section,
    rows: section.rows.map((row) => {
      const newRow = {};
      for (const [key, value] of Object.entries(row)) {
        newRow[key] = stripRupee(value);
      }
      return newRow;
    }),
  }));

  doc.setFillColor(7, 28, 47);
  doc.rect(0, 0, pageWidth, 74, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(school, margin, 32);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(title, margin, 52);
  if (subtitle) doc.text(subtitle, margin, 66);

  let y = 96;
  doc.setTextColor(20, 44, 59);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(title, margin, y);
  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(83, 106, 119);
  for (const item of effectiveMeta) {
    doc.text(`${item.label}: ${item.value ?? "—"}`, margin, y);
    y += 13;
  }
  y += 4;

  for (const section of effectiveSections) {
    if (section.heading) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(20, 44, 59);
      doc.text(section.heading, margin, y);
      y += 8;
    }
    autoTable(doc, {
      startY: y,
      head: [section.columns.map((column) => column.label)],
      body: section.rows.map((row) =>
        section.columns.map((column) => row[column.key] ?? "—"),
      ),
      margin: { left: margin, right: margin },
      styles: { fontSize: 8.5, cellPadding: 5, textColor: [30, 50, 66], font: hasUnicode ? unicodeFont : "helvetica" },
      headStyles: { fillColor: [231, 242, 249], textColor: [20, 44, 59], fontStyle: "bold", font: hasUnicode ? unicodeFont : "helvetica" },
      alternateRowStyles: { fillColor: [248, 251, 253] },
    });
    y = doc.lastAutoTable.finalY + 20;
    if (y > doc.internal.pageSize.getHeight() - 60) {
      doc.addPage();
      y = 50;
    }
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(120, 140, 155);
  doc.text(
    `Generated on ${dateShort(new Date())} · Personal report for the signed-in staff member`,
    margin,
    doc.internal.pageSize.getHeight() - 24,
  );
  return doc;
}

/**
 * Export a report as PDF using the project's existing jsPDF + autoTable stack.
 */
export async function exportPdf(options) {
  const doc = await buildPdfDoc(options);
  doc.save(options.filename || "report.pdf");
}

/** Open the same report in a print window (uses the browser's print dialog). */
export async function printPdf(options) {
  // Open the viewer synchronously, during the click's transient activation.
  // Building the document can wait on the optional font download; a window
  // opened after that may be blocked as a non-user-initiated popup.
  const win = window.open("", "_blank");
  if (!win) throw new Error("Print window was blocked");
  let url;
  try {
    const doc = await buildPdfDoc(options);
    url = doc.output("bloburl");
    win.location.href = url;
  } catch (error) {
    win.close();
    throw error;
  }
  let revoked = false;
  const revoke = () => {
    if (!revoked) {
      revoked = true;
      URL.revokeObjectURL(url);
    }
  };
  const onLoad = () => {
    try {
      win.print();
    } catch {
      // ignore print errors
    }
    // Revoke after a generous timeout to allow printing
    setTimeout(revoke, 10000);
  };
  const onBeforeUnload = () => revoke();
  win.addEventListener("load", onLoad, { once: true });
  win.addEventListener("beforeunload", onBeforeUnload, { once: true });
  // Safety: revoke after 30s if load never fires
  setTimeout(revoke, 30000);
}

/**
 * Build a payslip PDF that includes the breakdown only when the payroll row
 * actually records it. Missing components are omitted, never guessed.
 */
export async function exportSalaryPayslip({
  record,
  staff,
  filename,
  schoolName = "School",
  generatedOn = dateShort(new Date()),
}) {
  const month = monthLabel(record?.month);
  const identity = [
    { label: "Employee", value: staff?.name || "—" },
    { label: "Employee ID", value: staff?.employee_id || "—" },
    { label: "Designation", value: staff?.designation || "—" },
    { label: "Department", value: staff?.department || "—" },
  ];
  const earnings = [];
  if (record?.basic_salary !== null && record?.basic_salary !== undefined) {
    earnings.push({ component: "Basic Salary", amount: inr(record.basic_salary, { decimals: 2 }) });
  }
  if (record?.allowances !== null && record?.allowances !== undefined) {
    earnings.push({ component: "Allowances", amount: inr(record.allowances, { decimals: 2 }) });
  }
  if (record?.gross_salary !== null && record?.gross_salary !== undefined) {
    earnings.push({ component: "Gross Salary", amount: inr(record.gross_salary, { decimals: 2 }) });
  }
  const deductions = [];
  if (record?.deductions !== null && record?.deductions !== undefined) {
    deductions.push({ component: "Total Deductions", amount: inr(record.deductions, { decimals: 2 }) });
  }

  const sections = [];
  if (earnings.length) {
    sections.push({
      heading: "Earnings",
      columns: [{ key: "component", label: "Component" }, { key: "amount", label: "Amount" }],
      rows: earnings,
    });
  }
  if (deductions.length) {
    sections.push({
      heading: "Deductions",
      columns: [{ key: "component", label: "Component" }, { key: "amount", label: "Amount" }],
      rows: deductions,
    });
  }
  sections.push({
    heading: "Net Pay",
    columns: [{ key: "component", label: "Component" }, { key: "amount", label: "Amount" }],
    rows: [{ component: "Net Salary (Payable)", amount: inr(record?.net_salary ?? record?.amount, { decimals: 2 }) }],
  });

  const doc = await buildPdfDoc({
    title: "Salary & Payslip",
    subtitle: `${month} · ${record?.status || "—"}`,
    schoolName,
    meta: [
      ...identity,
      { label: "Reporting Period", value: month },
      { label: "Paid On", value: record?.paid_on ? dateShort(record.paid_on) : "Not paid yet" },
      { label: "Generated", value: generatedOn },
    ],
    sections,
  });
  doc.save(filename || `payslip-${record?.month || "salary"}.pdf`);
}
