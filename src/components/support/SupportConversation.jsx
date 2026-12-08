import { formatTicketTime } from "../../utils/support";
import SupportAttachment from "./SupportAttachment";
import styles from "./SupportConversation.module.css";

const SUPPORT_ROLES = new Set(["master", "submaster"]);

function roleLabel(role) {
  switch (role) {
    case "master":
      return "Support Team";
    case "submaster":
      return "Support Team";
    case "admin":
      return "School Admin";
    case "subadmin":
      return "School Admin";
    default:
      return role || "User";
  }
}

function initials(name = "") {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase() || "?";
}

/** The message trail of one ticket, oldest first. */
export default function SupportConversation({ ticket, onError }) {
  const messages = ticket?.messages || [];

  if (!messages.length) {
    return <p className={styles.empty}>No messages on this ticket yet.</p>;
  }

  return (
    <div className={styles.thread}>
      {messages.map((message) => {
        const fromSupport = SUPPORT_ROLES.has(message.author_role);
        return (
          <article
            key={message.message_id}
            className={`${styles.message} ${fromSupport ? styles.support : styles.school}`}
          >
            <div className={styles.avatar} aria-hidden="true">
              {initials(message.author_name || roleLabel(message.author_role))}
            </div>
            <div className={styles.body}>
              <div className={styles.meta}>
                <span className={styles.author}>{message.author_name || roleLabel(message.author_role)}</span>
                <span className={styles.role}>{roleLabel(message.author_role)}</span>
                <span className={styles.time}>{formatTicketTime(message.created_at)}</span>
              </div>
              <p className={styles.text}>{message.body}</p>
              {message.attachments?.length ? (
                <div className={styles.attachments}>
                  {message.attachments.map((url) => (
                    <SupportAttachment key={url} url={url} onError={onError} />
                  ))}
                </div>
              ) : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}
