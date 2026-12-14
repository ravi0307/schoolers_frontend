import { useState, useEffect } from "react";
import TeacherShell from "../../components/layout/TeacherShell";
import ClassPicker from "../../components/ui/ClassPicker";
import { useTeacherContext } from "../../context/TeacherContext";
import { useApi } from "../../hooks/useApi";
import * as peopleApi from "../../api/people";
import * as attendanceApi from "../../api/attendance";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import { apiErrorMessage } from "../../api/client";
import { sameId } from "../../utils/teacherPortal";

const today = new Date().toISOString().slice(0, 10);

export default function TeacherAttendance() {
  const {
    classTeacherClassIds,
    selectedClassId,
    setSelectedClassId,
    loading: loadLoading,
  } = useTeacherContext();
  const toast = useToast();
  const [statuses, setStatuses] = useState({}); // student_id -> 'Present' | 'Absent'
  const [submitting, setSubmitting] = useState(false);

  // The legacy quick-mark screen shares the new authority boundary: only the
  // assigned Class Teacher may write, even if they also teach the class.
  const canMarkClass = classTeacherClassIds.some((id) => sameId(id, selectedClassId));

  // A shared selection may point at a subject-only class from another portal
  // page. This screen only marks owned classes, so adopt one before rendering
  // the single-class (no picker) case. An owned selection is left untouched.
  useEffect(() => {
    if (loadLoading || !classTeacherClassIds.length) return;
    if (!classTeacherClassIds.some((id) => sameId(id, selectedClassId))) {
      setSelectedClassId(classTeacherClassIds[0]);
    }
  }, [loadLoading, classTeacherClassIds, selectedClassId, setSelectedClassId]);

  const { data: students, loading, error } = useApi(
    () => (canMarkClass ? peopleApi.listStudents({ class_id: selectedClassId }) : Promise.resolve([])),
    [selectedClassId, canMarkClass]
  );

  useEffect(() => {
    if (students) {
      const init = {};
      students.forEach((s) => (init[s.student_id] = s.present_today ? "Present" : "Absent"));
      setStatuses(init);
    }
  }, [students]);

  function toggle(studentId) {
    if (!canMarkClass) return;
    setStatuses((prev) => ({
      ...prev,
      [studentId]: prev[studentId] === "Present" ? "Absent" : "Present",
    }));
  }

  async function submit() {
    if (!canMarkClass) {
      toast("Only the Class Teacher can mark this attendance");
      return;
    }
    setSubmitting(true);
    try {
      const entries = Object.entries(statuses).map(([student_id, status]) => ({
        student_id: Number(student_id),
        status,
      }));
      await attendanceApi.markAttendance(selectedClassId, today, entries);
      toast("Attendance submitted");
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const presentCount = Object.values(statuses).filter((s) => s === "Present").length;
  const total = Object.keys(statuses).length;
  const pager = usePagination(students);

  return (
    <TeacherShell>
      <div className="scr-title">Mark Attendance</div>
      <div className="scr-sub">{today}</div>

      {!loadLoading && (
        <ClassPicker
          classIds={classTeacherClassIds}
          selectedClassId={selectedClassId}
          onSelect={setSelectedClassId}
        />
      )}
      {!loadLoading && !classTeacherClassIds.length && (
        <Empty description="Only classes you coordinate can be marked here." />
      )}

      {!loading && total > 0 && (
        <div className="grid3" style={{ marginBottom: 16 }}>
          <div className="kpi"><div className="n">{presentCount}</div><div className="l">Present</div></div>
          <div className="kpi"><div className="n">{total - presentCount}</div><div className="l">Absent</div></div>
          <div className="kpi"><div className="n">{total ? Math.round((presentCount / total) * 100) : 0}%</div><div className="l">Attendance</div></div>
        </div>
      )}

      {loading && <Spinner />}
      <ErrorBanner message={error} />
      {!loading && !error && (
        <div className="card">
          {students && students.length ? (
            pager.pageItems.map((s) => (
              <div
                key={s.student_id}
                className="listitem"
                onClick={() => toggle(s.student_id)}
                style={{ cursor: canMarkClass ? "pointer" : "not-allowed" }}
              >
                <div className="meta">
                  <b>{s.name}</b>
                </div>
                <span className={`pill ${statuses[s.student_id] === "Present" ? "ok" : "warn"}`}>
                  {statuses[s.student_id] || "—"}
                </span>
              </div>
            ))
          ) : (
            <Empty>No students in this class yet.</Empty>
          )}
          <Pagination {...pager} />
        </div>
      )}

      {canMarkClass && students && students.length > 0 && (
        <button className="btn primary block" onClick={submit} disabled={submitting} style={{ marginTop: 12 }}>
          {submitting ? "Submitting..." : "Submit Attendance"}
        </button>
      )}
    </TeacherShell>
  );
}
