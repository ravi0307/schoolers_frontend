export function isValidPhone(value) {
  if (!value) return true;
  const digits = value.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

export function isValidEmail(value) {
  if (!value) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function isValidAadhaar(value) {
  if (!value) return true;
  const digits = value.replace(/\D/g, "");
  return digits.length === 12;
}

// Indian postal PIN code: exactly 6 digits, first digit 1-9 (no leading 0).
export function isValidPincode(value) {
  if (!value) return true;
  return /^[1-9][0-9]{5}$/.test(value.trim());
}

// A date string (YYYY-MM-DD) that is not in the future. Empty passes.
export function isNotFutureDate(value) {
  if (!value) return true;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date <= today;
}
