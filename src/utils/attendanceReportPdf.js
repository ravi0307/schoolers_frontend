/**
 * Attendance report as a downloadable PDF.
 *
 * The report is built from the same data the parent attendance screen shows:
 * the academic year, the summary totals, the month-by-month breakdown and the
 * dated records. Holidays and weekends are never counted as absences, so the
 * PDF prints working days and marked days separately instead of implying a
 * child was absent on a day school was closed.
 */

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { registerUnicodeFont } from "./loadUnicodeFont.js";

const UNICODE_FONT_FAMILY = "NotoSansSC";

const STATUS_TONES = {
  Present: [23, 107, 73],
  Absent: [158, 48, 44],
  "Half Day": [128, 81, 0],
  Leave: [11, 79, 108],
  "Not Marked": [104, 126, 138],
};

const PAGE = {
  width: 595.28,
  height: 841.89,
  margin: 40,
};

function text(value, fallback = "—") {
  if (value === null || value === undefined || value === "") return fallback;
  return String(value);
}

function percentLabel(value) {
  if (value === null || value === undefined) return "—";
  const number = Number(value);
  return Number.isFinite(number) ? `${Number(number.toFixed(1))}%` : "—";
}

function drawKeyValue(doc, x, y, label, value) {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(110, 110, 110);
  doc.text(label, x, y);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(30, 30, 30);
  doc.text(text(value), x, y + 14);
}

function drawLegend(doc, x, y) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(40, 40, 40);
  doc.text("Legend", x, y);

  let cursorX = x;
  const cursorY = y + 16;
  for (const [label, color] of Object.entries(STATUS_TONES)) {
    doc.setFillColor(color[0], color[1], color[2]);
    doc.rect(cursorX, cursorY - 7, 9, 9, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(60, 60, 60);
    doc.text(label, cursorX + 14, cursorY);
    cursorX += 14 + doc.getTextWidth(label) + 18;
  }
}

/**
 * Render and save the attendance report.
 *
 * @param {object} report
 * @param {object} report.child - selected child (name, class_name, admission_no)
 * @param {object|null} report.year - academic year (name, start_date, end_date)
 * @param {object} report.summary - percentage, present, absent,
 *   halfDays, leaveDays, markedDays, workingDays
 * @param {Array} report.months - [{ key, label, present, absent, halfDays,
 *   leaveDays, markedDays, percentage }]
 * @param {Array} report.records - [{ date, status }]
 * @param {object} options - { schoolName, generatedDate }
 */
export async function downloadAttendanceReport(report, options = {}) {
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  
  // Register Unicode font for CJK character support
  await registerUnicodeFont(doc);
  
  const child = report?.child || {};
  const year = report?.year || null;
  const summary = report?.summary || {};
  const months = Array.isArray(report?.months) ? report.months : [];
  const records = Array.isArray(report?.records) ? report.records : [];
  const generatedDate = options.generatedDate || new Date();

  const left = PAGE.margin;
  const right = PAGE.width - PAGE.margin;
  let y = PAGE.margin;

  // Title band
  doc.setFillColor(16, 72, 99);
  doc.rect(0, 0, PAGE.width, 74, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(244, 248, 250);
  doc.text("Attendance Report", left, 38);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(194, 211, 220);
  doc.text(text(options.schoolName, "School"), left, 56);

  y = 100;

  // Student identity - use Unicode font for potential CJK characters
  doc.setFont(UNICODE_FONT_FAMILY, "bold");
  doc.setFontSize(15);
  doc.setTextColor(30, 30, 30);
  doc.text(text(child.name, "Student"), left, y);
  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(90, 90, 90);
  const identity = [child.admission_no, child.class_name].filter(Boolean).join(" · ");
  if (identity) {
    doc.text(identity, left, y);
    y += 16;
  }

  const yearLabel = year
    ? [year.name, year.start_date && year.end_date ? `${year.start_date} – ${year.end_date}` : null]
        .filter(Boolean)
        .join(" · ")
    : "All records";
  doc.text(`Academic year: ${yearLabel}`, left, y);
  y += 14;
  doc.text(`Generated: ${generatedDate.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}`, left, y);
  y += 26;

  // Summary grid
  doc.setDrawColor(214, 224, 229);
  doc.setFillColor(237, 244, 247);
  doc.roundedRect(left, y, right - left, 68, 8, 8, "FD");
  const columns = [
    ["Attendance", percentLabel(summary.percentage)],
    ["Present", text(summary.present, "0")],
    ["Absent", text(summary.absent, "0")],
    ["Leave", text(summary.leaveDays, "0")],
    ["Working days", text(summary.workingDays, "0")],
  ];
  const columnWidth = (right - left) / columns.length;
  columns.forEach(([label, value], index) => {
    drawKeyValue(doc, left + 16 + index * columnWidth, y + 24, label, value);
  });
  y += 92;

  // Monthly breakdown
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(40, 40, 40);
  doc.text("Monthly breakdown", left, y);
  y += 10;

  if (months.length) {
    autoTable(doc, {
      startY: y,
      margin: { left, right: PAGE.margin },
      head: [["Month", "Marked", "Present", "Absent", "Half day", "Leave", "Attendance"]],
      body: months.map((month) => [
        text(month.label),
        text(month.markedDays, "0"),
        text(month.present, "0"),
        text(month.absent, "0"),
        text(month.halfDays, "0"),
        text(month.leaveDays, "0"),
        percentLabel(month.percentage),
      ]),
      headStyles: { fillColor: [236, 238, 244], textColor: [40, 40, 40], fontStyle: "bold", fontSize: 9 },
      bodyStyles: { fontSize: 9, textColor: [40, 40, 40] },
      styles: { cellPadding: 5, lineColor: [226, 228, 234], theme: "grid" },
      columnStyles: {
        1: { halign: "right" },
        2: { halign: "right" },
        3: { halign: "right" },
        4: { halign: "right" },
        5: { halign: "right" },
        6: { halign: "right" },
      },
    });
    y = doc.lastAutoTable.finalY + 24;
  } else {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(110, 110, 110);
    doc.text("No monthly attendance records for this period.", left, y + 14);
    y += 34;
  }

  // Dated records (most recent first)
  if (records.length) {
    if (y > PAGE.height - 180) {
      doc.addPage();
      y = PAGE.margin;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(40, 40, 40);
    doc.text("Attendance records", left, y);
    y += 10;

    autoTable(doc, {
      startY: y,
      margin: { left, right: PAGE.margin },
      head: [["Date", "Day", "Status"]],
      body: records.map((record) => [
        text(record.date),
        text(record.day),
        text(record.status),
      ]),
      headStyles: { fillColor: [236, 238, 244], textColor: [40, 40, 40], fontStyle: "bold", fontSize: 9 },
      bodyStyles: { fontSize: 9, textColor: [40, 40, 40] },
      styles: { cellPadding: 4, lineColor: [226, 228, 234], theme: "grid" },
      didParseCell: (data) => {
        if (data.section === "body" && data.column.index === 2) {
          const tone = STATUS_TONES[data.cell.raw] || STATUS_TONES["Not Marked"];
          data.cell.styles.textColor = tone;
          data.cell.styles.fontStyle = "bold";
        }
      },
    });
    y = doc.lastAutoTable.finalY + 24;
  }

  // Legend + closing note
  if (y > PAGE.height - 100) {
    doc.addPage();
    y = PAGE.margin;
  }
  drawLegend(doc, left, y);
  y += 34;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text(
    "Holidays and future dates are not counted as absences. Working days are elapsed school days. Approved leave is excluded from the attendance percentage.",
    left,
    y,
    { maxWidth: right - left }
  );

  const safeName = String(child.name || "student").replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  doc.save(`attendance-${safeName || "student"}.pdf`);
}
