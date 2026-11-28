import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import TeacherShell from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import { useTeacherContext } from "../../context/TeacherContext";
import { useApi } from "../../hooks/useApi";
import * as peopleApi from "../../api/people";
import * as academicsApi from "../../api/academics";
import * as attendanceApi from "../../api/attendance";
import * as marksApi from "../../api/marks";
import { Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import { asArray, classLabel, sameId, subjectLabel, todayIso } from "../../utils/teacherPortal";

export default function ClassWorkspace() {
  const { classId } = useParams();
  const { canMonitorClass, load, responsibilities } = useTeacherContext();
  const monitored = canMonitorClass(classId);

  const { data: classes } = useApi(() => academicsApi.listClasses(), []);
  const { data: subjects } = useApi(() => academicsApi.listSubjects(), []);
  const { data: students, loading: studentsLoading, error: studentsError } = useApi(
    () => (monitored ? peopleApi.listStudents({ class_id: classId }) : Promise.resolve([])),
    [classId, monitored],
    { clearOnChange: true, clearOnError: true }
  );
  const { data: sheet, error: sheetError } = useApi(
    () => (monitored ? attendanceApi.classAttendanceSheet(classId, todayIso()) : Promise.resolve([])),
    [classId, monitored],
    { clearOnChange: true, clearOnError: true }
  );
  const { data: marks, error: marksError } = useApi(
    () => (monitored ? marksApi.classMarks(classId) : Promise.resolve([])),
    [classId, monitored],
    { clearOnChange: true, clearOnError: true }
  );

  const attendanceByStudent = useMemo(() => {
    const map = {};
    for (const row of asArray(sheet)) map[row.student_id] = row;
    return map;
  }, [sheet]);
  const firstMarkByStudent = useMemo(() => {
    const map = {};
    for (const mark of asArray(marks)) {
      if (!map[mark.student_id]) map[mark.student_id] = mark;
    }
    return map;
  }, [marks]);

  const classSubjects = useMemo(() => {
    const pairs = [
      ...asArray(load),
      ...asArray(responsibilities.subject_assignments),
    ].filter((row) => sameId(row.class_id, classId));
    const ids = [...new Set(pairs.map((row) => row.subject_id).filter((id) => id != null))];
    return ids.map((id) => ({ subject_id: id, canTeach: pairs.some((row) => sameId(row.subject_id, id)) }));
  }, [classId, load, responsibilities.subject_assignments]);

  const pager = usePagination(asArray(students));

  if (!monitored) {
    return (
      <TeacherShell>
        <PageHeader title="Class Workspace" subtitle="Class monitoring view" />
        <Empty
          title="Not assigned to monitor this class"
          description="Only the assigned Class Teacher can open this monitoring view."
        />
      </TeacherShell>
    );
  }

  return (
    <TeacherShell>
      <PageHeader
        title={`${classLabel(classId, classes)} Workspace`}
        subtitle="Roster, today's attendance and subject marks in one read-only view."
        badge="Class Teacher"
      />
      <ErrorBanner message={studentsError || sheetError || marksError} />

      <section className="card white" style={{ marginBottom: 16 }}>
        <div className="section-label">Subjects in this class</div>
        {classSubjects.length ? (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {classSubjects.map(({ subject_id, canTeach }) => (
              <Link key={subject_id} className="btn ghost sm" to={`/teacher/subjects/${classId}/${subject_id}`}>
                {subjectLabel(subject_id, subjects)} {canTeach ? "· Owned" : "· Read-only"}
              </Link>
            ))}
          </div>
        ) : (
          <Empty description="No subject assignments are recorded for this class yet." />
        )}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
          <Link className="btn primary sm" to="/teacher/academics/attendance">Attendance workflow</Link>
          <Link className="btn ghost sm" to="/teacher/academics/marks">Marks & corrections</Link>
        </div>
      </section>

      <section className="card white">
        <div className="section-label">Student roster · {todayIso()}</div>
        {studentsLoading ? (
          <Spinner />
        ) : pager.total ? (
          <>
            {pager.pageItems.map((student) => {
              const row = attendanceByStudent[student.student_id] || {};
              const firstMark = firstMarkByStudent[student.student_id];
              return (
                <div key={student.student_id} className="listitem">
                  <div className="avatar" aria-hidden="true">{student.name?.[0] || "?"}</div>
                  <div className="meta">
                    <b>{student.name}</b>
                    <span>{student.roll_number || student.admission_no || "No roll number"}</span>
                  </div>
                  <Pill tone={String(row.status).toLowerCase() === "present" ? "ok" : "warn"}>
                    {row.status || row.workflow_status || "Unmarked"}
                  </Pill>
                  {firstMark && (
                    <span>
                      {subjectLabel(firstMark.subject_id, subjects)}: {firstMark.score ?? "—"}/{firstMark.max_marks ?? "—"}
                    </span>
                  )}
                </div>
              );
            })}
            <Pagination {...pager} />
          </>
        ) : (
          <Empty title="No students yet" description="Students enrolled in this class will appear here." />
        )}
      </section>
    </TeacherShell>
  );
}
