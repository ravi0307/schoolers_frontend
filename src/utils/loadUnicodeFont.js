/**
 * Utility to load and register a Unicode font for jsPDF.
 * 
 * This enables proper rendering of CJK characters (Chinese, Japanese, Korean)
 * and other non-Latin scripts in PDF reports.
 */

const UNICODE_FONT_URL = "https://fonts.gstatic.com/s/notosanssc/v41/k3kCo84MPvpLmixcA63oeAL7Iqp5IZJF9bmaG9_FnYw.ttf";
const FONT_FAMILY = "NotoSansSC";
// Deadline for the optional font download (fetch + response body). If it
// stalls, the cached request is cleared so a later attempt can retry, and the
// in-progress PDF simply falls back to Helvetica.
const FONT_FETCH_TIMEOUT_MS = 8000;

let unicodeFontPromise = null;

/**
 * Fetches and returns a Unicode font as an ArrayBuffer.
 * Shares in-flight requests and caches successful results.
 *
 * @returns {Promise<ArrayBuffer>} The font data
 */
export async function fetchUnicodeFont() {
  if (!unicodeFontPromise) {
    unicodeFontPromise = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FONT_FETCH_TIMEOUT_MS);
      try {
        const response = await fetch(UNICODE_FONT_URL, { signal: controller.signal });
        if (!response.ok) {
          throw new Error(`Failed to fetch font: ${response.status}`);
        }
        return await response.arrayBuffer();
      } finally {
        clearTimeout(timer);
      }
    })().catch((error) => {
      unicodeFontPromise = null;
      throw error;
    });
  }
  return unicodeFontPromise;
}

/**
 * jsPDF publishes "addFont" errors through PubSub, which logs them instead of
 * rethrowing. A font can therefore appear in getFontList() even when its TTF
 * parser failed. Select the font and inspect its metadata before claiming it
 * is usable.
 */
function fontIsParsed(doc, style) {
  if (typeof doc.setFont !== "function" || typeof doc.getFont !== "function") return false;
  doc.setFont(FONT_FAMILY, style);
  const font = doc.getFont();
  return font?.fontName === FONT_FAMILY && Boolean(font.metadata?.Unicode?.widths);
}

/**
 * Registers a Unicode font with jsPDF doc instance.
 * Must be called before using the font for text rendering.
 *
 * @param {import('jspdf').jsPDF} doc - The jsPDF document instance
 * @param {ArrayBuffer} [fontBufferOverride] - optional font bytes, mainly for tests
 * @returns {Promise<boolean>} whether the Unicode font was parsed and is usable
 */
export async function registerUnicodeFont(doc, fontBufferOverride = null) {
  try {
    const fontBuffer = fontBufferOverride ?? await fetchUnicodeFont();
    const fontBase64 = arrayBufferToBase64(fontBuffer);
    const fontFile = `${FONT_FAMILY}.ttf`;
    const previousFont = typeof doc.getFont === "function" ? doc.getFont() : null;

    // Add font to virtual file system
    doc.addFileToVFS(fontFile, fontBase64);

    // Register both styles so bold table headers keep the same glyph coverage.
    doc.addFont(fontFile, FONT_FAMILY, "normal");
    doc.addFont(fontFile, FONT_FAMILY, "bold");

    const styles = typeof doc.getFontList === "function" ? doc.getFontList()[FONT_FAMILY] : null;
    const registered = Boolean(styles?.includes("normal") && styles?.includes("bold"));
    const parsed = registered && fontIsParsed(doc, "normal") && fontIsParsed(doc, "bold");

    if (previousFont?.fontName && typeof doc.setFont === "function") {
      doc.setFont(previousFont.fontName, previousFont.fontStyle);
    }
    return parsed;
  } catch (error) {
    // If font loading or parsing fails, callers fall back to Helvetica.
    console.warn("Font loading failed, using default Helvetica:", error);
    return false;
  }
}

/**
 * Converts an ArrayBuffer to a base64 string.
 * 
 * @param {ArrayBuffer} buffer
 * @returns {string}
 */
function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Returns the font family name to use for Unicode text.
 * After calling registerUnicodeFont, use this with doc.setFont().
 * 
 * @returns {string}
 */
export function getUnicodeFontFamily() {
  return FONT_FAMILY;
}