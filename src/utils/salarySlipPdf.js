/**
 * One salary payment as a PDF slip.
 *
 * The payroll table stores a net amount and the date it was paid -- there is
 * no basic/allowance/deduction breakdown anywhere in the schema. The slip
 * therefore prints the net amount and says so, rather than inventing a split
 * that would disagree with the ledger.
 *
 * This is generated from the authorised /reports/staff/me response, not from
 * a separate endpoint: there is no salary-slip route in the backend, and one
 * client-side sheet from the same data is both simpler and safer than adding
 * a second way to read somebody's pay.
 */

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  formatAmount,
  formatDay,
  monthLabel,
  salaryNote,
} from "./staffReport.js";

/** The slip as plain data, which is what the tests read. */
export function buildSalarySlipModel(record, staff, options = {}) {
  const paidOn = record?.paid_on ? formatDay(record.paid_on) : "";
  return {
    title: "Salary Slip",
    schoolName: options.schoolName || "",
    staffName: staff?.name || "Staff member",
    designation: staff?.designation || staff?.role_title || staff?.role || "",
    month: monthLabel(record?.month) || "—",
    amount: formatAmount(record?.amount),
    status: record?.paid_on ? "Paid" : "Pending",
    paidOn: paidOn || "Not paid yet",
    remark: salaryNote(record) || "",
    rows: [
      ["Month", monthLabel(record?.month) || "—"],
      ["Net salary", formatAmount(record?.amount)],
      ["Status", record?.paid_on ? "Paid" : "Pending"],
      ["Paid on", paidOn || "Not paid yet"],
      ["Remark", salaryNote(record) || "—"],
    ],
    note:
      "Only the net amount is stored for this payment. Basic salary, allowances and deductions are not recorded separately, so this slip does not split them out.",
    generatedOn: formatDay((options.generatedDate || new Date()).toISOString()),
  };
}

/** A filename safe to put on disk, e.g. "salary-slip-meera-2026-11.pdf". */
export function salarySlipFilename(record, staff) {
  const name = String(staff?.name || "staff")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const month = String(record?.month || "").replace(/[^0-9-]/g, "");
  return `salary-slip-${name || "staff"}${month ? `-${month}` : ""}.pdf`;
}

/** Build, draw and download the slip in one call, ready for a button. */
export function downloadSalarySlip(record, staff, docFactory, options = {}) {
  if (!record) return null;
  const model = buildSalarySlipModel(record, staff, options);
  const doc = docFactory
    ? docFactory()
    : new jsPDF({ unit: "pt", format: "a4", compress: true });

  // Helvetica only supports Latin-1 (U+0000..U+00FF). Warn if non-Latin chars
  // appear in staff name, designation, or remark so the product can decide
  // whether to embed a Unicode font (e.g. Noto Sans) or validate on input.
  const textFields = `${model.staffName}${model.designation}${model.remark}`;
  if (/[\u0100-\uFFFF]/.test(textFields)) {
    console.warn(
      "Salary slip contains non-Latin characters which Helvetica cannot render. " +
        "Embed a Unicode font (e.g. Noto Sans) or validate input to Latin-1."
    );
  }

  const margin = 56;
  const width = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = 64;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(model.title, margin, y);
  y += 18;

  if (model.schoolName) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(90, 100, 110);
    doc.text(model.schoolName, margin, y);
    y += 16;
  }

  doc.setTextColor(30, 40, 50);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(model.staffName, margin, y);
  y += 14;
  if (model.designation) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(90, 100, 110);
    doc.text(model.designation, margin, y);
    y += 12;
  }

  y += 8;
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Field", "Value"]],
    body: model.rows,
    headStyles: {
      fillColor: [236, 244, 248],
      textColor: [30, 45, 60],
      fontStyle: "bold",
      fontSize: 10,
    },
    bodyStyles: { fontSize: 10, textColor: [35, 45, 55] },
    columnStyles: { 0: { cellWidth: 150 }, 1: { halign: "right" } },
    styles: { cellPadding: 6, lineColor: [219, 231, 238] },
    theme: "grid",
  });

  // Footer: measure full height before drawing; add page if it won't fit
  y = doc.lastAutoTable.finalY + 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(110, 120, 130);
  const noteLines = doc.splitTextToSize(model.note, width - margin * 2);
  const footerHeight = noteLines.length * 12 + 8 + 12; // note lines + gap + generated line
  if (y + footerHeight > pageHeight - margin) {
    doc.addPage();
    y = margin;
  }
  for (const line of noteLines) {
    doc.text(line, margin, y);
    y += 12;
  }

  y += 8;
  doc.text(`Generated ${model.generatedOn}.`, margin, y);

  doc.save(salarySlipFilename(record, staff));
  return model;
}
