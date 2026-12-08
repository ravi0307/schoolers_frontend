import DescriptionList from "../ui/DescriptionList";
import { Pill } from "../ui/Primitives";
import { formatTicketTime, statusTone } from "../../utils/support";
import styles from "./SupportDetails.module.css";

/** Read-only metadata for one ticket. Only fields the API actually returns. */
export default function SupportDetails({ ticket }) {
  if (!ticket) return null;

  const description = ticket.messages?.[0]?.body;

  return (
    <div className={styles.wrap}>
      <DescriptionList
        items={[
          { label: "Ticket ID", value: `#${ticket.ticket_id}` },
          { label: "Subject", value: ticket.subject },
          {
            label: "Description",
            value: description ? <span className={styles.description}>{description}</span> : null,
          },
          { label: "School", value: ticket.school_name },
          { label: "Created By", value: ticket.created_by_name },
          { label: "Created On", value: formatTicketTime(ticket.created_at) },
          { label: "Last Updated", value: formatTicketTime(ticket.updated_at || ticket.created_at) },
          {
            label: "Current Status",
            value: <Pill tone={statusTone(ticket.status)}>{ticket.status}</Pill>,
          },
        ]}
      />
    </div>
  );
}
