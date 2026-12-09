import { useState } from "react";
import { Download, FileText, Image as ImageIcon, Loader2 } from "lucide-react";
import { fetchTicketAttachment } from "../../api/support";
import { apiErrorMessage } from "../../api/client";
import styles from "./SupportAttachment.module.css";

function filenameFrom(url) {
  const name = String(url || "").split("/").pop();
  return name || "Attachment";
}

function isImage(url) {
  return /\.(jpe?g|png|gif|webp)$/i.test(String(url || ""));
}

/**
 * One ticket attachment as a compact card.
 *
 * The URL is an authenticated support route, so it is fetched as a Blob and
 * handed to the browser as an object URL rather than opened as a bare link.
 */
export default function SupportAttachment({ url, onError }) {
  const [busy, setBusy] = useState(false);
  const name = filenameFrom(url);
  const Icon = isImage(url) ? ImageIcon : FileText;

  async function download() {
    if (busy) return;
    setBusy(true);
    try {
      // Always fetch and save the bytes; never navigate to the link. A
      // same-origin SVG served by the backend must not run script here.
      const blob = await fetchTicketAttachment(url);
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      onError?.(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.attachment}>
      <span className={styles.icon} aria-hidden="true">
        <Icon size={16} />
      </span>
      <span className={styles.name} title={name}>{name}</span>
      <button
        type="button"
        className={styles.download}
        onClick={download}
        disabled={busy}
        aria-label={`Download ${name}`}
        title="Download"
      >
        {busy ? <Loader2 size={15} className={styles.spin} aria-hidden="true" /> : <Download size={15} aria-hidden="true" />}
      </button>
    </div>
  );
}
