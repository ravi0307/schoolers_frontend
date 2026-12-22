import { useState } from "react";
import { LifeBuoy, Send } from "lucide-react";
import { useApi } from "../../hooks/useApi";
import * as supportApi from "../../api/support";
import { apiErrorMessage } from "../../api/client";
import { useToast } from "../../context/ToastContext";
import RightDrawer from "../ui/RightDrawer";
import Button from "../ui/Button";
import Badge from "../ui/Badge";
import DocumentUpload from "../ui/DocumentUpload";
import { ErrorBanner, Spinner } from "../ui/Primitives";
import SupportConversation from "./SupportConversation";
import {
  MAX_MESSAGE_ATTACHMENTS,
  formatTicketTime,
  remainingAttachmentSlots,
  statusBadgeVariant,
} from "../../utils/support";
import styles from "./SupportDrawers.module.css";

/** View a ticket's conversation and reply from the shared right drawer. */
export default function SupportTicketDrawer({ ticketId, schoolId, onClose, onChanged }) {
  const { data: ticket, loading, error, refetch } = useApi(
    () => supportApi.getTicket(ticketId),
    [ticketId],
  );
  const toast = useToast();
  const [reply, setReply] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const remainingSlots = remainingAttachmentSlots(attachments);
  const dirty = Boolean(reply.trim() || attachments.length);

  async function sendReply(event) {
    event.preventDefault();
    const body = reply.trim();
    if (!body || busy || uploading) return;
    if (attachments.length > MAX_MESSAGE_ATTACHMENTS) {
      toast(`A reply can carry at most ${MAX_MESSAGE_ATTACHMENTS} attachments. Remove some files first.`);
      return;
    }
    setBusy(true);
    try {
      await supportApi.addTicketMessage(ticketId, { body, attachments });
      toast("Reply sent");
      setReply("");
      setAttachments([]);
      onChanged?.();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
    try {
      await refetch();
    } catch (refreshError) {
      toast(`Reply sent, but the conversation could not refresh: ${apiErrorMessage(refreshError)}`);
    }
  }

  const footer = ticket ? (
    <form className={styles.composer} onSubmit={sendReply}>
      <div className={styles.composerHead}>
        <label htmlFor="support-drawer-reply">Reply</label>
        <span className={styles.composerHint}>Required</span>
      </div>
      <textarea
        id="support-drawer-reply"
        className={`${styles.textarea} ${styles.composerTextarea}`}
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
        schoolId={schoolId || ticket.school_id}
        onError={(message) => toast(message)}
        onUploadStateChange={(active) => setUploading(active)}
        maxFiles={remainingSlots}
        hint={`Up to ${MAX_MESSAGE_ATTACHMENTS} attachments per reply.`}
        disabled={busy}
      />
      <div className={styles.composerActions}>
        <Button
          type="submit"
          loading={busy}
          disabled={busy || uploading || !reply.trim()}
        >
          <Send size={15} aria-hidden="true" />
          {busy ? "Sending…" : uploading ? "Uploading…" : "Send Reply"}
        </Button>
      </div>
    </form>
  ) : (
    <Button variant="outline" onClick={onClose}>Close</Button>
  );

  return (
    <RightDrawer
      open
      title={`Ticket Details - #${ticketId}`}
      description="Conversation and replies for this support request."
      icon={<LifeBuoy size={20} aria-hidden="true" />}
      onClose={onClose}
      onBeforeClose={() => !busy && !uploading && (!dirty || window.confirm("Discard reply draft?"))}
      closeLabel="Close ticket details"
      closeDisabled={busy || uploading}
      footer={footer}
    >
      {!ticket && loading && <Spinner label="Loading ticket…" />}
      <ErrorBanner message={error} />
      {ticket && (
        <div className={styles.body}>
          <div className={styles.summary}>
            <div className={styles.summaryTop}>
              <h3 className={styles.subject}>{ticket.subject}</h3>
              <Badge variant={statusBadgeVariant(ticket.status)}>{ticket.status}</Badge>
            </div>
            <p className={styles.meta}>
              #{ticket.ticket_id}
              {ticket.school_name ? ` · ${ticket.school_name}` : ""}
              {ticket.created_by_name ? ` · ${ticket.created_by_name}` : ""}
              {ticket.created_at ? ` · ${formatTicketTime(ticket.created_at)}` : ""}
            </p>
            <div className={styles.metaBadges}>
              <Badge variant="secondary">{ticket.category || "Uncategorized"}</Badge>
            </div>
          </div>

          <div className={styles.conversation}>
            <h4 className={styles.conversationTitle}>
              Conversation ({(ticket.messages || []).length})
            </h4>
            <SupportConversation ticket={ticket} />
          </div>
        </div>
      )}
    </RightDrawer>
  );
}
