import { FileText } from "lucide-react";
import InfoCard from "./InfoCard";
import styles from "./ProfileCards.module.css";

/**
 * Documents are not backed by a teacher- or staff-facing API yet, so the card
 * renders an honest empty state instead of a fabricated table or a
 * nonfunctional upload.
 */
export default function DocumentsCard({
  subtitle = "Employment documents are maintained by your school admin.",
  emptyText = "Document uploads aren't available for these accounts yet. Ask your school admin to add qualifications and certificates to your staff record.",
}) {
  return (
    <InfoCard icon={FileText} title="Documents & Qualifications" subtitle={subtitle}>
      <div className={styles.emptyState}>
        <span className={styles.emptyIcon} aria-hidden="true">
          <FileText size={22} />
        </span>
        <p className={styles.emptyTitle}>No documents on record</p>
        <p className={styles.emptyText}>{emptyText}</p>
      </div>
    </InfoCard>
  );
}
