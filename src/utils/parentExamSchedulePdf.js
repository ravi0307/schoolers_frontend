/**
 * Export the parent's examination schedule as a real PDF.
 *
 * The on-screen schedule is a table, so the PDF is the same table: one row per
 * session with subject, examination, date, time, duration, marks and status.
 * `jspdf` and `jspdf-autotable` are imported lazily so they only load when a
 * parent actually clicks Download Schedule (PDF).
 */

export function examSchedulePdfFilename(studentName, yearLabel) {
  const slug = String(studentName || "student")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const year = String(yearLabel || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return `examination-schedule-${slug || "student"}${year ? `-${year}` : ""}.pdf`;
}

export function buildExamSchedulePdfModel({
  rows = [],
  studentName,
  className,
  yearLabel,
  termLabel,
  generatedAt,
} = {}) {
  const subtitle = [className, yearLabel, termLabel, generatedAt].filter(Boolean).join(" · ");
  return {
    title: `Examination Schedule${studentName ? ` - ${studentName}` : ""}`,
    subtitle,
    filename: examSchedulePdfFilename(studentName, yearLabel),
    head: [
      ["Subject", "Examination", "Date", "Day", "Time", "Duration", "Max Marks", "Status"],
    ],
    body: (Array.isArray(rows) ? rows : []).map((row) => [
      row.subjectName || "—",
      row.examName || "—",
      row.dateLabel || "—",
      row.dayLabel || "—",
      row.timeLabel || "—",
      row.durationLabel || "—",
      row.maxMarks ?? "—",
      row.statusLabel || "—",
    ]),
  };
}

export async function downloadExamSchedulePdf(model) {
  if (!model) return false;
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
  doc.setFontSize(16);
  doc.text(model.title, 40, 40);
  if (model.subtitle) {
    doc.setFontSize(10);
    doc.setTextColor(83, 106, 119);
    doc.text(model.subtitle, 40, 58);
  }

  autoTable(doc, {
    head: model.head,
    body: model.body,
    startY: model.subtitle ? 74 : 60,
    margin: { left: 30, right: 30, bottom: 30 },
    styles: { fontSize: 8, cellPadding: 5, valign: "middle", overflow: "linebreak" },
    headStyles: { fillColor: [16, 72, 99], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [247, 250, 251] },
  });

  doc.save(model.filename);
  return true;
}
