/**
 * Export the parent's Transport History as a real PDF.
 *
 * The PDF mirrors the filtered on-screen records: one row per trip, with the
 * scheduled and actual times, both child outcomes and the journey status.
 * `jspdf` and `jspdf-autotable` are imported lazily so they only load when a
 * parent actually clicks Export PDF.
 */

export function tripHistoryPdfFilename(studentName, periodLabel) {
  const slug = String(studentName || "student")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const period = String(periodLabel || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return `transport-history-${slug || "student"}${period ? `-${period}` : ""}.pdf`;
}

export function buildTripHistoryPdfModel({
  rows = [],
  studentName,
  periodLabel,
  generatedAt,
} = {}) {
  const subtitle = [studentName, periodLabel, generatedAt].filter(Boolean).join(" · ");
  return {
    title: "Transport History",
    subtitle,
    filename: tripHistoryPdfFilename(studentName, periodLabel),
    head: [[
      "Date",
      "Type",
      "Route",
      "Vehicle",
      "Driver",
      "Scheduled",
      "Actual",
      "Pickup",
      "Drop",
      "Status",
    ]],
    body: (Array.isArray(rows) ? rows : []).map((row) => [
      row.dateLabel || "—",
      row.typeLabel || "—",
      row.routeLabel || "—",
      row.vehicleLabel || "—",
      row.driverLabel || "—",
      row.scheduledLabel || "—",
      row.actualLabel || "—",
      row.pickupLabel || "—",
      row.dropLabel || "—",
      row.statusLabel || "—",
    ]),
  };
}

export async function downloadTripHistoryPdf(model) {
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
