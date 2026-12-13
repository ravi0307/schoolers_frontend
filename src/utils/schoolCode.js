// School codes are short human-readable identifiers: the name's initials
// (padded to at least three characters) plus a random suffix that keeps new
// schools apart even when their names match.
const CODE_SUFFIX_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomCodeSuffix(length = 4) {
  let suffix = "";
  for (let index = 0; index < length; index += 1) {
    suffix += CODE_SUFFIX_ALPHABET[Math.floor(Math.random() * CODE_SUFFIX_ALPHABET.length)];
  }
  return suffix;
}

// School names are often written in Devanagari. Codes stay ASCII, so
// transliterate the name before deriving initials instead of falling back to
// the generic SCH prefix.
const NUKTA = "\u093C";
const DEVANAGARI_LATIN = {
  "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ऋ": "ri",
  "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au",
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n",
  "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
  "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
  "य": "y", "र": "r", "ल": "l", "व": "v", "ळ": "l",
  "श": "sh", "ष": "sh", "स": "s", "ह": "h",
  "ा": "a", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri",
  "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
  "ं": "n", "ँ": "n", "ः": "h", "्": "",
  "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
  "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
  "।": " ", "॥": " ",
};

// Nukta letters normalize to a base letter plus U+093C, so they need a
// two-code-point lookup (ज़ -> z, फ़ -> f) to keep equivalent spellings equal.
const DEVANAGARI_NUKTA_LATIN = {
  [`क${NUKTA}`]: "q",
  [`ख${NUKTA}`]: "kh",
  [`ग${NUKTA}`]: "g",
  [`ज${NUKTA}`]: "z",
  [`ड${NUKTA}`]: "r",
  [`ढ${NUKTA}`]: "rh",
  [`फ${NUKTA}`]: "f",
  [`य${NUKTA}`]: "y",
};

export function transliterateName(name) {
  const chars = Array.from(String(name).normalize("NFD"));
  let result = "";
  for (let index = 0; index < chars.length; index += 1) {
    const char = chars[index];
    const pair = char + chars[index + 1];
    if (chars[index + 1] === NUKTA && pair in DEVANAGARI_NUKTA_LATIN) {
      result += DEVANAGARI_NUKTA_LATIN[pair];
      index += 1;
      continue;
    }
    if (char in DEVANAGARI_LATIN) {
      result += DEVANAGARI_LATIN[char];
      continue;
    }
    const code = char.codePointAt(0);
    if (code === 0x093c) continue; // stray nukta
    // NFD leaves combining marks behind for accented Latin letters. If they
    // survive, schoolCodeBase turns them into spaces and splits the word, so
    // "École Nationale" would become ECN instead of EN.
    if (code >= 0x0300 && code <= 0x036f) continue;
    result += code >= 0x0900 && code <= 0x097f ? "" : char;
  }
  return result;
}

export function schoolCodeBase(name) {
  const words = transliterateName(name)
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "SCH";

  let base = words.map((word) => word[0]).join("");
  if (base.length < 3) base = words.join("").slice(0, 3);
  return base.slice(0, 6) || "SCH";
}

export function isDuplicateCodeError(err) {
  const status = err?.response?.status;
  if (status !== 400 && status !== 409) return false;
  const message = String(err?.response?.data?.detail || err?.message || "").toLowerCase();
  const mentionsCode = message.includes("code");
  const duplicateHint = ["duplicate", "already", "exist", "unique", "taken"]
    .some((word) => message.includes(word));
  if (mentionsCode) return duplicateHint;
  // The API currently reports a school-code unique violation as a generic
  // "Database constraint violation" 409, so treat that as retryable. Anything
  // else keeps surfacing after the retry budget instead of being swallowed.
  return status === 409 && message.includes("constraint");
}

export function buildSchoolCode(name, seed, existingCodes) {
  const base = schoolCodeBase(name);
  const taken = new Set((existingCodes || []).map((code) => String(code).toUpperCase()));
  let candidate = `${base}-${seed}`;
  let counter = 2;
  while (taken.has(candidate)) {
    candidate = `${base}-${seed}${counter}`;
    counter += 1;
  }
  return candidate.slice(0, 20);
}
