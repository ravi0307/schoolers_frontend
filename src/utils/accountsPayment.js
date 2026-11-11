/**
 * Validation for one recorded payment.
 *
 * The service accepts any float >= 0, because it predates this screen and
 * other callers rely on that contract. The admin dialog deliberately asks for
 * more: money is positive, has at most two decimals, and is dated. These rules
 * live here so they can be exercised without a browser.
 *
 * The service stores one amount per person per month. Saving over an existing
 * entry is therefore a correction, not a second payment; the dialog says so
 * before it saves, and this module only decides whether the payload is usable.
 */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const AMOUNT = /^\d+(\.\d{1,2})?$/;

/** The local calendar date as YYYY-MM-DD. */
export function todayIso(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** True for a real YYYY-MM-DD date (rejects 2026-02-30). */
export function isValidIsoDate(value) {
  if (!ISO_DATE.test(String(value || ""))) return false;
  const [year, month, day] = String(value).split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year
    && date.getMonth() === month - 1
    && date.getDate() === day;
}

/** Rupees that fit the service's Numeric(12,2) column. */
export const MAX_PAYMENT = 9999999999.99;

/**
 * Why the payment cannot be saved, or null when it can.
 *
 * Order matters for the message: an empty amount and an empty date are both
 * missing, but the amount is what the admin came to type, so it is named
 * first. The date is checked against `today` supplied by the caller, which
 * keeps the rule testable and avoids a midnight race in a render.
 */
export function paymentProblem({ month, amount, paidOn, today = todayIso() }) {
  if (!month) return "Choose the month this payment belongs to.";

  const raw = String(amount ?? "").trim();
  if (!raw) return "Enter the amount paid.";
  if (!AMOUNT.test(raw)) {
    return "Enter a positive amount with at most two decimal places.";
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    return "The amount must be greater than zero.";
  }
  if (value > MAX_PAYMENT) {
    return "That amount is too large to record.";
  }

  if (!paidOn) return "Choose the date the payment was made.";
  if (!isValidIsoDate(paidOn)) return "Enter a valid payment date.";
  if (paidOn > today) return "The payment date cannot be in the future.";

  return null;
}
