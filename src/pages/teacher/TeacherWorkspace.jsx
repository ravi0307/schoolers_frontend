import { Link } from "react-router-dom";
import { Bell, BookOpen, ClipboardCheck, Image, School, Trophy } from "lucide-react";
import TeacherShell from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import { useTeacherContext } from "../../context/TeacherContext";
import { useApi } from "../../hooks/useApi";
import * as communicationApi from "../../api/communication";
import { Empty, ErrorBanner, Kpi, Pill, Spinner } from "../../components/ui/Primitives";
import { asArray, classLabel, subjectLabel } from "../../utils/teacherPortal";
import * as academicsApi from "../../api/academics";

const QUICK_LINKS = [
  { to: "/teacher/academics/attendance", label: "Mark attendance", icon: ClipboardCheck },
  { to: "/teacher/academics/marks", label: "Review marks & corrections", icon: Trophy },
  { to: "/teacher/notifications", label: "Open my inbox", icon: Bell },
  { to: "/teacher/gallery", label: "Upload gallery photos", icon: Image },
];

export default function TeacherWorkspace() {
  const {
    classTeacherClassIds,
    classIds,
    subjectsForSelectedClass,
    responsibilities,
    isClassTeacher,
    hasPermission,
  } = useTeacherContext();

  const { data: classes } = useApi(() => academicsApi.listClasses(), []);
  const { data: subjects } = useApi(() => academicsApi.listSubjects(), []);
  const { data: unread, error: unreadError } = useApi(
    () => communicationApi.teacherUnreadCount(),
    []
  );

  const subjectCount = new Set([
    ...subjectsForSelectedClass,
    ...asArray(responsibilities.subject_assignments).map((row) => row.subject_id),
  ]).size;

  return (
    <TeacherShell>
      <PageHeader
        title="Teacher Workspace"
        subtitle="Everything you are responsible for, in one place."
        badge={isClassTeacher ? "Class Teacher" : "Subject Teacher"}
      />
      <ErrorBanner message={unreadError} />

      {classes === null && subjects === null ? (
        <Spinner />
      ) : (
        <>
          <div className="grid3" style={{ marginBottom: 16 }}>
            <Kpi n={classTeacherClassIds.length} label="Classes I coordinate" />
            <Kpi n={classIds.length} label="Classes I teach" />
            <Kpi n={subjectCount} label="Subjects I teach" />
            <Kpi n={Array.isArray(unread) ? 0 : Number(unread?.count) || 0} label="Unread notices" />
          </div>

          <div className="grid2">
            <section className="card white">
              <div className="section-label">Classes I coordinate</div>
              {classTeacherClassIds.length ? (
                classTeacherClassIds.map((classId) => (
                  <Link
                    key={classId}
                    to={`/teacher/classes/${classId}`}
                    className="listitem"
                    style={{ textDecoration: "none", color: "inherit" }}
                  >
                    <div className="avatar" aria-hidden="true"><School size={18} /></div>
                    <div className="meta">
                      <b>{classLabel(classId, classes)}</b>
                      <span>Class monitoring view</span>
                    </div>
                    <Pill tone="ok">Open</Pill>
                  </Link>
                ))
              ) : (
                <Empty title="No class assignment" description="You are not assigned as a Class Teacher yet." />
              )}
            </section>

            <section className="card white">
              <div className="section-label">Subjects I teach</div>
              {asArray(responsibilities.subject_assignments).length ? (
                asArray(responsibilities.subject_assignments).map((row) => (
                  <Link
                    key={`${row.class_id}:${row.subject_id}`}
                    to={`/teacher/subjects/${row.class_id}/${row.subject_id}`}
                    className="listitem"
                    style={{ textDecoration: "none", color: "inherit" }}
                  >
                    <div className="avatar y" aria-hidden="true"><BookOpen size={18} /></div>
                    <div className="meta">
                      <b>{subjectLabel(row.subject_id, subjects)}</b>
                      <span>{classLabel(row.class_id, classes)}</span>
                    </div>
                    <Pill tone="mute">Owned</Pill>
                  </Link>
                ))
              ) : (
                <Empty title="No subject assignment" description="Subject assignments appear here once added." />
              )}
            </section>
          </div>

          <section className="card white" style={{ marginTop: 16 }}>
            <div className="section-label">Quick actions</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {QUICK_LINKS.map(({ to, label, icon: Icon }) => (
                <Link key={to} to={to} className="btn ghost sm">
                  <Icon size={15} aria-hidden="true" /> {label}
                </Link>
              ))}
            </div>
            {hasPermission("school_broadcast") && (
              <p style={{ marginTop: 12 }}>
                <Pill tone="ok">School broadcast permitted</Pill>
              </p>
            )}
          </section>
        </>
      )}
    </TeacherShell>
  );
}
