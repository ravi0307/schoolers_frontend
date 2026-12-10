import { useEffect, useRef, useState } from "react";
import { LifeBuoy, Send } from "lucide-react";
import { useApi } from "../../hooks/useApi";
import * as supportApi from "../../api/support";
import { useToast } from "../../context/ToastContext";
import { apiErrorMessage } from "../../api/client";
import { Spinner, ErrorBanner, Pill } from "../ui/Primitives";
import DocumentUpload from "../ui/DocumentUpload";
import SideDrawer from "../ui/SideDrawer";
import SupportConversation from "./SupportConversation";
import SupportDetails from "./SupportDetails";
import SupportActivity from "./SupportActivity";
import { formatTicketTime, statusTone, MAX_REPLY_ATTACHMENTS, remainingAttachmentSlots } from "../../utils/support";
import styles from "./SupportTicketDrawer.module.css";

const TABS = [
  { id: "conversation", label: "Conversation" },
  { id: "details", label: "Details" },
  { id: "activity", label: "Activity" },
];

/**
 * The single ticket drawer: header, Conversation/Details/Activity tabs, and a
 * composer pinned to the bottom while the conversation is open.
 *
 * The listing behind the drawer is owned by the page, so switching tabs or
 * closing never touches it.
 */
export default function SupportTicketDrawer({
  ticketId,
  initialTab = "conversation",
  onClose,
  onChanged,
  onOpenStatus,
  onDirtyChange,
}) {
  const { data: ticket, loading, error, refetch } = useApi(
    () => supportApi.getTicket(ticketId),
    [ticketId],
  );
  const toast = useToast();
  const [tab, setTab] = useState(initialTab);
  const [reply, setReply] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [busy, setBusy] = useState(false);
  // Upload state lives here, not in DocumentUpload: the uploader unmounts when
  // the operator switches tabs, but a slow file must still hold the reply back.
  const pendingBatches = useRef(0);
  const [uploading, setUploading] = useState(false);
  // Files whose uploads are still in flight. Their slots are reserved so a
  // second batch started after a tab switch cannot push the combined payload
  // past the backend's attachment limit.
  const [reservedFiles, setReservedFiles] = useState(0);

  // A pending upload is unsaved work too: if the first file is still in flight
  // and there is no reply text yet, closing the drawer would silently abandon
  // it. Including `uploading` makes the existing discard prompt cover this.
  const dirty = Boolean(reply.trim()) || attachments.length > 0 || uploading;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  function handleUploadStateChange(active, count = 0) {
    pendingBatches.current = Math.max(
      0,
      pendingBatches.current + (active ? 1 : -1),
    );
    setUploading(pendingBatches.current > 0);
    setReservedFiles((current) =>
      Math.max(0, current + (active ? count : -count)),
    );
  }

  function handleUploadComplete(urls) {
    if (!urls?.length) return;
    // Append against the current draft, not the list this uploader saw when it
    // mounted, so batches completing out of order all survive.
    setAttachments((current) => [...current, ...urls]);
  }

  const submitBlocked = busy || uploading;

  const remainingSlots = remainingAttachmentSlots(attachments, reservedFiles);

  async function sendReply(event) {
    event.preventDefault();
    const body = reply.trim();
    if (!body || submitBlocked) return;
    if (attachments.length > MAX_REPLY_ATTACHMENTS) {
      // Never trim silently: the operator decides what to drop.
      toast(`A reply can carry at most ${MAX_REPLY_ATTACHMENTS} attachments. Remove some files first.`);
      return;
    }
    setBusy(true);
    try {
      await supportApi.addTicketMessage(ticketId, { body, attachments });
    } catch (err) {
      // The POST itself failed, so keep the draft and let the operator retry.
      toast(apiErrorMessage(err));
      setBusy(false);
      return;
    }
    // The reply is saved: clear the draft and refresh the queue independently
    // of the detail reload below.
    toast("Reply sent");
    setReply("");
    setAttachments([]);
    setBusy(false);
    onChanged?.();
    refetch().catch((err) => {
      toast(`Reply sent, but the conversation could not refresh: ${apiErrorMessage(err)}`);
    });
  }

  const statusPill = ticket ? (
    <button
      type="button"
      className={styles.statusButton}
      onClick={() => onOpenStatus?.(ticket.ticket_id)}
      aria-label={`Change status of ticket ${ticket.ticket_id} (currently ${ticket.status})`}
      title="Update status"
    >
      <Pill tone={statusTone(ticket.status)}>{ticket.status}</Pill>
    </button>
  ) : null;

  const footer = ticket && tab === "conversation" ? (
    <form className={styles.composer} onSubmit={sendReply}>
      <div className={styles.composerHead}>
        <label htmlFor="support-drawer-reply">Reply</label>
        <span className={styles.requiredHint}>Required</span>
      </div>
      <textarea
        id="support-drawer-reply"
        value={reply}
        onChange={(event) => setReply(event.target.value)}
        rows={3}
        placeholder="Type your reply…"
        disabled={busy}
      />
      <DocumentUpload
        label="Attach files"
        value={attachments}
        onChange={setAttachments}
        schoolId={ticket.school_id}
        onError={(message) => toast(message)}
        onUploadStateChange={handleUploadStateChange}
        onUploadComplete={handleUploadComplete}
        maxFiles={remainingSlots}
        hint={`Up to ${MAX_REPLY_ATTACHMENTS} attachments per reply.`}
        disabled={busy}
      />
      <div className={styles.composerActions}>
        <button
          className="btn primary"
          type="submit"
          disabled={submitBlocked || !reply.trim()}
          title={uploading ? "Waiting for uploads to finish" : undefined}
        >
          <Send size={15} aria-hidden="true" />
          {busy ? "Sending…" : uploading ? "Uploading…" : "Send Reply"}
        </button>
      </div>
    </form>
  ) : null;

  return (
    <SideDrawer
      title="Support Ticket"
      subtitle="Conversation, details and activity for this ticket."
      icon={<LifeBuoy size={18} aria-hidden="true" />}
      size="narrow"
      onClose={onClose}
      closeDisabled={busy}
      footer={footer}
    >
      {loading && <Spinner label="Loading ticket…" />}
      <ErrorBanner message={error} />

      {ticket && (
        <div className={styles.body}>
          <div className={styles.summary}>
            <div className={styles.summaryTop}>
              <h3 className={styles.subject}>{ticket.subject}</h3>
              {statusPill}
            </div>
            <p className={styles.meta}>
              {ticket.school_name || "Unknown school"} · #{ticket.ticket_id}
              {ticket.created_at ? ` · ${formatTicketTime(ticket.created_at)}` : ""}
            </p>
          </div>

          <div className={styles.tabs} role="tablist" aria-label="Ticket sections">
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                id={`support-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={tab === id}
                aria-controls={`support-panel-${id}`}
                className={`${styles.tab} ${tab === id ? styles.tabActive : ""}`}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <section
            id={`support-panel-${tab}`}
            role="tabpanel"
            aria-labelledby={`support-tab-${tab}`}
            className={styles.panel}
          >
            <div className={styles.sectionCard}>
              {tab === "conversation" && (
                <SupportConversation
                  ticket={ticket}
                  onError={(message) => toast(message)}
                />
              )}
              {tab === "details" && <SupportDetails ticket={ticket} />}
              {tab === "activity" && <SupportActivity ticketId={ticketId} />}
            </div>
          </section>
        </div>
      )}
    </SideDrawer>
  );
}
