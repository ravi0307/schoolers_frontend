import { BookOpen, ShieldCheck } from "lucide-react";
import { useTeacherContext } from "../../context/TeacherContext";
import { formatDate, personTypeLabel, roleLabel } from "./profileConfig";
import {
  Chip,
  InfoField,
  InfoGrid,
  Notice,
  Section,
} from "./ProfileFields";
import styles from "./Profile.module.css";

function TeachingAssignments() {
  const {
    responsibilities,
    load,
    loading,
    teachingLoadError,
    responsibilitiesError,
  } = useTeacherContext();

  if (loading) {
    return <p className={styles.mutedNote}>Loading your teaching assignments…</p>;
  }

  if (teachingLoadError || responsibilitiesError) {
    return (
      <Notice icon={ShieldCheck}>
        Your teaching assignments could not be loaded right now. Ask your school
        admin if this keeps happening.
      </Notice>
    );
  }

  const classTeacherClasses = (responsibilities.class_teacher_classes || [])
    .map((row) => row.class_name)
    .filter(Boolean);
  const subjects = [
    ...new Set(
      (responsibilities.subject_assignments || [])
        .map((row) => row.subject_name)
        .filter(Boolean)
    ),
  ];
  const taughtClassIds = new Set(
    (load || []).map((row) => row.class_id).filter((id) => id != null)
  );

  return (
    <Section
      title="Teaching assignments"
      hint="Assignments are set by the school admin and update automatically."
    >
      <div className={styles.assignmentBlock}>
        <div>
          <p className={styles.assignmentLabel}>Class teacher</p>
          {classTeacherClasses.length ? (
            <div className={styles.chipRow}>
              {classTeacherClasses.map((name) => (
                <Chip key={name}>{name}</Chip>
              ))}
            </div>
          ) : (
            <p className={styles.mutedNote}>Not a class teacher.</p>
          )}
        </div>

        <div>
          <p className={styles.assignmentLabel}>Subjects taught</p>
          {subjects.length ? (
            <div className={styles.chipRow}>
              {subjects.map((name) => (
                <Chip key={name}>
                  <BookOpen size={12} aria-hidden="true" />
                  {name}
                </Chip>
              ))}
            </div>
          ) : (
            <p className={styles.mutedNote}>No subject assignments recorded.</p>
          )}
        </div>

        <p className={styles.mutedNote}>
          Assigned across {taughtClassIds.size || 0}{" "}
          {taughtClassIds.size === 1 ? "class" : "classes"}.
        </p>
      </div>
    </Section>
  );
}

export default function RoleInfoTab({ profile, variant }) {
  const role = profile.role;

  if (variant === "professional") {
    return (
      <div className={styles.tabBody}>
        <Section
          title="Professional details"
          hint="Employment details are maintained by the school admin."
        >
          <InfoGrid>
            <InfoField label="School" value={profile.school_name} />
            <InfoField label="Designation" value={profile.designation} />
            <InfoField
              label="Employment type"
              value={personTypeLabel(profile.person_type)}
            />
            <InfoField label="Email address" value={profile.email} />
            <InfoField label="Phone number" value={profile.phone} />
            <InfoField
              label="Joined on"
              value={formatDate(profile.joined_on || profile.account_created_at)}
            />
          </InfoGrid>
        </Section>

        {role === "teacher" && <TeachingAssignments />}
      </div>
    );
  }

  if (variant === "administrative") {
    return (
      <div className={styles.tabBody}>
        <Section
          title="Administrative details"
          hint="Your school's record, shown here read-only."
        >
          <InfoGrid>
            <InfoField label="School" value={profile.school_name} />
            <InfoField label="Role" value={roleLabel(role)} />
            <InfoField label="Email address" value={profile.email} />
            <InfoField label="Phone number" value={profile.phone} />
            <InfoField
              label="Address"
              value={profile.address}
              className={styles.infoFieldWide}
            />
            <InfoField label="Account status" value={profile.account_status} />
            <InfoField
              label="Account created"
              value={formatDate(profile.account_created_at)}
            />
          </InfoGrid>
          <Notice icon={ShieldCheck}>
            The school name, contact numbers and address are edited from the
            school record. Ask the platform administrator if something is wrong.
          </Notice>
        </Section>
      </div>
    );
  }

  if (variant === "permissions") {
    return (
      <div className={styles.tabBody}>
        <Section
          title="Role & permissions"
          hint="Sub-Admin accounts share the school admin portal."
        >
          <InfoGrid>
            <InfoField label="Role" value={roleLabel(role)} />
            <InfoField label="School" value={profile.school_name} />
            <InfoField label="Email address" value={profile.email} />
            <InfoField label="Account status" value={profile.account_status} />
            <InfoField
              label="Account created"
              value={formatDate(profile.account_created_at)}
            />
          </InfoGrid>
          <Notice icon={ShieldCheck}>
            Account status, role and school assignment are managed by the school
            admin. You can update your own personal and sign-in details here.
          </Notice>
        </Section>
      </div>
    );
  }

  if (variant === "platform") {
    return (
      <div className={styles.tabBody}>
        <Section
          title="Platform access"
          hint="This account operates across every school."
        >
          <InfoGrid>
            <InfoField label="Role" value={roleLabel(role)} />
            <InfoField label="Scope" value="Platform-wide" />
            <InfoField label="Username" value={profile.username} />
            <InfoField label="Email address" value={profile.email} />
            <InfoField label="Account status" value={profile.account_status} />
            <InfoField
              label="Account created"
              value={formatDate(profile.account_created_at)}
            />
          </InfoGrid>
          <Notice icon={ShieldCheck}>
            Platform accounts are not tied to a school. The account itself and
            its access level are managed outside the school portal.
          </Notice>
        </Section>
      </div>
    );
  }

  if (variant === "delegated") {
    return (
      <div className={styles.tabBody}>
        <Section
          title="Delegated access"
          hint="Sub-Master access is granted by the Master Admin."
        >
          <InfoGrid>
            <InfoField label="Role" value={roleLabel(role)} />
            <InfoField label="Scope" value="Platform-wide" />
            <InfoField label="School access" value="All schools" />
            <InfoField label="Email address" value={profile.email} />
            <InfoField label="Account status" value={profile.account_status} />
            <InfoField
              label="Account created"
              value={formatDate(profile.account_created_at)}
            />
          </InfoGrid>
          <Notice icon={ShieldCheck}>
            Delegated access covers the schools surface but not privileged
            account management, which stays with the Master Admin.
          </Notice>
        </Section>
      </div>
    );
  }

  return (
    <div className={styles.tabBody}>
      <Section
        title="Role information"
        hint="Pilot details are maintained on the staff record by the school admin."
      >
        <InfoGrid>
          <InfoField label="Role" value={roleLabel(role)} />
          <InfoField label="Designation" value={profile.designation} />
          <InfoField
            label="Employment type"
            value={personTypeLabel(profile.person_type)}
          />
          <InfoField label="School" value={profile.school_name} />
          <InfoField label="Email address" value={profile.email} />
          <InfoField label="Phone number" value={profile.phone} />
          <InfoField
            label="Joined on"
            value={formatDate(profile.joined_on || profile.account_created_at)}
          />
        </InfoGrid>
      </Section>
    </div>
  );
}
