/**
 * Look up a metadata record without accepting inherited Object keys such as
 * "constructor" or "toString" from untrusted backend values.
 */
export function lookupOwnMeta(record, key, fallback) {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : fallback;
}
