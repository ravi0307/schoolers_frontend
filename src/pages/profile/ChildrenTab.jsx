import { Users } from "lucide-react";
import { useParentContext } from "../../context/ParentContext";
import { resolveMediaUrl } from "../../api/client";
import LoadingState from "../../components/ui/LoadingState";
import { Empty, ErrorBanner } from "../../components/ui/Primitives";
import { formatDate, initialsOf } from "./profileConfig";
import { Section } from "./ProfileFields";
import styles from "./Profile.module.css";

const GENDER_LABEL = { M: "Male", F: "Female", O: "Other" };

export default function ChildrenTab() {
  const { kids, loading, error } = useParentContext();

  return (
    <div className={styles.tabBody}>
      <Section
        title="My children"
        hint="Each linked student record, as maintained by the school."
      >
        <ErrorBanner message={error} />

        {loading ? (
          <LoadingState label="Loading linked children…" />
        ) : kids.length ? (
          <div className={styles.childrenGrid}>
            {kids.map((child) => (
              <article className={styles.childCard} key={child.student_id}>
                <div className={styles.childHead}>
                  <span className={styles.childAvatar} aria-hidden="true">
                    {child.photo_url ? (
                      <img
                        className={styles.childPhoto}
                        src={resolveMediaUrl(child.photo_url)}
                        alt=""
                      />
                    ) : (
                      initialsOf(child.name)
                    )}
                  </span>
                  <div className={styles.childIdentity}>
                    <p className={styles.childName}>{child.name || "Student"}</p>
                    <p className={styles.childClass}>
                      {child.class_name || "Class not recorded"}
                    </p>
                  </div>
                </div>

                <dl className={styles.childMeta}>
                  <div>
                    <dt className={styles.infoLabel}>Admission no.</dt>
                    <dd className={styles.infoValue}>
                      {child.admission_no || "Not provided"}
                    </dd>
                  </div>
                  <div>
                    <dt className={styles.infoLabel}>Roll number</dt>
                    <dd className={styles.infoValue}>
                      {child.roll_number || "Not provided"}
                    </dd>
                  </div>
                  <div>
                    <dt className={styles.infoLabel}>Date of birth</dt>
                    <dd className={styles.infoValue}>
                      {formatDate(child.date_of_birth) || "Not provided"}
                    </dd>
                  </div>
                  <div>
                    <dt className={styles.infoLabel}>Gender</dt>
                    <dd className={styles.infoValue}>
                      {GENDER_LABEL[child.gender] || child.gender || "Not provided"}
                    </dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        ) : (
          <Empty
            icon={<Users size={22} />}
            title="No children linked"
            description="Ask the school office to link your children to this parent account."
          />
        )}
      </Section>
    </div>
  );
}
