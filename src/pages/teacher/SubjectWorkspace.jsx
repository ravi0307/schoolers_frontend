import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import TeacherShell from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import { useTeacherContext } from "../../context/TeacherContext";
import { useToast } from "../../context/ToastContext";
import { useApi } from "../../hooks/useApi";
import * as peopleApi from "../../api/people";
import * as academicsApi from "../../api/academics";
import * as marksApi from "../../api/marks";
import { apiErrorMessage } from "../../api/client";
import { Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import { asArray, classLabel, formatDateTime, sameId, subjectLabel } from "../../utils/teacherPortal";

export default function SubjectWorkspace() {
  const { classId, subjectId } = useParams();
  const { canTeachSubject, canMonitorClass } = useTeacherContext();
  const toast = useToast();
  const owns = canTeachSubject(classId, subjectId);
  const canView = owns || canMonitorClass(classId);

  const [selectedMarkId, setSelectedMarkId] = useState("");
  const [score, setScore] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: classes } = useApi(() => academicsApi.listClasses(), []);
  const { data: subjects } = useApi(() => academicsApi.listSubjects(), []);
  const { data: students, loading: studentsLoading } = useApi(
    () => (canView ? peopleApi.listStudents({ class_id: classId }) : Promise.resolve([])),
    [classId, canView],
    { clearOnChange: true, clearOnError: true }
  );
  const { data: marks, loading: marksLoading, error: marksError, refetch: refetchMarks } = useApi(
    () => (canView ? marksApi.classMarks(classId) : Promise.resolve([])),
    [classId, canView],
    { clearOnChange: true, clearOnError: true }
  );
  const { data: requests, error: requestsError, refetch: refetchRequests } = useApi(
    () => (owns ? marksApi.listMarkCorrectionRequests() : Promise.resolve([])),
    [owns],
    { clearOnChange: true, clearOnError: true }
  );

  const subjectMarks = useMemo(
    () => asArray(marks).filter((mark) => sameId(mark.subject_id, subjectId)),
    [marks, subjectId]
  );
  const markById = useMemo(() => {
    const map = {};
    for (const mark of subjectMarks) map[mark.mark_id] = mark;
    return map;
  }, [subjectMarks]);
  const publishedMarks = subjectMarks.filter((mark) => mark.workflow_status === "published");
  const pager = usePagination(subjectMarks);

  async function submitCorrection(event) {
    event.preventDefault();
    if (!owns) return;
    if (!selectedMarkId || reason.trim().length < 3) {
      toast("Choose a published mark and give a reason");
      return;
    }
    const numeric = Number(score);
    if (score === "" || Number.isNaN(numeric)) {
      toast("Enter the corrected score");
      return;
    }
    setSaving(true);
    try {
      await marksApi.createMarkCorrectionRequest({
        mark_id: Number(selectedMarkId),
        score: numeric,
        assessment_status: "present",
        reason: reason.trim(),
      });
      toast("Correction request sent for approval");
      setSelectedMarkId("");
      setScore("");
      setReason("");
      refetchRequests();
      refetchMarks();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (!canView) {
    return (
      <TeacherShell>
        <PageHeader title="Subject Workspace" subtitle="Subject marks and corrections" />
        <Empty
          title="No access to this subject"
          description="You are neither assigned to teach it nor coordinating this class."
        />
      </TeacherShell>
    );
  }

  return (
    <TeacherShell>
      <PageHeader
        title={`${subjectLabel(subjectId, subjects)} · ${classLabel(classId, classes)}`}
        subtitle={owns ? "You own this subject's marks." : "Read-only class monitoring view."}
        badge={owns ? "Subject Teacher" : "Read-only"}
      />
      <ErrorBanner message={marksError || requestsError} />

      {owns && (
        <section className="card white" style={{ marginBottom: 16 }}>
          <div className="section-label">Request a published-mark correction</div>
          <p>Published marks are never silently overwritten. An admin reviews every request.</p>
          <form className="grid3" onSubmit={submitCorrection}>
            <div className="field">
              <label htmlFor="mark-select">Published mark</label>
              <select
                id="mark-select"
                value={selectedMarkId}
                onChange={(event) => {
                  const mark = markById[event.target.value];
                  setSelectedMarkId(event.target.value);
                  setScore(mark?.score != null ? String(mark.score) : "");
                }}
              >
                <option value="">Select mark</option>
                {publishedMarks.map((mark) => (
                  <option key={mark.mark_id} value={mark.mark_id}>
                    {students?.find((student) => sameId(student.student_id, mark.student_id))?.name || `Student #${mark.student_id}`}
                    {" · "}{mark.score}/{mark.max_marks ?? "—"}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="corrected-score">Corrected score</label>
              <input
                id="corrected-score"
                type="number"
                min="0"
                value={score}
                onChange={(event) => setScore(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="correction-reason">Reason</label>
              <input
                id="correction-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Why should this mark change?"
              />
            </div>
            <div className="cta-row" style={{ gridColumn: "1 / -1" }}>
              <button className="btn primary" type="submit" disabled={saving}>
                {saving ? "Sending..." : "Request correction"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="card white">
        <div className="section-label">Marks</div>
        {marksLoading || studentsLoading ? (
          <Spinner />
        ) : pager.total ? (
          <>
            {pager.pageItems.map((mark) => (
              <div key={mark.mark_id} className="listitem">
                <div className="avatar" aria-hidden="true">
                  {(students?.find((student) => sameId(student.student_id, mark.student_id))?.name || "?")[0]}
                </div>
                <div className="meta">
                  <b>{students?.find((student) => sameId(student.student_id, mark.student_id))?.name || `Student #${mark.student_id}`}</b>
                  <span>{mark.workflow_status || "draft"}</span>
                </div>
                <span>{mark.score ?? "—"}/{mark.max_marks ?? "—"}</span>
                <Pill tone={mark.workflow_status === "published" ? "ok" : "warn"}>
                  {mark.workflow_status || "draft"}
                </Pill>
              </div>
            ))}
            <Pagination {...pager} />
          </>
        ) : (
          <Empty title="No marks yet" description="Marks entered for this subject will appear here." />
        )}
      </section>

      {owns && (
        <section className="card white" style={{ marginTop: 16 }}>
          <div className="section-label">My correction requests</div>
          {asArray(requests).length ? (
            asArray(requests).map((request) => (
              <div key={request.request_id} className="listitem">
                <div className="meta">
                  <b>Request #{request.request_id}</b>
                  <span>{request.reason} · {formatDateTime(request.created_at)}</span>
                </div>
                <Pill tone={request.status === "approved" ? "ok" : "warn"}>
                  {request.status}
                </Pill>
              </div>
            ))
          ) : (
            <Empty description="You have not requested any mark corrections." />
          )}
        </section>
      )}

      <div style={{ marginTop: 16 }}>
        <Link className="btn ghost sm" to={`/teacher/classes/${classId}`}>Back to class workspace</Link>
      </div>
    </TeacherShell>
  );
}
