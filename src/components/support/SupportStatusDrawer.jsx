import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useApi } from "../../hooks/useApi";
import * as supportApi from "../../api/support";
import { useToast } from "../../context/ToastContext";
import { apiErrorMessage } from "../../api/client";
import { Spinner, ErrorBanner, Pill } from "../ui/Primitives";
import SideDrawer from "../ui/SideDrawer";
import { formatTicketTime, nextStatuses, statusTone } from "../../utils/support";
import styles from "./SupportStatusDrawer.module.css";

/**
 * Update one ticket's status through an allowed transition.
 *
 * The status options are the server's transition matrix mirrored on the client
 * for convenience; the PATCH validates again.
 */
export default function SupportStatusDrawer({ ticketId, onClose, onDone, onChanged, onDirtyChange }) {
  const { data: ticket, loading, error } = useApi(
    () => supportApi.getTicket(ticketId),
    [ticketId],
  );
  const toast = useToast();
  const [nextStatus, setNextStatus] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  // A PATCH can settle after this drawer is gone or has been pointed at another
  // ticket. Ignore that completion so it cannot close the replacement drawer or
  // discard a draft that belongs to it.
  const alive = useRef(true);
  const currentTicketId = useRef(ticketId);
  useEffect(() => {
    // Strict Mode replays an effect's cleanup on mount, so the setup must mark
    // the drawer alive again; otherwise every completion is ignored and the
    // drawer stays busy forever.
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => { currentTicketId.current = ticketId; }, [ticketId]);

  const options = ticket ? nextStatuses(ticket.status) : [];
  const dirty = Boolean(nextStatus) || Boolean(note.trim());

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  async function submit(event) {
    event.preventDefault();
    if (busy || !nextStatus) return;
    setBusy(true);
    const submittedFor = ticketId;
    try {
      await supportApi.setTicketStatus(ticketId, nextStatus, note.trim() || undefined);
      if (!alive.current || currentTicketId.current !== submittedFor) return;
      toast(`Ticket moved to ${nextStatus}`);
      onChanged?.();
      // A successful update is not "unsaved work", so bypass the discard guard.
      (onDone || onClose)?.();
    } catch (err) {
      if (!alive.current || currentTicketId.current !== submittedFor) return;
      toast(apiErrorMessage(err));
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  const footer = ticket ? (
    <div className={styles.actions}>
      <button className="btn ghost" type="button" onClick={onClose} disabled={busy}>
        Cancel
      </button>
      <button
        className="btn primary"
        type="submit"
        form="support-status-form"
        disabled={busy || !nextStatus}
      >
        {busy ? "Updating…" : "Update Status"}
      </button>
    </div>
  ) : null;

  return (
    <SideDrawer
      title="Update Ticket Status"
      subtitle="Change the current status of the ticket."
      icon={<RefreshCw size={18} />}
      size="narrow"
      onClose={onClose}
      closeDisabled={busy}
      footer={footer}
    >
      {loading && <Spinner label="Loading ticket…" />}
      <ErrorBanner message={error} />

      {ticket && (
        <form id="support-status-form" className={styles.form} onSubmit={submit}>
          <div className={styles.summary}>
            <div className={styles.summaryTop}>
              <h3 className={styles.subject}>{ticket.subject}</h3>
              <Pill tone={statusTone(ticket.status)}>{ticket.status}</Pill>
            </div>
            <p className={styles.meta}>
              {ticket.school_name || "Unknown school"} · #{ticket.ticket_id}
              {ticket.created_at ? ` · ${formatTicketTime(ticket.created_at)}` : ""}
            </p>
          </div>

          <div className={styles.field}>
            <span className={styles.label}>Current Status</span>
            <Pill tone={statusTone(ticket.status)}>{ticket.status}</Pill>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="support-next-status">
              New Status <span className="required">*</span>
            </label>
            <select
              id="support-next-status"
              className={styles.select}
              value={nextStatus}
              onChange={(event) => setNextStatus(event.target.value)}
              disabled={busy || options.length === 0}
              required
            >
              <option value="">Select a status…</option>
              {options.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
            {options.length === 0 && (
              <p className={styles.hint}>This ticket has no available status moves.</p>
            )}
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="support-status-note">
              Optional Note
            </label>
            <textarea
              id="support-status-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={4}
              maxLength={500}
              placeholder="Add a note about this status update…"
              disabled={busy}
            />
          </div>
        </form>
      )}
    </SideDrawer>
  );
}
