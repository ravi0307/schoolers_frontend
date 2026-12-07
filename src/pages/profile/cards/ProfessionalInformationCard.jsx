import { useMemo } from "react";
import { Briefcase } from "lucide-react";
import * as academicsApi from "../../../api/academics";
import { useApi } from "../../../hooks/useApi";
import { useTeacherContext } from "../../../context/TeacherContext";
import { derivedAccountId, formatDate, personTypeLabel } from "../profileConfig";
import InfoCard, { InfoList, InfoRow } from "./InfoCard";
import styles from "./ProfileCards.module.css";

const unique = (values) => [...new Set(values.filter((value) => value != null))];

function ChipList({ ids, names, emptyLabel }) {
  const labels = ids.map((id) => names.get(String(id))).filter(Boolean);
  if (!labels.length) {
    return <span className={styles.mutedValue}>{emptyLabel}</span>;
  }
  return (
    <span className={styles.chipRow}>
      {labels.map((label) => (
        <span key={label} className={styles.chip}>
          {label}
        </span>
      ))}
    </span>
  );
}

/**
 * Class and subject assignments.
 *
 * This lives in its own component because only teachers have a TeacherProvider
 * and access to the class/subject catalogs. Staff and pilot profiles render the
 * same card without these rows instead of calling hooks their role cannot back.
 */
function TeachingAssignmentRows() {
  const {
    load = [],
    responsibilities,
    loading,
    teachingLoadError,
    responsibilitiesError,
  } = useTeacherContext();
  const { data: classes } = useApi(() => academicsApi.listClasses(), []);
  const { data: subjects } = useApi(() => academicsApi.listSubjects(), []);

  const classNames = useMemo(
    () => new Map((classes || []).map((row) => [String(row.class_id), row.name])),
    [classes]
  );
  const subjectNames = useMemo(
    () => new Map((subjects || []).map((row) => [String(row.subject_id), row.name])),
    [subjects]
  );

  const classIds = unique([
    ...load.map((row) => row.class_id),
    ...(responsibilities.class_teacher_classes || []).map((row) => row.class_id),
  ]);
  const subjectIds = unique([
    ...load.map((row) => row.subject_id),
    ...(responsibilities.subject_assignments || []).map((row) => row.subject_id),
  ]);

  const unavailable = Boolean(teachingLoadError || responsibilitiesError);
  const pending = loading && !unavailable;

  const classValue = unavailable ? (
    <span className={styles.mutedValue}>Could not load your assignments.</span>
  ) : pending ? (
    <span className={styles.mutedValue}>Loading assignments…</span>
  ) : (
    <ChipList
      ids={classIds}
      names={classNames}
      emptyLabel="No class assignments recorded."
    />
  );

  const subjectValue = unavailable ? (
    <span className={styles.mutedValue}>Could not load your assignments.</span>
  ) : pending ? (
    <span className={styles.mutedValue}>Loading assignments…</span>
  ) : (
    <ChipList
      ids={subjectIds}
      names={subjectNames}
      emptyLabel="No subject assignments recorded."
    />
  );

  return (
    <>
      <InfoRow label="Assigned Classes">{classValue}</InfoRow>
      <InfoRow label="Subjects Taught">{subjectValue}</InfoRow>
    </>
  );
}

export default function ProfessionalInformationCard({
  profile,
  showAssignments = false,
  subtitle = "Employment details are maintained by your school admin.",
}) {
  const isTeachingRole = profile.person_type === "teacher";

  return (
    <InfoCard icon={Briefcase} title="Professional Information" subtitle={subtitle}>
      <InfoList>
        <InfoRow
          label="Employee ID"
          value={derivedAccountId(profile.user_id, profile.role)}
        />
        {profile.designation ? (
          <InfoRow label="Designation" value={profile.designation} />
        ) : null}
        {profile.joined_on || profile.account_created_at ? (
          <InfoRow
            label="Joining Date"
            value={formatDate(profile.joined_on || profile.account_created_at)}
          />
        ) : null}
        {personTypeLabel(profile.person_type) ? (
          <InfoRow
            label="Employment Type"
            value={personTypeLabel(profile.person_type)}
          />
        ) : null}
        {showAssignments && isTeachingRole ? <TeachingAssignmentRows /> : null}
      </InfoList>
    </InfoCard>
  );
}
