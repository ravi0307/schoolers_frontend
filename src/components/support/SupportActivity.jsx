import { CircleDot } from "lucide-react";
import { useApi } from "../../hooks/useApi";
import * as supportApi from "../../api/support";
import { Spinner, ErrorBanner } from "../ui/Primitives";
import { formatTicketTime } from "../../utils/support";
import styles from "./SupportActivity.module.css";

function describe(event) {
  const details = event.details || {};
  switch (event.action) {
    case "ticket.created":
      return details.subject
        ? `Ticket "${details.subject}" was created.`
        : "Ticket was created.";
    case "message.added":
      return "A reply was added to the conversation.";
    case "attachment.added": {
      const files = Array.isArray(details.files) ? details.files : [];
      return files.length
        ? `Attachment uploaded: ${files.join(", ")}.`
        : "An attachment was uploaded.";
    }
    case "status.changed": {
      const from = details.from || "—";
      const to = details.to || "—";
      const note = details.note ? ` Note: ${details.note}` : "";
      return `Status changed from ${from} to ${to}.${note}`;
    }
    default:
      return event.action || "Activity";
  }
}

function actorLabel(event) {
  if (event.actor_name) return event.actor_name;
  if (event.actor_role) return event.actor_role;
  return "System";
}

/** Chronological activity trail for one ticket, from the backend audit rows. */
export default function SupportActivity({ ticketId }) {
  const { data, loading, error } = useApi(
    () => supportApi.listTicketEvents(ticketId),
    [ticketId],
  );

  if (loading) return <Spinner label="Loading activity…" />;
  if (error) return <ErrorBanner message={error} />;

  const events = Array.isArray(data) ? data : [];
  if (!events.length) {
    return <p className={styles.empty}>No activity recorded for this ticket yet.</p>;
  }

  return (
    <ol className={styles.timeline}>
      {events.map((event) => (
        <li className={styles.item} key={event.event_id}>
          <span className={styles.marker} aria-hidden="true">
            <CircleDot size={16} />
          </span>
          <div className={styles.content}>
            <p className={styles.text}>{describe(event)}</p>
            <p className={styles.meta}>
              {actorLabel(event)}
              {event.actor_role ? ` · ${event.actor_role}` : ""} · {formatTicketTime(event.created_at)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
