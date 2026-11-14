/**
 * The student report as a PDF.
 *
 * The browser-side alternative to this is a print stylesheet, which hands the
 * reader a browser print dialog and calls it a download. This writes a real
 * .pdf the admin asked for, from the same report object the popup renders.
 *
 * The drawing code is intentionally thin. Everything a PDF may or may not
 * contain is decided in buildPdfModel, which is pure and returns the document
 * as data, because a page of PostScript tells a test almost nothing about the
 * report it describes -- and the reports in this app are defined by what they
 * refuse to print. No grade, no pass/fail, no 0% for a student nobody marked.
 *
 * The same caveats as the popup: scores are out of 100 as recorded per subject
 * per term, there is no exam or grade band in the system, and a missing value
 * is printed as a dash or "No records", never as a confident zero.
 */

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  attendanceLabel,
  attendanceRangeLabel,
  averageLabel,
  formatDay,
  subjectCoverage,
} from "./studentReport.js";

/**
 * The report as plain data, ready to draw.
 *
 * `term` is the term to print, matching the popup's selector. A PDF is a
 * snapshot, and the snapshot is of what the admin is looking at now.
 *
 * `options` is an optional object that can contain:
 * - schoolName: string - school name for branding
 * - schoolLogoUrl: string - school logo URL (data URL or base64)
 * - generatedDate: Date - date to show as generated (defaults to now)
 */
export function buildPdfModel(report, term, options = {}) {
  const student = report?.student || {};
  const attendance = report?.attendance;
  const terms = report?.terms || [];

  const byTerm = (report?.marks_by_term || []).find((t) => t.term === term) || null;

  const sub = [
    student.admission_no,
    student.class_name,
    student.gender,
  ].filter(Boolean).join(" · ");

  const sections = [];

  sections.push({
    type: "title",
    name: student.name || "Student report",
    sub,
  });

  sections.push({
    type: "details",
    items: [
      { label: "Admission no", value: student.admission_no },
      { label: "Class", value: student.class_name },
      { label: "Date of birth", value: student.date_of_birth ? formatDay(student.date_of_birth) : "" },
      { label: "Gender", value: student.gender },
      { label: "Recorded on", value: student.recorded_on ? formatDay(student.recorded_on) : "" },
    ],
  });

  sections.push({
    type: "guardians",
    guardians: student.guardians || [],
  });

  if (terms.length) {
    const coverage = subjectCoverage(byTerm);
    sections.push({
      type: "marks",
      term,
      rows: (byTerm?.subjects || []).map((s) => ({
        subject: s.subject_name || `Subject ${s.subject_id}`,
        maxMarks: s.max_marks,
        score: s.score,
        percentage: s.percentage,
        grade: s.grade,
      })),
      average: averageLabel(byTerm),
      coverage,
      totalObtained: byTerm?.total_obtained,
      totalMax: byTerm?.total_max,
      percentage: byTerm?.percentage,
    });
  } else {
    sections.push({ type: "note", title: "Marks", text: "No marks recorded for this student yet." });
  }

  const pct = attendanceLabel(attendance);
  const range = attendanceRangeLabel(attendance);
  if (attendance?.marked_days) {
    sections.push({
      type: "attendance",
      pct,
      present: attendance.present,
      absent: attendance.absent,
      onLeave: attendance.on_leave,
      halfDay: attendance.half_day,
      marked: attendance.marked_days,
      range,
      recent: (attendance.recent || [])
        .map((d) => ({ date: formatDay(d.date), status: d.status }))
        .slice(0, 14),
    });
  } else {
    sections.push({
      type: "note",
      title: "Attendance",
      text: "No attendance has been recorded for this student. This is not a percentage of zero, it is an absence of records.",
    });
  }

  const generatedDate = options.generatedDate || new Date();
  sections.push({
    type: "foot",
    lines: [
      "Scores are out of max marks as recorded per subject per term. There is no exam, grade band or pass/fail in the system, so none is shown.",
      `Generated ${formatDay(generatedDate.toISOString())}.`,
    ],
  });

  // Include branding options in the model for the renderer
  sections._branding = {
    schoolName: options.schoolName,
    schoolLogoUrl: options.schoolLogoUrl,
    generatedDate,
  };

  return sections;
}

/**
 * Draw a model into an open jsPDF document.
 *
 * Accepts the document so tests can hand this a fake and so a caller can put
 * the report on company letterhead later without the drawing code moving.
 */
export function renderStudentReport(report, term, doc, options = {}) {
  const model = buildPdfModel(report, term, options);
  const branding = model._branding || {};
  const M = 48;
  const W = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const bottom = pageH - 48;
  let pageNumber = 1;

  // The header reserves space on every page it is drawn. Content must start
  // below it or the first line on a continuation page sits inside the logo.
  const headerH = branding.schoolLogoUrl ? 116 : 0;
  const contentTop = headerH + 12;
  let y = contentTop;

  const lines = (text, maxW) => doc.splitTextToSize(String(text ?? ""), maxW);

  const drawHeader = () => {
    if (branding.schoolLogoUrl) {
      try {
        doc.addImage(branding.schoolLogoUrl, "PNG", M, 32, 60, 60);
      } catch (e) {
        // Ignore image errors
      }
    }
    if (branding.schoolName) {
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(30, 30, 30);
      doc.text(branding.schoolName, M, branding.schoolLogoUrl ? 100 : 48);
    }
  };

  const drawFooter = (pageNum) => {
    const footerY = pageH - 30;
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(150, 150, 150);
    doc.text(
      `Page ${pageNum}`,
      W / 2,
      footerY,
      { align: "center" }
    );
    if (branding.generatedDate) {
      doc.text(
        `Generated ${formatDay(branding.generatedDate.toISOString())}`,
        W - M,
        footerY,
        { align: "right" }
      );
    }
  };

  const place = (text, { size, bold = false, italic = false, color, gap = 20, maxW } = {}) => {
    const wrapped = lines(text, maxW || W - M * 2);
    const lh = size + 5;
    for (const ln of wrapped) {
      if (y > bottom - lh) {
        drawFooter(pageNumber);
        doc.addPage();
        pageNumber++;
        y = contentTop;
        drawHeader();
      }
      doc.setFont("helvetica", bold ? "bold" : italic ? "italic" : "normal");
      doc.setFontSize(size || 10);
      doc.setTextColor(...(color || [40, 40, 40]));
      doc.text(ln, M, y);
      y += lh;
    }
    y += (gap || 20) - (size || 10) - 5;
  };

  // Draw initial header on first page
  drawHeader();
  y = contentTop;

  for (const section of model) {
    if (section.type === "title") {
      place(section.name, { size: 20, bold: true, gap: 8 });
      place(section.sub, { size: 10, color: [110, 110, 110], gap: 28 });
    } else if (section.type === "details") {
      place("Details", { size: 12, bold: true, gap: 12 });
      for (const { label, value } of section.items) {
        if (!value) continue;
        place(`${label}:  ${value}`, { size: 10, gap: 14, maxW: W - M * 2 });
      }
      y += 10;
    } else if (section.type === "guardians") {
      place("Guardians", { size: 12, bold: true, gap: 12 });
      if (!section.guardians.length) {
        place("No guardian is linked to this student.", { size: 10, gap: 10 });
      }
      for (const g of section.guardians) {
        const header = [g.relationship || "Guardian", g.name].filter(Boolean).join(" · ");
        place(header, { size: 10, bold: true, gap: 8 });
        for (const { label, value } of [
          { label: "Phone", value: g.phone },
          { label: "Email", value: g.email },
          { label: "Emergency", value: g.emergency_number },
          { label: "Address", value: g.address },
        ]) {
          if (value) place(`${label}:  ${value}`, { size: 10, gap: 12, maxW: W - M * 2 });
        }
        y += 8;
      }
    } else if (section.type === "marks") {
      place(`Marks — ${section.term}`, { size: 12, bold: true, gap: 12 });
      const hasMaxMarks = section.rows.some(r => r.maxMarks !== undefined);
      const hasPercentage = section.rows.some(r => r.percentage !== undefined);
      const hasGrade = section.rows.some(r => r.grade !== undefined);

      const head = ["Subject"];
      if (hasMaxMarks) head.push("Max Marks");
      head.push("Score");
      if (hasPercentage) head.push("Percentage");
      if (hasGrade) head.push("Grade");

      const rows = section.rows.map((r) => {
        const row = [r.subject];
        if (hasMaxMarks) row.push(r.maxMarks !== undefined ? String(r.maxMarks) : "—");
        row.push(String(r.score));
        if (hasPercentage) row.push(r.percentage !== undefined && r.percentage !== null ? `${Number(r.percentage).toFixed(1)}%` : "—");
        if (hasGrade) row.push(r.grade || "—");
        return row;
      });

      // The Average row shows the formatted average (e.g. "80.0"), which is what
      // the popup computes with averageLabel. The Total row shows the raw sum
      // of scored marks and the total possible, so the two numbers never
      // compete for the same cell.
      const avgScore = section.average;
      const totalScore = section.totalObtained !== undefined ? String(section.totalObtained) : "—";
      const totalMax = hasMaxMarks && section.totalMax !== undefined ? String(section.totalMax) : "—";
      const totalPct = hasPercentage && section.percentage !== undefined && section.percentage !== null
        ? `${Number(section.percentage).toFixed(1)}%`
        : "—";

      const averageRow = ["Average"];
      if (hasMaxMarks) averageRow.push("—");
      averageRow.push(avgScore);
      if (hasPercentage) averageRow.push("—");
      if (hasGrade) averageRow.push("—");

      const totalRow = ["Total"];
      if (hasMaxMarks) totalRow.push(totalMax);
      totalRow.push(totalScore);
      if (hasPercentage) totalRow.push(totalPct);
      if (hasGrade) totalRow.push("—");

      if (rows.length) {
        if (y > bottom - 60) {
          drawFooter(pageNumber);
          doc.addPage();
          pageNumber++;
          y = contentTop;
          drawHeader();
        }
        autoTable(doc, {
          startY: y,
          margin: { left: M, right: M },
          head: [head],
          headStyles: { fillColor: [236, 238, 244], textColor: [40, 40, 40], fontStyle: "bold", fontSize: 10 },
          body: rows,
          bodyStyles: { fontSize: 10, textColor: [40, 40, 40] },
          foot: [averageRow, totalRow],
          footStyles: { fillColor: [245, 246, 249], textColor: [40, 40, 40], fontStyle: "bold", fontSize: 10 },
          columnStyles: {
            ...(hasMaxMarks ? { 1: { halign: "right" } } : {}),
            [hasMaxMarks ? 2 : 1]: { halign: "right" },
            ...(hasPercentage ? { [hasMaxMarks ? 3 : 2]: { halign: "right" } } : {}),
          },
          styles: { cellPadding: 5, lineColor: [226, 228, 234], textColor: [40, 40, 40] },
          theme: "grid",
        });
        y = doc.lastAutoTable.finalY + 14;
      } else {
        place("No marks recorded for this student yet.", { size: 10, gap: 10 });
      }
      if (section.coverage) {
        place(`${section.coverage} — only marked subjects are listed.`, { size: 9, italic: true, color: [110, 110, 110], gap: 16 });
      }
    } else if (section.type === "attendance") {
      place("Attendance", { size: 12, bold: true, gap: 8 });
      place(`${section.pct} present`, { size: 16, bold: true, gap: 16 });
      place(
        `${section.present} days present · ${section.absent} days absent` +
        ` · ${section.onLeave || 0} on leave · ${section.halfDay || 0} half days` +
        ` · ${section.marked} days marked`,
        { size: 10, gap: 10 }
      );
      if (section.range) {
        place(`${section.range} — the only days with a record. Days nobody marked are not counted as absences.`, { size: 9, color: [110, 110, 110], gap: 14 });
      }
      if (section.recent.length) {
        place("Most recent days", { size: 10, bold: true, gap: 8 });
        for (const d of section.recent) {
          place(`${d.date}: ${d.status}`, { size: 10, gap: 14 });
        }
      }
    } else if (section.type === "note") {
      place(section.title, { size: 12, bold: true, gap: 12 });
      place(section.text, { size: 10, gap: 16, maxW: W - M * 2 });
    } else if (section.type === "foot") {
      place("", { size: 0, gap: 24 });
      for (const ln of section.lines) {
        place(ln, { size: 8, italic: true, color: [120, 120, 120], gap: 10, maxW: W - M * 2 });
      }
    }
  }

  // Draw footer on last page
  drawFooter(pageNumber);

  return doc;
}

/** A filename safe to put on disk, e.g. "student-report-aarav-sharma.pdf". */
export function studentReportFilename(student) {
  const name = String(student?.name || "student")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `student-report-${name || "student"}.pdf`;
}

/**
 * Build, render and download the report in one call, ready to hand to a
 * button's onClick in the popup.
 *
 * `docFactory` exists so tests can substitute a document that records what it
 * is told to save; the default is the real thing.
 *
 * `options` can contain schoolName, schoolLogoUrl, generatedDate for branding.
 */
export function downloadStudentReport(report, term, docFactory, options = {}) {
  const makeDoc = docFactory || (() => new jsPDF({ unit: "pt", format: "a4", compress: true }));
  const doc = renderStudentReport(report, term, makeDoc(), options);
  doc.save(studentReportFilename(report?.student));
}