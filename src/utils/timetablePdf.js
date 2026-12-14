/**
 * Export the selected class's week as a real PDF.
 *
 * The grid on screen is a table, so the PDF is the same table: one row per
 * period, one column per teaching day, with the subject and teacher in each
 * cell. The module is imported lazily so the two PDF libraries only load when
 * an admin actually clicks Export PDF.
 */

function cellLabel(entry, subjectName, teacherName, overrideTimeLabel = null) {
  if (!entry) return "—";
  const subject = entry.subject_id ? subjectName(entry.subject_id) : "Unassigned";
  const teacher = entry.teacher_id ? teacherName(entry.teacher_id) : "";
  const moved = overrideTimeLabel ? `\nMoved to ${overrideTimeLabel}` : "";
  return `${teacher ? `${subject}\n${teacher}` : subject}${moved}`;
}

export function buildTimetablePdfModel({
  className,
  weekLabel,
  weekStart,
  columns,
  rows,
  entryAt,
  subjectName,
  teacherName,
  entryTimeLabel = null,
  periodLabel = null,
}) {
  return {
    title: `Timetable - ${className}`,
    subtitle: weekLabel,
    filename: timetablePdfFilename(className, weekStart),
    head: [
      [
        "Period",
        "Time",
        ...columns.map((column) =>
          column.isHoliday
            ? `${column.day} (${column.holidayName || "Holiday"})`
            : column.day
        ),
      ],
    ],
    body: rows.map((row) => {
      const resolvedPeriodNo =
        typeof periodLabel === "function" ? periodLabel(row.period_id) : null;
      return [
        `P${resolvedPeriodNo ?? row.period_no}`,
        row.period_time,
        ...columns.map((column) => {
          const entry = entryAt(row.period_id, column.day);
          const resolvedTime =
            entry && typeof entryTimeLabel === "function"
              ? entryTimeLabel(entry, row.period_id)
              : null;
          return cellLabel(entry, subjectName, teacherName, resolvedTime);
        }),
      ];
    }),
  };
}

export function timetablePdfFilename(className, weekStart) {
  const slug = String(className || "class")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return `timetable-${slug || "class"}-${weekStart || "week"}.pdf`;
}

export async function downloadTimetablePdf(model) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
  doc.setFontSize(16);
  doc.text(model.title, 40, 40);
  doc.setFontSize(10);
  doc.setTextColor(83, 106, 119);
  doc.text(model.subtitle, 40, 58);

  autoTable(doc, {
    head: model.head,
    body: model.body,
    startY: 74,
    margin: { left: 30, right: 30, bottom: 30 },
    styles: { fontSize: 8, cellPadding: 5, valign: "middle", overflow: "linebreak" },
    headStyles: { fillColor: [16, 72, 99], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [247, 250, 251] },
    columnStyles: { 0: { cellWidth: 46 }, 1: { cellWidth: 86 } },
  });

  doc.save(model.filename);
}
