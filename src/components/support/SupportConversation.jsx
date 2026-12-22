import { Paperclip } from "lucide-react";
import { resolveMediaUrl } from "../../api/client";
import {
  formatTicketTime,
  isSupportRole,
  supportRoleLabel,
} from "../../utils/support";
import styles from "./SupportDrawers.module.css";

function initials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase();
}

/** The message trail of one ticket, oldest first. */
export default function SupportConversation({ ticket }) {
  const messages = ticket?.messages || [];

  if (!messages.length) {
    return <p className={styles.empty}>No messages on this ticket yet.</p>;
  }

  return (
    <div className={styles.thread}>
      {messages.map((message) => {
        const fromSupport = isSupportRole(message.author_role);
        const author = message.author_name || supportRoleLabel(message.author_role);
        return (
          <article
            key={message.message_id}
            className={`${styles.message} ${fromSupport ? styles.support : ""}`}
          >
            <span className={styles.avatar} aria-hidden="true">{initials(author)}</span>
            <div className={styles.messageBody}>
              <div className={styles.messageMeta}>
                <span className={styles.author}>{author}</span>
                <span className={styles.role}>{supportRoleLabel(message.author_role)}</span>
                <span className={styles.time}>{formatTicketTime(message.created_at)}</span>
              </div>
              <p className={styles.messageText}>{message.body}</p>
              {message.attachments?.length ? (
                <div className={styles.attachments}>
                  {message.attachments.map((url, index) => (
                    <a
                      key={`${url}-${index}`}
                      className={styles.attachmentLink}
                      href={resolveMediaUrl(url)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Paperclip size={13} aria-hidden="true" />
                      {url.split("/").pop() || "Attachment"}
                    </a>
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
