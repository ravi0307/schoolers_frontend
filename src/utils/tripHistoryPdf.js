/**
 * Parent Transport History PDF export.
 *
 * The PDF is built from the exact filtered trip list shown on screen, so the
 * selected child, academic year, date range and active filters are respected.
 * jspdf is imported lazily to keep it out of the initial parent bundle.
 */
import {
  boardingOutcome,
  csvRowsForTrips,
  dropOutcome,
  formatClock,
  outcomeLocation,
  scheduledEndValue,
  scheduledStartValue,
  tripDateIso,
  tripExportName,
  tripStatusMeta,
} from "./parentTripHistory.js";
import { getUnicodeFontFamily, registerUnicodeFont } from "./loadUnicodeFont.js";

export function buildTripHistoryPdfModel({
  trips = [],
  child,
  periodLabel = "",
  yearLabel = "",
  generatedAt = new Date().toISOString(),
} = {}) {
  const rows = csvRowsForTrips(trips);
  const name = child?.name || "Your child";
  return {
    title: `Transport History - ${name}`,
    subtitle: [periodLabel, yearLabel, `Generated ${generatedAt}`].filter(Boolean).join(" · "),
    filename: `${tripExportName(child, {}, generatedAt ? new Date(generatedAt) : new Date())}.pdf`,
    head: rows[0],
    body: rows.slice(1).map((row) => row.map((cell) => (cell === "" ? "—" : String(cell)))),
  };
}

export function tripHistoryPdfFilename(child, generatedAt = new Date()) {
  return `${tripExportName(child, {}, generatedAt)}.pdf`;
}

export async function downloadTripHistoryPdf(model, createDoc = null) {
  if (!model) return false;
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = createDoc
    ? createDoc()
    : new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
  const unicodeReady = await registerUnicodeFont(doc);
  const font = unicodeReady ? getUnicodeFontFamily() : "helvetica";
  doc.setFont(font, "normal");
  doc.setFontSize(16);
  doc.text(model.title, 40, 40);
  if (model.subtitle) {
    doc.setFontSize(10);
    doc.setTextColor(83, 106, 119);
    doc.text(model.subtitle, 40, 58);
  }
  autoTable(doc, {
    head: [model.head],
    body: model.body,
    startY: model.subtitle ? 74 : 60,
    margin: { left: 30, right: 30, bottom: 30 },
    styles: { font, fontStyle: "normal", fontSize: 7, cellPadding: 4, valign: "middle", overflow: "linebreak" },
    headStyles: { fillColor: [16, 72, 99], textColor: 255, fontStyle: "bold" },
    bodyStyles: { font, fontStyle: "normal" },
    alternateRowStyles: { fillColor: [247, 250, 251] },
  });
  doc.save(model.filename);
  return true;
}

export function tripHistoryPdfDetailLines(trip) {
  const boarding = boardingOutcome(trip);
  const drop = dropOutcome(trip);
  return [
    `Journey: ${tripDateIso(trip) || "—"} · ${tripStatusMeta(trip.status).label}`,
    `Scheduled: ${formatClock(scheduledStartValue(trip))} – ${formatClock(scheduledEndValue(trip))}`,
    `Pickup: ${outcomeLocation(trip, "pickup") || "Not recorded"} · ${boarding || "Not recorded"}`,
    `Drop: ${outcomeLocation(trip, "drop") || "Not recorded"} · ${drop || "Not recorded"}`,
  ];
}
