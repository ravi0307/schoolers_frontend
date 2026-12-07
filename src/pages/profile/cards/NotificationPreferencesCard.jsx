import { Bell, Settings2 } from "lucide-react";
import { Link } from "react-router-dom";
import InfoCard from "./InfoCard";
import styles from "./ProfileCards.module.css";

/**
 * Notification preferences.
 *
 * Parents already have a working preferences screen backed by
 * `/parent/notification-preferences`, so the card links to it rather than
 * duplicating the editor here. Teachers and other roles have no preferences
 * API yet, so they get a truthful empty state instead of dead switches.
 */
export default function NotificationPreferencesCard({ role }) {
  const isParent = role === "parent";

  return (
    <InfoCard
      icon={Bell}
      title="Notification Preferences"
      subtitle="Choose how you want to receive updates from the school."
    >
      {isParent ? (
        <div className={styles.preferencePrompt}>
          <p className={styles.preferenceText}>
            Control which announcements, attendance alerts, academic updates and
            school notices reach you by email or in the app.
          </p>
          <Link className={styles.cardActionLink} to="/parent/notification-preferences">
            <Settings2 size={15} aria-hidden="true" />
            Manage notification preferences
          </Link>
        </div>
      ) : (
        <div className={styles.emptyState}>
          <span className={styles.emptyIcon} aria-hidden="true">
            <Bell size={22} />
          </span>
          <p className={styles.emptyTitle}>Preferences aren't available yet</p>
          <p className={styles.emptyText}>
            Notification settings are not supported by the school's current
            configuration. You will still receive in-app notifications for school
            updates.
          </p>
        </div>
      )}
    </InfoCard>
  );
}
