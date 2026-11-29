import { useEffect, useMemo, useState } from "react";
import TeacherShell from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { useTeacherContext } from "../../context/TeacherContext";
import { useToast } from "../../context/ToastContext";
import { useApi } from "../../hooks/useApi";
import * as peopleApi from "../../api/people";
import * as academicsApi from "../../api/academics";
import * as attendanceApi from "../../api/attendance";
import { apiErrorMessage } from "../../api/client";
import { Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import { asArray, classLabel, formatDateTime, sameId, subjectLabel, todayIso } from "../../utils/teacherPortal";

const STATUSES = ["Present", "Absent", "Unmarked"];

export default function TeacherAttendanceWorkspace() {
  const { user } = useAuth();
  const { load, responsibilities, canTeachSubject } = useTeacherContext();
  const toast = useToast();
  const [date, setDate] = useState(todayIso);
  const [selectedKey, setSelectedKey] = useState("");
  const [statuses, setStatuses] = useState({});
  const [saving, setSaving] = useState(false);
  const [correctionFor, setCorrectionFor] = useState(null);
  const [correctionStatus, setCorrectionStatus] = useState("Present");
  const [correctionReason, setCorrectionReason] = useState("");

  const pairs = useMemo(() => {
    const rows = [...asArray(load), ...asArray(responsibilities.subject_assignments)]
      .filter((row) => row.class_id != null && row.subject_id != null);
    const seen = new Set();
    return rows.filter((row) => {
      const key = `${row.class_id}:${row.subject_id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [load, responsibilities.subject_assignments]);

  useEffect(() => {
    if (!selectedKey && pairs.length) setSelectedKey(`${pairs[0].class_id}:${pairs[0].subject_id}`);
  }, [pairs, selectedKey]);

  const selected = pairs.find((row) => `${row.class_id}:${row.subject_id}` === selectedKey) || null;
  const classId = selected?.class_id;
  const subjectId = selected?.subject_id;
  const owns = canTeachSubject(classId, subjectId);

  const { data: classes } = useApi(() => academicsApi.listClasses(), []);
  const { data: subjects } = useApi(() => academicsApi.listSubjects(), []);
  const { data: students, loading: studentsLoading, error: studentsError } = useApi(
    () => (classId ? peopleApi.listStudents({ class_id: classId }) : Promise.resolve([])),
    [classId],
    { clearOnChange: true, clearOnError: true }
  );
  const {
    data: sheet,
    loading: sheetLoading,
    error: sheetError,
    refetch: refetchSheet,
  } = useApi(
    () => (classId ? attendanceApi.classAttendanceSheet(classId, date) : Promise.resolve([])),
    [classId, date],
    { clearOnChange: true, clearOnError: true }
  );
  const { data: corrections, error: correctionsError, refetch: refetchCorrections } = useApi(
    () => attendanceApi.attendanceCorrections(),
    []
  );

  const rows = useMemo(() => asArray(sheet), [sheet]);
  const savedStatuses = useMemo(() => {
    const next = {};
    for (const row of rows) next[row.student_id] = row.status || "Unmarked";
    return next;
  }, [rows]);
  const ownerIds = [...new Set(rows.map((row) => row.marked_by).filter((id) => id != null))];
  const ownedByMe = ownerIds.length === 0 || ownerIds.every((id) => sameId(id, user?.linkedPersonId));
  const workflow = rows[0]?.workflow_status || "draft";
  const sessionId = rows.find((row) => row.session_id)?.session_id || null;
  // Writes are only safe once both the sheet and the roster belong to the
  // currently selected class/date. useApi clears both on scope change/error,
  // and a post-save refetch puts `sheetLoading` back on, so stale rows can
  // never be saved under a new date.
  const sheetReady = !sheetLoading && !sheetError && sheet != null;
  const rosterReady = !studentsLoading && !studentsError && students != null;
  const canEdit = owns && ownedByMe && workflow === "draft" && sheetReady && rosterReady;
  const hasUnsavedStatuses = asArray(students).some(
    (student) =>
      (statuses[student.student_id] || "Unmarked") !==
      (savedStatuses[student.student_id] || "Unmarked")
  );
  const pager = usePagination(asArray(students));

  useEffect(() => {
    const next = {};
    for (const row of rows) {
      next[row.student_id] = row.status || "Unmarked";
    }
    setStatuses(next);
    setCorrectionFor(null);
  }, [classId, date, rows]);

  async function persistDraft() {
    const entries = asArray(students).map((student) => ({
      student_id: student.student_id,
      status: statuses[student.student_id] || "Unmarked",
    }));
    await attendanceApi.saveAttendanceSession({ classId, date, subjectId, entries });
  }

  async function saveDraft() {
    if (!canEdit) {
      toast("You can only edit your own draft sheets");
      return;
    }
    setSaving(true);
    try {
      await persistDraft();
      toast("Draft saved");
      refetchSheet();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitSheet() {
    if (!sessionId) {
      toast("Save a draft before submitting");
      return;
    }
    if (!canEdit) {
      toast("You can only edit your own draft sheets");
      return;
    }
    setSaving(true);
    try {
      // The submit endpoint only changes workflow state. Persist local edits
      // first so the server never submits yesterday's or previously saved
      // choices; a failed save stops the flow before submission.
      if (hasUnsavedStatuses) await persistDraft();
      await attendanceApi.submitAttendanceSession(sessionId);
      toast("Attendance submitted for approval");
      refetchSheet();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitCorrection(event) {
    event.preventDefault();
    if (!correctionFor || correctionReason.trim().length < 3) {
      toast("Give a reason for the correction");
      return;
    }
    setSaving(true);
    try {
      await attendanceApi.requestAttendanceCorrection({
        attendanceId: correctionFor.attendance_id,
        requestedStatus: correctionStatus,
        reason: correctionReason.trim(),
      });
      toast("Correction request sent for approval");
      setCorrectionFor(null);
      setCorrectionReason("");
      refetchCorrections();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <TeacherShell>
      <PageHeader
        title="Attendance Workspace"
        subtitle="Draft, submit and correct attendance without touching another teacher's sheet."
        badge={owns ? "Owner" : "Read-only"}
      />
      <ErrorBanner message={studentsError || sheetError || correctionsError} />

      <section className="card white" style={{ marginBottom: 16 }}>
        <div className="grid3">
          <div className="field">
            <label htmlFor="attendance-pair">Class & subject</label>
            <select
              id="attendance-pair"
              value={selectedKey}
              disabled={saving}
              onChange={(event) => setSelectedKey(event.target.value)}
            >
              {pairs.map((row) => (
                <option key={`${row.class_id}:${row.subject_id}`} value={`${row.class_id}:${row.subject_id}`}>
                  {classLabel(row.class_id, classes)} · {subjectLabel(row.subject_id, subjects)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="attendance-date">Date</label>
            <input
              id="attendance-date"
              type="date"
              value={date}
              disabled={saving}
              onChange={(event) => setDate(event.target.value)}
            />
          </div>
          <div style={{ display: "flex", alignItems: "end", gap: 8, flexWrap: "wrap" }}>
            <button className="btn primary" type="button" onClick={saveDraft} disabled={!canEdit || saving}>
              Save draft
            </button>
            <button className="btn ghost" type="button" onClick={submitSheet} disabled={!canEdit || !sessionId || saving}>
              Submit sheet
            </button>
          </div>
        </div>
        {!owns && (
          <Pill tone="warn">Class Teacher monitoring view — attendance writes need a subject assignment.</Pill>
        )}
        {workflow !== "draft" && (
          <p><Pill tone={workflow === "locked" ? "ok" : "warn"}>{workflow}</Pill></p>
        )}
      </section>

      <section className="card white">
        <div className="section-label">Student sheet · {date}</div>
        {studentsLoading || sheetLoading ? (
          <Spinner />
        ) : pager.total ? (
          <>
            {pager.pageItems.map((student) => {
              const row = rows.find((item) => sameId(item.student_id, student.student_id)) || {};
              const status = statuses[student.student_id] || "Unmarked";
              return (
                <div key={student.student_id} className="listitem">
                  <div className="avatar" aria-hidden="true">{student.name?.[0] || "?"}</div>
                  <div className="meta">
                    <b>{student.name}</b>
                    <span>{student.roll_number || student.admission_no || "No roll number"}</span>
                  </div>
                  <select
                    aria-label={`Attendance for ${student.name}`}
                    value={status}
                    disabled={!canEdit || saving}
                    onChange={(event) =>
                      setStatuses((prev) => ({ ...prev, [student.student_id]: event.target.value }))
                    }
                  >
                    {STATUSES.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                  {row.attendance_id && workflow === "locked" && (
                    <button
                      className="btn ghost sm"
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setCorrectionFor(row);
                        setCorrectionStatus(status);
                      }}
                    >
                      Request correction
                    </button>
                  )}
                </div>
              );
            })}
            <Pagination {...pager} />
          </>
        ) : (
          <Empty title="No students yet" description="Choose a class with enrolled students." />
        )}
      </section>

      {correctionFor && (
        <form className="card white" style={{ marginTop: 16 }} onSubmit={submitCorrection}>
          <div className="section-label">Attendance correction request</div>
          <div className="grid2">
            <div className="field">
              <label htmlFor="correction-status">Correct status</label>
              <select
                id="correction-status"
                value={correctionStatus}
                onChange={(event) => setCorrectionStatus(event.target.value)}
              >
                {STATUSES.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="correction-reason">Reason</label>
              <input
                id="correction-reason"
                value={correctionReason}
                onChange={(event) => setCorrectionReason(event.target.value)}
                placeholder="Why should this row change?"
              />
            </div>
          </div>
          <div className="cta-row">
            <button className="btn ghost" type="button" onClick={() => setCorrectionFor(null)}>Cancel</button>
            <button className="btn primary" type="submit" disabled={saving}>Send for approval</button>
          </div>
        </form>
      )}

      <section className="card white" style={{ marginTop: 16 }}>
        <div className="section-label">My attendance corrections</div>
        {asArray(corrections).length ? (
          asArray(corrections).map((request) => (
            <div key={request.request_id} className="listitem">
              <div className="meta">
                <b>Request #{request.request_id}</b>
                <span>{request.reason} · {formatDateTime(request.created_at)}</span>
              </div>
              <Pill tone={request.status === "approved" ? "ok" : "warn"}>{request.status}</Pill>
            </div>
          ))
        ) : (
          <Empty description="No attendance correction requests yet." />
        )}
      </section>
    </TeacherShell>
  );
}
