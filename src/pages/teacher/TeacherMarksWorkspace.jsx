import { useEffect, useMemo, useRef, useState } from "react";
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
import {
  asArray,
  classLabel,
  formatDateTime,
  sameId,
  subjectLabel,
} from "../../utils/teacherPortal";

export default function TeacherMarksWorkspace() {
  const { load, responsibilities, canTeachSubject } = useTeacherContext();
  const toast = useToast();
  // Legacy term marks are scoped by a configured academic period. The first
  // available period is only a default selection, never a fabricated term.
  const [term, setTerm] = useState("");
  const [selectedKey, setSelectedKey] = useState("");
  const [scoreDrafts, setScoreDrafts] = useState({});
  const [savingMarkId, setSavingMarkId] = useState(null);
  // One mark write at a time, across all rows. The ref closes the gap between
  // a click and the next render, and records which request owns the lock.
  const savingMarkRef = useRef(null);
  const markSaveInFlight = savingMarkId != null;
  const [correctionMark, setCorrectionMark] = useState(null);
  const [correctionScore, setCorrectionScore] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");

  const options = useMemo(() => {
    const pairs = [...asArray(load), ...asArray(responsibilities.subject_assignments)]
      .filter((row) => row.class_id != null && row.subject_id != null);
    const seen = new Set();
    const owned = pairs.filter((row) => {
      const key = `${row.class_id}:${row.subject_id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const monitored = asArray(responsibilities.class_teacher_classes)
      .filter((row) => row.class_id != null && !seen.has(`${row.class_id}:all`))
      .map((row) => ({ class_id: row.class_id, subject_id: null, labelSuffix: "All subjects (read-only)" }));
    return [...owned, ...monitored];
  }, [load, responsibilities.class_teacher_classes, responsibilities.subject_assignments]);

  useEffect(() => {
    if (!selectedKey && options.length) {
      const first = options[0];
      setSelectedKey(`${first.class_id}:${first.subject_id ?? "all"}`);
    }
  }, [options, selectedKey]);

  const selected = options.find(
    (row) => `${row.class_id}:${row.subject_id ?? "all"}` === selectedKey
  ) || null;
  const classId = selected?.class_id;
  const subjectId = selected?.subject_id ?? null;
  const owns = Boolean(subjectId && canTeachSubject(classId, subjectId));

  const { data: classes, error: classesError, refetch: refetchClasses } = useApi(() => academicsApi.listClasses(), []);
  const { data: subjects, error: subjectsError, refetch: refetchSubjects } = useApi(() => academicsApi.listSubjects(), []);
  const { data: years, error: yearsError, refetch: refetchYears } = useApi(() => academicsApi.listAcademicYears(), []);
  // Periods are year-scoped on the server; default to the school's active
  // year so the legacy term picker still reflects configured periods.
  const periodYearId = useMemo(() => {
    const yearRows = asArray(years);
    return (yearRows.find((year) => year.is_active !== false) || yearRows[0])?.year_id ?? null;
  }, [years]);
  const { data: periods, error: periodsError, refetch: refetchPeriods } = useApi(
    () => (periodYearId != null
      ? academicsApi.listAcademicPeriods(Number(periodYearId))
      : Promise.resolve([])),
    [periodYearId]
  );
  const termOptions = useMemo(
    () => (Array.isArray(periods) ? periods : []).map((period) => period.name).filter(Boolean),
    [periods]
  );

  useEffect(() => {
    if (term || !termOptions.length) return;
    setTerm(termOptions[0]);
  }, [term, termOptions]);
  const { data: students, loading: studentsLoading, error: studentsError } = useApi(
    () => (classId ? peopleApi.listStudents({ class_id: classId }) : Promise.resolve([])),
    [classId],
    { clearOnChange: true, clearOnError: true }
  );
  const { data: marks, loading: marksLoading, error: marksError, refetch: refetchMarks } = useApi(
    () => (classId && term ? marksApi.classMarks(classId, term) : Promise.resolve([])),
    [classId, term],
    { clearOnChange: true, clearOnError: true }
  );
  const { data: requests, error: requestsError, refetch: refetchRequests } = useApi(
    () => (owns ? marksApi.listMarkCorrectionRequests() : Promise.resolve([])),
    [owns]
  );

  const visibleMarks = useMemo(
    () => asArray(marks).filter((mark) => !subjectId || sameId(mark.subject_id, subjectId)),
    [marks, subjectId]
  );
  const marksReady = !marksLoading && !marksError && marks != null;

  // A draft copied from the server is not an edit. Track user edits explicitly
  // so a refetch can update untouched rows from another tab without reviving a
  // stale "dirty" value.
  const [editedMarkIds, setEditedMarkIds] = useState({});

  // An explicit scope change is the only moment when every unsaved score is
  // discarded. Refetches inside the same scope must preserve actual edits.
  useEffect(() => {
    setScoreDrafts({});
    setEditedMarkIds({});
    setCorrectionMark(null);
    setCorrectionReason("");
  }, [classId, term, subjectId]);

  useEffect(() => {
    // `clearOnChange` empties `marks` while a refetch is in flight. That is a
    // loading state, not a new scope, so it must not discard unsaved scores.
    if (marks == null) return;
    setScoreDrafts((previous) => {
      const next = {};
      for (const mark of visibleMarks) {
        next[mark.mark_id] = editedMarkIds[mark.mark_id]
          ? previous[mark.mark_id] ?? (mark.score ?? "")
          : mark.score ?? "";
      }
      return next;
    });
  }, [visibleMarks, marks, editedMarkIds]);

  const studentName = (studentId) =>
    asArray(students).find((student) => sameId(student.student_id, studentId))?.name ||
    `Student #${studentId}`;

  async function saveMark(mark) {
    if (!owns || !marksReady || mark.workflow_status === "published") return;
    if (savingMarkRef.current != null) return;
    const raw = scoreDrafts[mark.mark_id];
    if (raw === "" || raw == null || Number.isNaN(Number(raw))) {
      toast("Enter a valid score");
      return;
    }
    savingMarkRef.current = mark.mark_id;
    setSavingMarkId(mark.mark_id);
    try {
      await marksApi.upsertMark(mark.student_id, mark.subject_id, term, Number(raw));
      setEditedMarkIds((previous) => {
        const next = { ...previous };
        delete next[mark.mark_id];
        return next;
      });
      toast("Mark saved as draft");
      refetchMarks();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      // Only the request that owns the lock may release it.
      if (savingMarkRef.current === mark.mark_id) {
        savingMarkRef.current = null;
        setSavingMarkId(null);
      }
    }
  }

  function startCorrection(mark) {
    setCorrectionMark(mark);
    setCorrectionScore(mark.score == null ? "" : String(mark.score));
    setCorrectionReason("");
  }

  async function submitCorrection(event) {
    event.preventDefault();
    if (!correctionMark || correctionReason.trim().length < 3) {
      toast("Give a reason for the correction");
      return;
    }
    if (savingMarkRef.current != null) return;
    const numeric = Number(correctionScore);
    if (correctionScore === "" || Number.isNaN(numeric)) {
      toast("Enter the corrected score");
      return;
    }
    savingMarkRef.current = correctionMark.mark_id;
    setSavingMarkId(correctionMark.mark_id);
    try {
      await marksApi.createMarkCorrectionRequest({
        mark_id: correctionMark.mark_id,
        score: numeric,
        assessment_status: "present",
        reason: correctionReason.trim(),
      });
      toast("Correction request sent for approval");
      setCorrectionMark(null);
      setCorrectionReason("");
      refetchRequests();
      refetchMarks();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      if (savingMarkRef.current === correctionMark.mark_id) {
        savingMarkRef.current = null;
        setSavingMarkId(null);
      }
    }
  }

  const catalogError = apiErrorMessage(classesError || subjectsError || yearsError || periodsError);
  async function refetchCatalog() {
    if (classesError) refetchClasses();
    if (subjectsError) refetchSubjects();
    if (yearsError) refetchYears();
    if (periodsError) refetchPeriods();
  }

  const pager = usePagination(visibleMarks);

  return (
    <TeacherShell>
      <PageHeader
        title="Marks Workspace"
        subtitle="Enter marks you own and request approval before published marks change."
        badge={owns ? "Subject Teacher" : "Read-only"}
      />
      <ErrorBanner message={catalogError || studentsError || marksError || requestsError} />
      {catalogError && (
        <div style={{ marginBottom: 12 }}>
          <button type="button" className="btn ghost sm" onClick={refetchCatalog}>Retry loading periods/subjects</button>
        </div>
      )}

      <section className="card white" style={{ marginBottom: 16 }}>
        <div className="grid3">
          <div className="field">
            <label htmlFor="marks-scope">Class & subject</label>
            <select
              id="marks-scope"
              value={selectedKey}
              onChange={(event) => setSelectedKey(event.target.value)}
            >
              {options.map((row) => (
                <option key={`${row.class_id}:${row.subject_id ?? "all"}`} value={`${row.class_id}:${row.subject_id ?? "all"}`}>
                  {classLabel(row.class_id, classes)}
                  {row.subject_id ? ` · ${subjectLabel(row.subject_id, subjects)}` : ` · ${row.labelSuffix}`}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="marks-term">Term</label>
            <select
              id="marks-term"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
            >
              <option value="">Select period</option>
              {termOptions.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </div>
          <div style={{ display: "flex", alignItems: "end" }}>
            {owns ? (
              <Pill tone="ok">Your subject · drafts editable</Pill>
            ) : (
              <Pill tone="warn">Read-only monitoring · no write access</Pill>
            )}
          </div>
        </div>
      </section>

      {correctionMark && owns && (
        <form className="card white" style={{ marginBottom: 16 }} onSubmit={submitCorrection}>
          <div className="section-label">
            Request correction · {studentName(correctionMark.student_id)} · {correctionMark.score}/{correctionMark.max_marks ?? "—"}
          </div>
          <p>Published marks are never overwritten directly. An admin reviews this request.</p>
          <div className="grid2">
            <div className="field">
              <label htmlFor="marks-corrected-score">Corrected score</label>
              <input
                id="marks-corrected-score"
                type="number"
                value={correctionScore}
                onChange={(event) => setCorrectionScore(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="marks-correction-reason">Reason</label>
              <input
                id="marks-correction-reason"
                value={correctionReason}
                onChange={(event) => setCorrectionReason(event.target.value)}
                placeholder="Why should this mark change?"
              />
            </div>
          </div>
          <div className="cta-row">
            <button className="btn ghost" type="button" onClick={() => setCorrectionMark(null)}>Cancel</button>
            <button className="btn primary" type="submit" disabled={markSaveInFlight}>
              Send for approval
            </button>
          </div>
        </form>
      )}

      <section className="card white">
        <div className="section-label">Marks · {term}</div>
        {studentsLoading || marksLoading ? (
          <Spinner />
        ) : pager.total ? (
          <>
            {pager.pageItems.map((mark) => {
              const published = mark.workflow_status === "published";
              const editable = owns && !published;
              return (
                <div key={mark.mark_id} className="listitem">
                  <div className="avatar" aria-hidden="true">{studentName(mark.student_id)[0]}</div>
                  <div className="meta">
                    <b>{studentName(mark.student_id)}</b>
                    <span>{subjectLabel(mark.subject_id, subjects)} · {mark.workflow_status || "draft"}</span>
                  </div>
                  <input
                    aria-label={`Score for ${studentName(mark.student_id)}`}
                    type="number"
                    min="0"
                    max={mark.max_marks ?? undefined}
                    value={scoreDrafts[mark.mark_id] ?? ""}
                    disabled={!editable || markSaveInFlight}
                    onChange={(event) => {
                      setScoreDrafts((prev) => ({ ...prev, [mark.mark_id]: event.target.value }));
                      setEditedMarkIds((prev) => ({ ...prev, [mark.mark_id]: true }));
                    }}
                  />
                  <span>/{mark.max_marks ?? "—"}</span>
                  {editable ? (
                    <button
                      className="btn primary sm"
                      type="button"
                      disabled={markSaveInFlight}
                      onClick={() => saveMark(mark)}
                    >
                      Save
                    </button>
                  ) : published && owns ? (
                    <button className="btn ghost sm" type="button" onClick={() => startCorrection(mark)}>
                      Request correction
                    </button>
                  ) : (
                    <Pill tone="mute">Read-only</Pill>
                  )}
                </div>
              );
            })}
            <Pagination {...pager} />
          </>
        ) : (
          <Empty title="No marks yet" description="Marks for this class and term will appear here." />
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
                <Pill tone={request.status === "approved" ? "ok" : "warn"}>{request.status}</Pill>
              </div>
            ))
          ) : (
            <Empty description="You have not requested any mark corrections." />
          )}
        </section>
      )}
    </TeacherShell>
  );
}
