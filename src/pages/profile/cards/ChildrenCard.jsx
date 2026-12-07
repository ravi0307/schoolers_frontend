import { Users } from "lucide-react";
import { useParentContext } from "../../../context/ParentContext";
import { initialsOf } from "../profileConfig";
import InfoCard from "./InfoCard";
import styles from "./ProfileCards.module.css";

/**
 * The parent's linked children.
 *
 * The list comes from the same ParentProvider the rest of the Parent Portal
 * uses; the profile page never invents a student or asks for an id.
 */
export default function ChildrenCard() {
  const { kids, loading, error } = useParentContext();

  return (
    <InfoCard
      icon={Users}
      title="My Children"
      subtitle="Each linked student record, as maintained by the school."
    >
      {loading ? (
        <p className={styles.mutedNote}>Loading linked children…</p>
      ) : error ? (
        <p className={styles.mutedNote}>
          Your linked children could not be loaded right now. Try again later.
        </p>
      ) : kids.length ? (
        <ul className={styles.childList}>
          {kids.map((child) => (
            <li className={styles.childItem} key={child.student_id}>
              <span className={styles.childAvatar} aria-hidden="true">
                {initialsOf(child.name)}
              </span>
              <span className={styles.childBody}>
                <span className={styles.childName}>
                  {child.name || "Student"}
                </span>
                <span className={styles.childMeta}>
                  {[child.class_name, child.admission_no && `Adm. ${child.admission_no}`]
                    .filter(Boolean)
                    .join(" · ") || "Class not recorded"}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.emptyState}>
          <span className={styles.emptyIcon} aria-hidden="true">
            <Users size={22} />
          </span>
          <p className={styles.emptyTitle}>No children linked</p>
          <p className={styles.emptyText}>
            Ask the school office to link your children to this parent account.
          </p>
        </div>
      )}
    </InfoCard>
  );
}
