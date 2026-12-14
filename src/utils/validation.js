export function isValidPhone(value) {
  if (!value) return true;
  const digits = value.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

export function isValidEmail(value) {
  if (!value) return true;
  const trimmed = value.trim();
  // Reject invalid characters like commas, semicolons, and multiple @ signs
  if (/[,\s;]/.test(trimmed) || (trimmed.match(/@/g) || []).length !== 1) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

// Aadhaar: 12 digits, with optional spaces or hyphens as separators
// (e.g. "XXXX XXXX XXXX"). Any other character (letters, etc.) fails, so the
// value that the form submits can be normalized to a clean 12-digit string.
export function isValidAadhaar(value) {
  if (!value) return true;
  const trimmed = value.trim();
  if (!/^[\d\s-]+$/.test(trimmed)) return false;
  return trimmed.replace(/[\s-]/g, "").length === 12;
}

// Strip the separators permitted by isValidAadhaar and return the bare
// 12-digit value for submission.
export function normalizeAadhaar(value) {
  return (value || "").replace(/[\s-]/g, "").trim();
}

// Indian postal PIN code: exactly 6 digits, first digit 1-9 (no leading 0).
export function isValidPincode(value) {
  if (!value) return true;
  return /^[1-9][0-9]{5}$/.test(value.trim());
}

// A date string (YYYY-MM-DD) that is not in the future. Empty passes.
// Parsed with local numeric year/month/day: `new Date("YYYY-MM-DD")` reads
// UTC midnight, which in time zones ahead of UTC makes today's own date
// compare as tomorrow and fail the future check.
export function isNotFutureDate(value) {
  if (!value) return true;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  // Reject values the calendar rolled over (e.g. 2026-02-31).
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return false;
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date <= today;
}
