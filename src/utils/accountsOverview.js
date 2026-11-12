/**
 * Derived figures for the Accounts dashboard.
 *
 * The accounts service stores one recorded amount per person per month. It
 * does not store an expected salary, an expected fee, a payment method or a
 * receipt. So everything here is a statement about *recorded* money: what was
 * entered, when, by month, and how many person-months have no entry at all.
 *
 * Nothing in this file estimates an outstanding balance. Adding an expected
 * amount on the client would produce a number the school cannot reconcile,
 * which is worse than an honest gap count. Money is summed in paise so a list
 * of 12 two-decimal amounts cannot drift by a rupee the way float addition can.
 */

import { formatDay } from "./studentReport.js";
import { monthLabel } from "./staffReport.js";
import { todayIso } from "./accountsPayment.js";
import { csvMoney } from "./csv.js";

const MONTHS_SHORT = {
  "01": "Jan", "02": "Feb", "03": "Mar", "04": "Apr",
  "05": "May", "06": "Jun", "07": "Jul", "08": "Aug",
  "09": "Sep", "10": "Oct", "11": "Nov", "12": "Dec",
};

/** Whole paise for a currency value. Unknown values are nothing, not NaN. */
export function amountPaise(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 100) : 0;
}

/** Rupees from whole paise. */
export function fromPaise(paise) {
  return Math.round(Number(paise) || 0) / 100;
}

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

// Paise-aware output: ₹1,20,000 keeps no decimals, while an amount that
// really carries paise renders both of them (₹10,05,547.50) instead of the
// half-finished ₹10,05,547.5 the single formatter produced.
const currencyExact = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const count = new Intl.NumberFormat("en-IN");

/** `₹1,20,000` — the page's one money formatter. */
export function formatCurrency(value) {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  const hasPaise = Math.round(number * 100) % 100 !== 0;
  return (hasPaise ? currencyExact : currency).format(number);
}

/** A plain count with Indian grouping. */
export function formatCount(value) {
  const number = Number(value);
  return Number.isFinite(number) ? count.format(number) : "0";
}

/** 'Sep 2026' for a 'YYYY-MM' value. */
export function shortMonth(month) {
  const match = /^\d{4}-(\d{2})$/.exec(String(month || ""));
  return match ? MONTHS_SHORT[match[1]] || match[1] : String(month || "");
}

/** A formatted payment date, never the raw ISO string. */
export function paidOnLabel(value) {
  return value ? formatDay(value) : "";
}

/** One recorded entry for a month, or null when nothing was recorded. */
export function entryForMonth(row, month) {
  const amount = row?.amounts?.[month];
  if (amount === null || amount === undefined) return null;
  return {
    amount: Number(amount),
    paidOn: row?.paid_on?.[month] || "",
    note: row?.notes?.[month] || "",
  };
}

/** A row's recorded entries in the window, newest month first. */
export function recordedEntries(row, months) {
  return (months || [])
    .map((month) => {
      const entry = entryForMonth(row, month);
      return entry ? { month, ...entry } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.month.localeCompare(a.month));
}

/** The row's recorded total across the visible window. */
export function recordedTotal(row, months) {
  return fromPaise(
    (months || []).reduce(
      (total, month) => total + amountPaise(row?.amounts?.[month]),
      0,
    ),
  );
}

/** "Recorded" or "Not recorded" for one person-month. */
export function statusForRow(row, month) {
  return entryForMonth(row, month) ? "recorded" : "unrecorded";
}

/** The badge text and tone for a person-month. */
export function statusLabel(status) {
  return status === "recorded" ? "Recorded" : "Not recorded";
}

/**
 * Window-wide facts for one sheet.
 *
 * `total` prefers the server's own total because it counts every payment the
 * school recorded, including one that may belong to a person no longer active
 * and therefore absent from `rows`. The series below are built from `rows`,
 * because that is what the page can show person by person.
 */
export function sheetStats(sheet) {
  const months = sheet?.months || [];
  const rows = sheet?.rows || [];
  let recorded = 0;
  for (const row of rows) {
    for (const month of months) {
      if (entryForMonth(row, month)) recorded += 1;
    }
  }
  const personMonths = rows.length * months.length;
  const serverTotal = sheet?.total_collected ?? sheet?.total_paid;
  return {
    months,
    people: rows.length,
    monthCount: months.length,
    personMonths,
    payments: recorded,
    recordedPersonMonths: recorded,
    unrecordedPersonMonths: personMonths - recorded,
    peopleWithGaps: rows.filter((row) =>
      months.some((month) => !entryForMonth(row, month))
    ).length,
    total: serverTotal === undefined || serverTotal === null
      ? fromPaise(rows.reduce(
        (total, row) => total + (recordedTotal(row, months) * 100),
        0,
      ))
      : Number(serverTotal),
  };
}

/** Recorded money per month, plus how many payments make it up. */
export function monthSeries(sheet) {
  const months = sheet?.months || [];
  const rows = sheet?.rows || [];
  return months.map((month) => {
    let paise = 0;
    let payments = 0;
    for (const row of rows) {
      const entry = entryForMonth(row, month);
      if (!entry) continue;
      paise += amountPaise(entry.amount);
      payments += 1;
    }
    return {
      month,
      label: monthLabel(month),
      short: shortMonth(month),
      amount: fromPaise(paise),
      payments,
    };
  });
}

/** One month's recorded money and how many people have an entry. */
export function monthStats(sheet, month) {
  const rows = sheet?.rows || [];
  let paise = 0;
  let recorded = 0;
  for (const row of rows) {
    const entry = entryForMonth(row, month);
    if (!entry) continue;
    paise += amountPaise(entry.amount);
    recorded += 1;
  }
  return {
    month,
    total: fromPaise(paise),
    recorded,
    unrecorded: rows.length - recorded,
    people: rows.length,
  };
}

/**
 * Group recorded money by a row field (class name, staff role).
 *
 * A person is counted once even when they have no entry at all, so the group's
 * headcount still adds up to the roster; `payments` is what carries the money.
 */
export function breakdownBy(sheet, key, fallback, otherLabel) {
  const months = sheet?.months || [];
  const rows = sheet?.rows || [];
  const groups = new Map();

  for (const row of rows) {
    const label = String(row?.[key] || fallback);
    if (!groups.has(label)) {
      groups.set(label, { label, people: 0, payments: 0, paise: 0 });
    }
    const group = groups.get(label);
    group.people += 1;
    for (const month of months) {
      const entry = entryForMonth(row, month);
      if (!entry) continue;
      group.payments += 1;
      group.paise += amountPaise(entry.amount);
    }
  }

  const items = [...groups.values()]
    .map(({ label, people, payments, paise }) => ({
      label,
      people,
      payments,
      total: fromPaise(paise),
      paise,
    }))
    .sort((a, b) => b.paise - a.paise || a.label.localeCompare(b.label));

  return topBreakdown(
    items.map(({ paise: _, ...item }) => item),
    6,
    otherLabel,
  );
}

/** Top `limit` groups, with the rest folded into one honest "Other" row. */
export function topBreakdown(items, limit = 6, otherLabel = "Other") {
  const list = (items || []).filter((item) => item.payments > 0);
  if (list.length <= limit) return list;
  const head = list.slice(0, limit);
  const rest = list.slice(limit);
  return [
    ...head,
    {
      label: otherLabel,
      people: rest.reduce((total, item) => total + item.people, 0),
      payments: rest.reduce((total, item) => total + item.payments, 0),
      total: fromPaise(
        rest.reduce((total, item) => total + amountPaise(item.total), 0),
      ),
      isOther: true,
    },
  ];
}

/** The newest recorded payments across both sheets, for the overview. */
export function recentTransactions(salarySheet, feeSheet, limit = 8) {
  const events = [];

  function collect(sheet, kind, idKey, nameKey, metaKey) {
    const months = sheet?.months || [];
    for (const row of sheet?.rows || []) {
      for (const month of months) {
        const entry = entryForMonth(row, month);
        if (!entry) continue;
        events.push({
          key: `${kind}-${row[idKey]}-${month}`,
          kind,
          id: row[idKey],
          person: row[nameKey],
          meta: row[metaKey] || "",
          month,
          amount: entry.amount,
          paidOn: entry.paidOn,
          note: entry.note,
          sortKey: entry.paidOn || `${month}-01`,
        });
      }
    }
  }

  collect(salarySheet, "salary", "staff_id", "staff_name", "designation");
  collect(feeSheet, "fee", "student_id", "student_name", "class_name");

  events.sort((a, b) =>
    b.sortKey.localeCompare(a.sortKey)
    || b.month.localeCompare(a.month)
    || String(a.person).localeCompare(String(b.person))
  );

  return events.slice(0, limit);
}

/** CSV rows for the recent transactions table. */
export function buildTransactionsCsv(salarySheet, feeSheet, limit = 50) {
  const events = recentTransactions(salarySheet, feeSheet, limit);
  return {
    filename: "accounts-transactions.csv",
    rows: [
      ["Recent transactions"],
      ["Date", "Type", "Person", "Period", "Amount", "Remarks"],
      ...events.map((item) => [
        item.paidOn,
        item.kind === "salary" ? "Salary" : "Fee",
        item.person,
        monthLabel(item.month),
        csvMoney(item.amount),
        item.note,
      ]),
    ],
  };
}

/** Distinct, non-empty values of a row field, sorted for a filter menu. */
export function uniqueValues(sheet, key) {
  return [...new Set(
    (sheet?.rows || []).map((row) => row?.[key]).filter(Boolean),
  )].sort((a, b) => String(a).localeCompare(String(b)));
}

function matches(needle, values) {
  if (!needle) return true;
  return values.some((value) =>
    String(value ?? "").toLowerCase().includes(needle)
  );
}

/**
 * Payroll rows for the current search, role, status and month.
 *
 * Search covers the staff id as well as the name: a school office works from a
 * list on paper, and the id is what is written on it.
 */
export function filterPayrollRows(sheet, filters = {}) {
  const needle = String(filters.query || "").trim().toLowerCase();
  const month = filters.month || (sheet?.months || [])[sheet?.months?.length - 1];
  return (sheet?.rows || [])
    .filter((row) => {
      if (filters.role && filters.role !== "all" && row.designation !== filters.role) {
        return false;
      }
      const status = statusForRow(row, month);
      if (filters.status === "recorded" && status !== "recorded") return false;
      if (filters.status === "unrecorded" && status !== "unrecorded") return false;
      return matches(needle, [row.staff_name, row.staff_id, row.designation]);
    })
    .sort((a, b) => String(a.staff_name).localeCompare(String(b.staff_name)));
}

/** Fee rows for the current search, class, status and month. */
export function filterFeeRows(sheet, filters = {}) {
  const needle = String(filters.query || "").trim().toLowerCase();
  const month = filters.month || (sheet?.months || [])[sheet?.months?.length - 1];
  return (sheet?.rows || [])
    .filter((row) => {
      if (
        filters.className
        && filters.className !== "all"
        && (row.class_name || "") !== filters.className
      ) {
        return false;
      }
      const status = statusForRow(row, month);
      if (filters.status === "recorded" && status !== "recorded") return false;
      if (filters.status === "unrecorded" && status !== "unrecorded") return false;
      return matches(needle, [
        row.student_name,
        row.student_id,
        row.admission_no,
        row.class_name,
      ]);
    })
    .sort((a, b) => String(a.student_name).localeCompare(String(b.student_name)));
}

/** Whether a filter is narrowing the view, for the Clear action. */
export function hasActiveFilters(filters = {}) {
  return Boolean(
    String(filters.query || "").trim()
    || (filters.role && filters.role !== "all")
    || (filters.className && filters.className !== "all")
    || (filters.status && filters.status !== "all"),
  );
}

/** "Dec 2025 – Nov 2026" for the requested window. */
export function formatRange(months) {
  if (!months?.length) return "";
  if (months.length === 1) return monthLabel(months[0]);
  return `${monthLabel(months[0])} – ${monthLabel(months[months.length - 1])}`;
}

/** The CSV rows for the payroll view on screen. */
export function buildPayrollCsv(rows, months, month) {
  const body = [
    ["Staff ID", "Staff", "Role", "Month", "Recorded amount", "Paid on", "Remarks", "Status", "Period total"],
    ...(rows || []).map((row) => {
      const entry = entryForMonth(row, month);
      return [
        row.staff_id,
        row.staff_name,
        row.designation || "",
        monthLabel(month),
        csvMoney(entry?.amount),
        entry?.paidOn || "",
        entry?.note || "",
        statusLabel(statusForRow(row, month)),
        csvMoney(recordedTotal(row, months)),
      ];
    }),
  ];
  return { filename: `payroll-${month}.csv`, rows: body };
}

/** The CSV rows for the student fee view on screen. */
export function buildFeeCsv(rows, months, month) {
  const body = [
    [
      "Admission number",
      "Student ID",
      "Student",
      "Class",
      "Month",
      "Recorded amount",
      "Paid on",
      "Remarks",
      "Status",
      "Period total",
    ],
    ...(rows || []).map((row) => {
      const entry = entryForMonth(row, month);
      return [
        row.admission_no || "",
        row.student_id,
        row.student_name,
        row.class_name || "",
        monthLabel(month),
        csvMoney(entry?.amount),
        entry?.paidOn || "",
        entry?.note || "",
        statusLabel(statusForRow(row, month)),
        csvMoney(recordedTotal(row, months)),
      ];
    }),
  ];
  return { filename: `student-fees-${month}.csv`, rows: body };
}

/**
 * The overview workbook as one CSV.
 *
 * It is a report, not a dump: the summary, the trend, the two breakdowns and
 * the recent transactions that are on screen, in that order. Every currency
 * cell is a raw number so the school can total the column in a spreadsheet.
 */
export function buildOverviewCsv({
  salarySheet,
  feeSheet,
  months,
  range,
  generated = todayIso(),
}) {
  const salaryStats = sheetStats(salarySheet);
  const feeStats = sheetStats(feeSheet);
  const feeSeries = monthSeries(feeSheet);
  const salarySeries = monthSeries(salarySheet);
  const feeByMonth = new Map(feeSeries.map((item) => [item.month, item]));
  const salaryByMonth = new Map(salarySeries.map((item) => [item.month, item]));
  const month = months?.[months.length - 1] || "";
  const salaryMonth = monthStats(salarySheet, month);
  const feeMonth = monthStats(feeSheet, month);
  const transactions = recentTransactions(salarySheet, feeSheet, 50);

  return {
    filename: "accounts-overview.csv",
    rows: [
      ["Accounts report"],
      ["Period", range],
      ["Generated", generated],
      [],
      ["Summary"],
      ["Metric", "Value", "Note"],
      ["Fee collection", csvMoney(feeStats.total), `${feeStats.payments} recorded payments`],
      ["Unrecorded student months", feeStats.unrecordedPersonMonths, `${feeStats.peopleWithGaps} of ${feeStats.people} students have a gap`],
      ["Staff payroll", csvMoney(salaryStats.total), `${salaryStats.payments} recorded payments`],
      ["Unrecorded staff months", salaryStats.unrecordedPersonMonths, `${salaryStats.people} staff`],
      ["Fees recorded in " + monthLabel(month), csvMoney(feeMonth.total), `${feeMonth.recorded} of ${feeMonth.people} students`],
      ["Salaries recorded in " + monthLabel(month), csvMoney(salaryMonth.total), `${salaryMonth.recorded} of ${salaryMonth.people} staff`],
      [],
      ["Monthly trend"],
      ["Month", "Fee collection", "Payroll"],
      ...(months || []).map((item) => [
        monthLabel(item),
        csvMoney(feeByMonth.get(item)?.amount),
        csvMoney(salaryByMonth.get(item)?.amount),
      ]),
      [],
      ["Fee collection by class"],
      ["Class", "Students", "Payments", "Collected"],
      ...breakdownBy(feeSheet, "class_name", "No class assigned", "Other classes")
        .map((item) => [item.label, item.people, item.payments, csvMoney(item.total)]),
      [],
      ["Payroll by role"],
      ["Role", "Staff", "Payments", "Recorded"],
      ...breakdownBy(salarySheet, "designation", "Role not set", "Other roles")
        .map((item) => [item.label, item.people, item.payments, csvMoney(item.total)]),
      [],
      ["Recent transactions"],
      ["Date", "Type", "Person", "Period", "Amount", "Remarks"],
      ...transactions.map((item) => [
        item.paidOn,
        item.kind === "salary" ? "Salary" : "Fee",
        item.person,
        monthLabel(item.month),
        csvMoney(item.amount),
        item.note,
      ]),
    ],
  };
}

/**
 * A short money label for a chart axis: ₹0, ₹5L, ₹1.2Cr.
 *
 * Axis ticks are read at a glance, so they use the Indian short scale rather
 * than a fully grouped number that would collide with its neighbours.
 */
export function compactCurrency(value) {
  const number = Number(value) || 0;
  const abs = Math.abs(number);
  const symbol = "\u20b9";
  const trim = (part) => {
    const rounded = part >= 10 ? Math.round(part) : Number(part.toFixed(1));
    return String(rounded);
  };
  if (abs >= 1e7) return `${symbol}${trim(number / 1e7)}Cr`;
  if (abs >= 1e5) return `${symbol}${trim(number / 1e5)}L`;
  if (abs >= 1e3) return `${symbol}${trim(number / 1e3)}K`;
  return `${symbol}${Math.round(number)}`;
}

/**
 * How many students are recorded in every month, some months, or none.
 *
 * This is a statement about the record, not about money owed: the service has
 * no expected fee, so "paid", "partial" and "unpaid" cannot be told apart. The
 * three groups are honest and still answer the question a school office asks:
 * who has no entry at all?
 */
export function coverageStats(sheet) {
  const months = sheet?.months || [];
  const rows = sheet?.rows || [];
  let fully = 0;
  let none = 0;
  for (const row of rows) {
    const recorded = months.filter((month) => entryForMonth(row, month)).length;
    if (recorded === 0) none += 1;
    else if (recorded === months.length) fully += 1;
  }
  const total = rows.length;
  return { total, fully, partial: total - fully - none, none };
}
