/**
 * Utility to load and register a Unicode font for jsPDF.
 * 
 * This enables proper rendering of CJK characters (Chinese, Japanese, Korean)
 * and other non-Latin scripts in PDF reports.
 */

const UNICODE_FONT_URL = "https://fonts.gstatic.com/s/notosanssc/v41/k3kCo84MPvpLmixcA63oeAL7Iqp5IZJF9bmaG9_FnYw.ttf";
const FONT_FAMILY = "NotoSansSC";

let unicodeFontPromise = null;

/**
 * Fetches and returns a Unicode font as an ArrayBuffer.
 * Shares in-flight requests and caches successful results.
 * 
 * @returns {Promise<ArrayBuffer>} The font data
 */
export async function fetchUnicodeFont() {
  if (!unicodeFontPromise) {
    unicodeFontPromise = fetch(UNICODE_FONT_URL)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Failed to fetch font: ${response.status}`);
        }
        return response.arrayBuffer();
      })
      .catch((error) => {
        unicodeFontPromise = null;
        throw error;
      });
  }
  return unicodeFontPromise;
}

/**
 * Registers a Unicode font with jsPDF doc instance.
 * Must be called before using the font for text rendering.
 * 
 * @param {import('jspdf').jsPDF} doc - The jsPDF document instance
 * @returns {Promise<boolean>} whether the Unicode font was registered
 */
export async function registerUnicodeFont(doc) {
  try {
    const fontBuffer = await fetchUnicodeFont();
    const fontBase64 = arrayBufferToBase64(fontBuffer);

    // Add font to virtual file system
    doc.addFileToVFS(`${FONT_FAMILY}.ttf`, fontBase64);

    // Register both styles so bold table headers keep the same glyph coverage.
    doc.addFont(`${FONT_FAMILY}.ttf`, FONT_FAMILY, "normal");
    doc.addFont(`${FONT_FAMILY}.ttf`, FONT_FAMILY, "bold");

    return true;
  } catch (error) {
    // If font loading fails, callers fall back to Helvetica.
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