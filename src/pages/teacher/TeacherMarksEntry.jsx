import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  Eye,
  FileText,
  GraduationCap,
  Save,
  Search,
  Send,
  Target,
  TrendingUp,
  Trophy,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import TeacherShell from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import DataTable from "../../components/ui/DataTable";
import RightDrawer from "../../components/ui/RightDrawer";
import Skeleton from "../../components/ui/Skeleton";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import { ConfirmDialog, Empty, Pill, initials } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../context/ToastContext";
import { apiErrorMessage } from "../../api/client";
import * as academicsApi from "../../api/academics";
import * as marksApi from "../../api/marks";
import {
  asArray,
  assessmentLabel,
  canEnterSession,
  downloadText,
  examinationRows,
  rosterCounters,
  sameId,
} from "../../utils/teacherPortal";
import styles from "./TeacherMarksRedesign.module.css";

// Assessment states are part of the marks workflow contract, not school data.
// Academic values (years, periods, exam types, maxima, grade bands) are never
// invented here — they all come from the session payload or its catalogs.
const ASSESSMENT_STATUSES = ["present", "absent", "missing", "exempt"];

const COUNTER_CARDS = [
  ["total", "Total Students", Users, "blue"],
  ["entered", "Marks Entered", FileText, "green"],
  ["missing", "Pending", Clock, "amber"],
  ["passed", "Passed", CheckCircle2, "green"],
  ["failed", "Failed", XCircle, "red"],
  ["average", "Average", TrendingUp, "blue"],
  ["highest", "Highest", ArrowUp, "green"],
  ["lowest", "Lowest", ArrowDown, "purple"],
];

function resultTone(status) {
  const key = String(status || "").toLowerCase();
  if (key === "pass" || key === "passed") return "green";
  if (key === "fail" || key === "failed") return "red";
  return "amber";
}

function workflowBadgeTone(status) {
  const key = String(status || "").toLowerCase();
  if (key === "published" || key === "submitted" || key === "locked") return "green";
  if (key === "draft") return "amber";
  if (key === "upcoming" || key === "in_progress") return "blue";
  return "grey";
}

function statusText(status) {
  const key = String(status || "").toLowerCase().replace(/_/g, " ");
  return key ? key.replace(/\b\w/g, (char) => char.toUpperCase()) : "—";
}

function resultLabel(row) {
  const explicit = String(row?.result ?? row?.result_status ?? "").toLowerCase();
  if (explicit === "pass" || explicit === "passed") return "Passed";
  if (explicit === "fail" || explicit === "failed") return "Failed";
  const status = String(row?.status ?? row?.assessment_status ?? "").toLowerCase();
  if (status === "absent") return "Absent";
  if (status === "exempt") return "Exempt";
  if (status === "missing") return "Pending";
  return row?.score != null || row?.grade != null ? "Pending" : "Pending";
}

function badgeClass(tone) {
  if (tone === "green") return styles.badgeGreen;
  if (tone === "red") return styles.badgeRed;
  if (tone === "blue") return styles.badgeBlue;
  if (tone === "purple") return styles.badgePurple;
  return styles.badgeAmber;
}

const display = (value) => (value == null || value === "" ? "—" : String(value));
const shownCount = (value, suffix = "") => (value == null ? "—" : `${value}${suffix}`);
const idOf = (value) => (value == null || value === "" ? null : Number(value));

export default function TeacherMarksEntry() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [drafts, setDrafts] = useState({});
  const [dirtyIds, setDirtyIds] = useState({});
  const dirtyRef = useRef({});
  const [savingIds, setSavingIds] = useState({});
  const savingIdsRef = useRef({});
  const [savingAll, setSavingAll] = useState(false);
  const [submitPrompt, setSubmitPrompt] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [correctionRow, setCorrectionRow] = useState(null);
  const [correctionValue, setCorrectionValue] = useState("");
  const [correctionStatus, setCorrectionStatus] = useState("present");
  const [correctionReason, setCorrectionReason] = useState("");
  const [savingCorrection, setSavingCorrection] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [resultFilter, setResultFilter] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [submittingPrep, setSubmittingPrep] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const entryInputRefs = useRef({});
  const pendingFocusRef = useRef(null);
  const [importFile, setImportFile] = useState(null);
  const importFileRef = useRef(importFile);
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [downloading, setDownloading] = useState("");

  useEffect(() => {
    importFileRef.current = importFile;
  }, [importFile]);

  const {
    data: examData,
    loading: examsLoading,
    error: examsError,
    refetch: refetchExams,
  } = useApi(() => marksApi.teacherExaminations(), []);
  const {
    data: roster,
    loading: rosterLoading,
    error: rosterError,
    refetch: refetchRoster,
    setData: setRoster,
  } = useApi(
    () => (sessionId ? marksApi.sessionRoster(sessionId) : Promise.resolve(null)),
    [sessionId],
    { clearOnChange: false, clearOnError: true }
  );

  const sessionRow = useMemo(
    () => examinationRows(examData).find((row) => sameId(row.session_id, sessionId)) || null,
    [examData, sessionId]
  );
  const examination = useMemo(
    () => asArray(examData?.examinations).find(
      (exam) => asArray(exam.sessions).some((row) => sameId(row.session_id, sessionId))
    ) || null,
    [examData, sessionId]
  );
  const gradeMode = String(roster?.result_format || sessionRow?.result_format || "").toLowerCase() === "grade";
  const gradeScaleId = roster?.grade_scale_id ?? sessionRow?.grade_scale_id ?? null;
  const { data: gradeLevels } = useApi(
    () => (gradeMode && gradeScaleId != null
      ? academicsApi.listGradeLevels(gradeScaleId)
      : Promise.resolve([])),
    [gradeMode, gradeScaleId]
  );
  const gradeOptions = useMemo(
    () => asArray(gradeLevels).map((row) => row.label).filter((label) => label != null && label !== ""),
    [gradeLevels]
  );

  const canEdit = Boolean(sessionRow && canEnterSession(sessionRow));
  const workflow = sessionRow?.workflow_status || roster?.students?.[0]?.workflow_status || "";
  const counters = useMemo(() => rosterCounters(roster), [roster]);
  const allStudents = useMemo(() => asArray(roster?.students), [roster]);
  const students = useMemo(() => {
    const query = studentSearch.trim().toLocaleLowerCase();
    return allStudents.filter((row) => {
      if (statusFilter && String(row.assessment_status ?? "").toLowerCase() !== statusFilter) return false;
      if (resultFilter) {
        const label = resultLabel(row).toLowerCase();
        if (label !== resultFilter) return false;
      }
      if (!query) return true;
      return [row.name, row.admission_no]
        .some((value) => String(value ?? "").toLocaleLowerCase().includes(query));
    });
  }, [allStudents, studentSearch, statusFilter, resultFilter]);
  const assessmentStatuses = useMemo(() => {
    const values = new Set(ASSESSMENT_STATUSES);
    for (const row of allStudents) {
      if (row.assessment_status) values.add(String(row.assessment_status));
    }
    return [...values];
  }, [allStudents]);
  const missingRows = useMemo(
    () => allStudents.filter((row) => String(row.status ?? row.assessment_status ?? "").toLowerCase() === "missing"),
    [allStudents]
  );
  const dirtyCount = Object.keys(dirtyIds).length;
  // The roster briefly clears while a save refetches it. Use a stable key so
  // that flicker cannot reset pagination and cancel a cross-page keyboard move.
  const rosterResetKey = `${sessionId}|${studentSearch}|${statusFilter}|${resultFilter}`;
  const rosterPager = usePagination(students, pageSize, rosterResetKey);
  useEffect(() => {
    pendingFocusRef.current = null;
  }, [sessionId, studentSearch, statusFilter, resultFilter, pageSize]);

  // A keyboard move onto a row on another page must wait for that input to
  // mount before it can take focus.
  useEffect(() => {
    const targetId = pendingFocusRef.current;
    if (targetId == null) return;
    const input = entryInputRefs.current[targetId];
    if (!input) return;
    input.focus();
    pendingFocusRef.current = null;
  }, [rosterPager.page, students]);
  const previewInvalid = Number(preview?.summary?.invalid) || 0;
  const previewValid = Boolean(preview?.batch_id) && previewInvalid === 0;

  useEffect(() => {
    dirtyRef.current = {};
    setDrafts({});
    setDirtyIds({});
    setPreview(null);
    setImportFile(null);
    setCorrectionRow(null);
    setRoster(null);
  }, [sessionId, setRoster]);

  useEffect(() => {
    if (roster == null) return;
    setDrafts((previous) => {
      const next = {};
      for (const row of asArray(roster.students)) {
        const key = row.student_id;
        const serverValue = gradeMode ? row.grade ?? "" : row.score ?? "";
        const isDirty = dirtyRef.current[key];
        next[key] = {
          status: isDirty ? (previous[key]?.status ?? row.assessment_status ?? "present") : (row.assessment_status || "present"),
          value: isDirty ? (previous[key]?.value ?? serverValue) : serverValue,
        };
      }
      return next;
    });
  }, [roster, gradeMode]);

  const [revisions, setRevisions] = useState({});
  const revisionsRef = useRef({});

  function markDirty(studentId, patch) {
    const rev = (revisionsRef.current[studentId] || 0) + 1;
    revisionsRef.current[studentId] = rev;
    setRevisions((prev) => ({ ...prev, [studentId]: rev }));

    const key = dirtyRef.current[studentId] ? drafts[studentId] || {} : {};
    dirtyRef.current[studentId] = true;
    setDrafts((previous) => ({ ...previous, [studentId]: { ...key, ...previous[studentId], ...patch } }));
    setDirtyIds({ ...dirtyRef.current });
  }

  function clearDirty(studentId, revision) {
    if (revisionsRef.current[studentId] !== revision) return;
    delete dirtyRef.current[studentId];
    setDirtyIds({ ...dirtyRef.current });
  }

  function clearAllDirty() {
    dirtyRef.current = {};
    setDirtyIds({});
  }

  function rowEditable(row) {
    return canEdit && String(row.workflow_status || "draft").toLowerCase() === "draft" && !row.is_withheld;
  }

  // Keyboard grid: Enter saves the active row and moves to the next editable
  // score; arrows move between rows. Tab keeps its native cell-to-cell order.
  function focusEntry(target) {
    if (!target) return;
    // Pagination is over all filtered students, not just the editable ones.
    const studentIndex = students.findIndex((candidate) => candidate.student_id === target.student_id);
    const targetPage = Math.floor(Math.max(0, studentIndex) / pageSize) + 1;
    if (targetPage !== rosterPager.page) {
      pendingFocusRef.current = target.student_id;
      rosterPager.setPage(targetPage);
      return;
    }
    entryInputRefs.current[target.student_id]?.focus();
  }

  async function handleEntryKey(event, row) {
    if (!["Enter", "ArrowDown", "ArrowUp"].includes(event.key)) return;
    const editable = students.filter((candidate) => rowEditable(candidate));
    const index = editable.findIndex((candidate) => candidate.student_id === row.student_id);
    if (index < 0) return;
    event.preventDefault();
    if (event.key === "Enter") {
      // Save first: the roster refetch remounts the inputs, so moving focus
      // before the save settles would leave focus on a detached element.
      await saveRow(row, true);
      focusEntry(editable[index + 1]);
      return;
    }
    const delta = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex = Math.max(0, Math.min(editable.length - 1, index + delta));
    if (nextIndex !== index) focusEntry(editable[nextIndex]);
  }

  function validateEntry(row, draft) {
    const status = String(draft?.status || "present").toLowerCase();
    if (status !== "present") return { assessment_status: status };
    const value = draft?.value ?? "";
    if (gradeMode) {
      const gradeLabel = String(value).trim();
      if (!gradeLabel) return { error: "Enter a grade from this examination's scale" };
      return { assessment_status: status, grade_label: gradeLabel };
    }
    const raw = String(value).trim();
    if (raw === "") return { error: "Enter a score" };
    const score = Number(raw);
    if (!Number.isInteger(score) || score < 0) return { error: "Enter a whole score of 0 or more" };
    const max = Number(row.max_marks ?? roster?.max_marks);
    if (Number.isFinite(max) && score > max) return { error: `Score cannot exceed ${max}` };
    return { assessment_status: status, score };
  }

  async function saveRow(row, quiet = false) {
    if (!rowEditable(row) || savingIdsRef.current[row.student_id]) return false;
    const draft = drafts[row.student_id] || { status: "present", value: "" };
    const validated = validateEntry(row, draft);
    if (validated.error) {
      if (!quiet) toast(validated.error);
      return false;
    }
    // Synchronously mark this row as saving to prevent duplicate concurrent saves
    savingIdsRef.current[row.student_id] = true;
    setSavingIds((previous) => ({ ...previous, [row.student_id]: true }));
    const savedRevision = revisionsRef.current[row.student_id];
    try {
      if (row.mark_id != null) {
        await marksApi.updateSessionMark(row.mark_id, validated);
      } else {
        await marksApi.createSessionMark({
          session_id: idOf(sessionId),
          student_id: idOf(row.student_id),
          subject_id: idOf(row.subject_id ?? roster?.subject_id ?? sessionRow?.subject_id),
          ...validated,
        });
      }
      clearDirty(row.student_id, savedRevision);
      if (!quiet) toast("Draft saved");
      await refetchRoster();
      return true;
    } catch (error) {
      if (!quiet) toast(apiErrorMessage(error));
      return false;
    } finally {
      delete savingIdsRef.current[row.student_id];
      setSavingIds((previous) => {
        const next = { ...previous };
        delete next[row.student_id];
        return next;
      });
    }
  }

  async function saveAllDrafts() {
    if (!canEdit || !dirtyCount || savingAll) return;
    setSavingAll(true);
    try {
      // Capture draft snapshots at the start to prevent race conditions
      // with roster refetches that would reset drafts mid-save
      const savedSnapshots = {};
      for (const row of allStudents) {
        if (!dirtyRef.current[row.student_id]) continue;
        savedSnapshots[row.student_id] = {
          draft: drafts[row.student_id] || { status: "present", value: "" },
          revision: revisionsRef.current[row.student_id],
        };
      }
      let savedAny = false;
      const writeRow = async (row) => {
        const snapshot = savedSnapshots[row.student_id];
        const draft = snapshot.draft;
        const savedRevision = snapshot.revision;
        const validated = validateEntry(row, draft);
        if (validated.error) {
          toast("Fix the highlighted draft before saving all rows");
          return false;
        }
        savingIdsRef.current[row.student_id] = true;
        setSavingIds((previous) => ({ ...previous, [row.student_id]: true }));
        try {
          if (row.mark_id != null) {
            await marksApi.updateSessionMark(row.mark_id, validated);
          } else {
            await marksApi.createSessionMark({
              session_id: idOf(sessionId),
              student_id: idOf(row.student_id),
              subject_id: idOf(row.subject_id ?? roster?.subject_id ?? sessionRow?.subject_id),
              ...validated,
            });
          }
          clearDirty(row.student_id, savedRevision);
          savedAny = true;
          return true;
        } catch (error) {
          toast(apiErrorMessage(error));
          return false;
        } finally {
          delete savingIdsRef.current[row.student_id];
          setSavingIds((previous) => {
            const next = { ...previous };
            delete next[row.student_id];
            return next;
          });
        }
      };
      // The bulk path honors the same per-row exclusion as saveRow: never a
      // second concurrent write for a student that already has one in flight.
      const busyRows = [];
      let aborted = false;
      for (const row of allStudents) {
        if (!dirtyRef.current[row.student_id]) continue;
        if (savingIdsRef.current[row.student_id]) {
          busyRows.push(row);
          continue;
        }
        if (!(await writeRow(row))) {
          aborted = true;
          break;
        }
      }
      // Rows skipped above had an inline save in flight. That save has
      // settled by now: the row is either clean (already saved) or still
      // dirty and safe to write once its saving marker is gone.
      for (const row of busyRows) {
        if (aborted) break;
        if (!dirtyRef.current[row.student_id]) continue;
        if (savingIdsRef.current[row.student_id]) continue;
        if (!(await writeRow(row))) break;
      }
      const stillSaving = busyRows.some(
        (row) => dirtyRef.current[row.student_id] && savingIdsRef.current[row.student_id],
      );
      if (stillSaving) toast("Some rows were still saving — try again in a moment");
      if (savedAny) {
        // Created marks leave mark_id null until the roster refreshes, and
        // counters/results stay stale. Refresh even after a partial failure;
        // the reconciliation preserves drafts that remain dirty.
        await refetchRoster();
        refetchExams();
        if (!aborted && !stillSaving) toast("All drafts saved");
      }
    } finally {
      setSavingAll(false);
    }
  }

  async function submitSession() {
    setSubmitting(true);
    setSubmitPrompt(false);
    try {
      const submitted = await marksApi.submitSessionMarks(sessionId);
      const missing = asArray(submitted?.missing_student_ids);
      clearAllDirty();
      toast(missing.length
        ? `Submitted · missing: ${missing.join(", ")}`
        : "Marks submitted for review");
      await Promise.all([refetchRoster(), refetchExams()]);
    } catch (error) {
      toast(apiErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function requestSubmit() {
    if (!canEdit || submitting || savingAll || submittingPrep) return;
    setSubmittingPrep(true);
    try {
      if (dirtyCount) {
        for (const row of allStudents) {
          if (!dirtyRef.current[row.student_id]) continue;
          const saved = await saveRow(row, true);
          if (!saved) {
            toast("Save or correct every edited row before submitting");
            return;
          }
        }
        await refetchExams();
      }
      const updatedRoster = await refetchRoster();
      const updatedMissing = (updatedRoster?.students || []).filter((row) => String(row.status ?? row.assessment_status ?? "").toLowerCase() === "missing");
      if (updatedMissing.length || Number(updatedRoster?.summary?.missing) > 0) {
        setSubmitPrompt(true);
        return;
      }
      await submitSession();
    } finally {
      setSubmittingPrep(false);
    }
  }

  // Review must describe exactly what Submit would send. Commit any pending
  // drafts and refresh the roster first; never open the drawer on a failed save.
  // An in-flight import commit owns the roster until its refresh completes.
  async function openReview() {
    if (!canEdit || reviewing || savingAll || submitting || committing) return;
    setReviewing(true);
    try {
      if (dirtyCount) {
        for (const row of allStudents) {
          if (!dirtyRef.current[row.student_id]) continue;
          const saved = await saveRow(row, true);
          if (!saved) {
            toast("Save or correct every edited row before reviewing");
            return;
          }
        }
        await refetchExams();
      }
      await refetchRoster();
      setReviewOpen(true);
    } catch (error) {
      toast(apiErrorMessage(error));
    } finally {
      setReviewing(false);
    }
  }

  function openCorrection(row) {
    setCorrectionRow(row);
    setCorrectionValue(gradeMode ? row.grade ?? "" : row.score ?? "");
    setCorrectionStatus(row.assessment_status || "present");
    setCorrectionReason("");
  }

  async function submitCorrection(event) {
    event.preventDefault();
    if (!correctionRow?.mark_id || savingCorrection) return;
    if (correctionReason.trim().length < 3) {
      toast("Give a reason of at least 3 characters");
      return;
    }
    const validated = validateEntry(correctionRow, {
      status: correctionStatus,
      value: correctionValue,
    });
    if (validated.error) {
      toast(validated.error);
      return;
    }
    setSavingCorrection(true);
    try {
      await marksApi.createMarkCorrectionRequest({
        mark_id: correctionRow.mark_id,
        ...validated,
        reason: correctionReason.trim(),
      });
      toast("Correction request sent for review");
      setCorrectionRow(null);
      setCorrectionReason("");
    } catch (error) {
      toast(apiErrorMessage(error));
    } finally {
      setSavingCorrection(false);
    }
  }

  async function downloadTemplate() {
    setDownloading("template");
    try {
      const text = await marksApi.importTemplate(sessionId);
      downloadText(`marks-session-${sessionId}.csv`, typeof text === "string" ? text : "");
      toast("Template downloaded");
    } catch (error) {
      toast(apiErrorMessage(error));
    } finally {
      setDownloading("");
    }
  }

  async function exportMarks() {
    setDownloading("export");
    try {
      const text = await marksApi.exportSessionMarks(sessionId);
      downloadText(`marks-session-${sessionId}.csv`, typeof text === "string" ? text : "");
      toast("Marks exported");
    } catch (error) {
      toast(apiErrorMessage(error));
    } finally {
      setDownloading("");
    }
  }

  async function previewUpload(event) {
    event.preventDefault();
    if (!importFile || !canEdit || previewing) return;
    const currentFile = importFile;
    const currentSessionId = sessionId;
    setPreviewing(true);
    try {
      const result = await marksApi.previewImport(currentSessionId, currentFile);
      // Discard preview responses for a replaced file or changed session.
      if (importFileRef.current !== currentFile || sessionId !== currentSessionId) {
        return;
      }
      setPreview(result || null);
      if (Number(result?.summary?.invalid) > 0) {
        toast("Preview contains invalid rows. Fix the file and preview again.");
      }
    } catch (error) {
      if (importFileRef.current !== currentFile || sessionId !== currentSessionId) {
        return;
      }
      setPreview(null);
      toast(apiErrorMessage(error));
    } finally {
      setPreviewing(false);
    }
  }

  async function commitPreview() {
    if (!previewValid || committing) return;
    setCommitting(true);
    try {
      const result = await marksApi.commitImport(preview.batch_id);
      toast(`Import applied${result?.applied != null ? ` · ${result.applied} rows` : ""}`);
      setPreview(null);
      setImportFile(null);
      await Promise.all([refetchRoster(), refetchExams()]);
    } catch (error) {
      toast(apiErrorMessage(error));
    } finally {
      setCommitting(false);
    }
  }

  function renderSessionStrip() {
    const items = [
      [CalendarDays, "Academic Year", examination?.academic_year || sessionRow?.academic_year],
      [GraduationCap, "Academic Period", examination?.academic_period || sessionRow?.academic_period],
      [Users, "Class", sessionRow?.class_name || roster?.class_id],
      [BookOpen, "Subject", sessionRow?.subject_name || roster?.subject_id],
      [Trophy, "Maximum Marks", roster?.max_marks ?? sessionRow?.max_marks],
      [Target, "Passing Marks", roster?.passing_marks ?? sessionRow?.passing_marks],
    ];
    return (
      <section className={styles.sessionStrip} aria-label="Examination session details">
        <div className={styles.sessionName}>
          <ClipboardList size={18} aria-hidden="true" />
          <span>{display(examination?.name || sessionRow?.examination_name)}</span>
        </div>
        <div className={styles.sessionMetaItems}>
          {items.map(([Icon, label, value]) => (
            <div key={label} className={styles.metaItem}>
              <Icon size={18} className={styles.metaIcon} aria-hidden="true" />
              <span className={styles.metaText}>
                <span className={styles.metaLabel}>{label}</span>
                <span className={styles.metaValue}>{display(value)}</span>
              </span>
            </div>
          ))}
          <div className={styles.metaItem}>
            <span className={styles.metaText}>
              <span className={styles.metaLabel}>Status</span>
              <span className={styles.metaValue}>
                <span className={`${styles.badge} ${badgeClass(workflowBadgeTone(workflow))}`}>{statusText(workflow || "draft")}</span>
              </span>
            </span>
          </div>
        </div>
      </section>
    );
  }

  function renderCounters() {
    return (
      <section className={styles.statGridEntry} aria-label="Marks entry summary">
        {COUNTER_CARDS.map(([key, label, Icon, tone]) => (
          <article key={key} className={styles.statCard} data-tone={tone}>
            <span className={styles.statIcon}>
              <Icon size={18} strokeWidth={2.2} aria-hidden="true" />
            </span>
            <span className={styles.statBody}>
              <span className={styles.statLabel}>{label}</span>
              <strong className={styles.statValue}>{shownCount(counters[key])}</strong>
            </span>
          </article>
        ))}
      </section>
    );
  }

  function renderRoster() {
    // Only show skeleton on initial load, not during background refresh after a save.
    if ((rosterLoading || examsLoading) && roster == null) return <Skeleton lines={8} label="Loading marks roster" />;
    if (rosterError || examsError) {
      return (
        <div className={styles.errorBlock} role="alert">
          <span>{rosterError || examsError}</span>
          <button type="button" className="btn ghost sm" onClick={() => { refetchRoster(); refetchExams(); }}>
            Retry
          </button>
        </div>
      );
    }
    if (!students.length) {
      return <Empty title="No students in this session" description="The roster returned by the server is empty." />;
    }
    return (
      <DataTable label="Marks entry roster" className={styles.tableScroll}>
        <table className={`${styles.table} ${styles.denseTable} ${styles.stickyHead}`}>
          <thead>
            <tr>
              <th className={styles.indexCell}>#</th>
              <th>Roll No.</th>
              <th>Student</th>
              <th>Admission No.</th>
              <th className={styles.numeric}>Maximum Marks</th>
              <th className={styles.numeric}>Obtained Marks <span className={styles.requiredMark} aria-hidden="true">*</span></th>
              <th>Grade</th>
              <th>Result</th>
              <th>Remarks</th>
            </tr>
          </thead>
          <tbody>
            {/* Review saves drafts asynchronously, so lock draft inputs while it
                runs; otherwise a newer edit can be overwritten by an older save. */}
            {rosterPager.pageItems.map((row, index) => {
              const editable = rowEditable(row);
              const draft = drafts[row.student_id] || { status: "present", value: "" };
              const isDirty = Boolean(dirtyIds[row.student_id]);
              const isSaving = Boolean(savingIds[row.student_id]);
              const label = resultLabel(row);
              const failing = label.toLowerCase() === "failed";
              // A status-only edit is dirty too, so the inline save button must
              // not live inside the present-only score-input branch.
              const saveButton = editable && isDirty ? (
                <button
                  type="button"
                  className={styles.inlineSave}
                  disabled={isSaving || reviewing}
                  aria-label={`Save ${row.name}`}
                  onClick={() => saveRow(row)}
                >
                  {isSaving ? "…" : "Save"}
                </button>
              ) : null;
              // The roster has no roll-number field. Never derive one from the
              // filtered page position — a searched student would change roll no.
              const rollNo = display(row.roll_no ?? row.roll_number ?? row.roll ?? row.rollNumber);
              return (
                <tr key={row.student_id}>
                  <td className={styles.indexCell}>{rosterPager.start + index + 1}</td>
                  <td>{rollNo}</td>
                  <td>
                    <div className={styles.studentCell}>
                      <span className={styles.avatar}>{initials(row.name || "?")}</span>
                      <span className={styles.studentNameWrap}>
                        <strong>{display(row.name || `Student #${row.student_id}`)}</strong>
                        {row.is_withheld && <span className={styles.muted}>Withheld</span>}
                      </span>
                    </div>
                  </td>
                  <td>{display(row.admission_no)}</td>
                  <td className={styles.numeric}>{display(row.max_marks ?? roster?.max_marks)}</td>
                  <td className={styles.numeric}>
                    {editable && String(draft.status).toLowerCase() === "present" ? (
                      <span className={styles.scoreWrap}>
                        {gradeMode ? (
                          <input
                            className={`${styles.cellInput} ${styles.scoreInput}`}
                            aria-label={`Grade for ${row.name}`}
                            list={gradeOptions.length ? "marks-grade-options" : undefined}
                            value={draft.value}
                            disabled={reviewing || submittingPrep || savingAll}
                            ref={(node) => { entryInputRefs.current[row.student_id] = node; }}
                            onKeyDown={(event) => handleEntryKey(event, row)}
                            onChange={(event) => markDirty(row.student_id, { value: event.target.value })}
                          />
                        ) : (
                          <input
                            className={`${styles.cellInput} ${styles.scoreInput} ${failing ? styles.scoreInputInvalid : ""}`}
                            type="number"
                            min="0"
                            max={row.max_marks ?? roster?.max_marks ?? undefined}
                            aria-label={`Score for ${row.name}`}
                            value={draft.value}
                            disabled={reviewing || submittingPrep || savingAll}
                            ref={(node) => { entryInputRefs.current[row.student_id] = node; }}
                            onKeyDown={(event) => handleEntryKey(event, row)}
                            onChange={(event) => markDirty(row.student_id, { value: event.target.value })}
                          />
                        )}
                        {saveButton}
                      </span>
                    ) : (
                      <span className={styles.scoreWrap}>
                        <span className={failing ? styles.scoreInvalidText : undefined}>
                          {display(gradeMode ? row.grade : row.score)}
                        </span>
                        {saveButton}
                      </span>
                    )}
                  </td>
                  <td>
                    {row.grade ? (
                      <span className={`${styles.badge} ${styles.badgeBlue}`}>{row.grade}</span>
                    ) : (
                      <span className={styles.muted}>—</span>
                    )}
                  </td>
                  <td>
                    {editable ? (
                      <span className={styles.resultCell}>
                        <select
                          className={styles.statusSelect}
                          aria-label={`Assessment status for ${row.name}`}
                          value={draft.status}
                          disabled={reviewing || submittingPrep || savingAll}
                          onChange={(event) => markDirty(row.student_id, { status: event.target.value })}
                        >
                          {assessmentStatuses.map((status) => (
                            <option key={status} value={status}>{assessmentLabel(status)}</option>
                          ))}
                        </select>
                        {String(draft.status).toLowerCase() === "present" && (
                          <span className={`${styles.badge} ${badgeClass(resultTone(label))}`}>{label}</span>
                        )}
                      </span>
                    ) : (
                      <span className={styles.resultCell}>
                        <span className={`${styles.badge} ${badgeClass(resultTone(label))}`}>{label}</span>
                        {String(row.workflow_status).toLowerCase() === "published" && row.mark_id != null && (
                          <button
                            type="button"
                            className={styles.inlineSave}
                            disabled={reviewing || submittingPrep || savingAll}
                            onClick={() => openCorrection(row)}
                          >
                            Request correction
                          </button>
                        )}
                      </span>
                    )}
                  </td>
                  <td className={styles.muted}>{display(row.remarks)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {gradeOptions.length > 0 && (
          <datalist id="marks-grade-options">
            {gradeOptions.map((label) => <option key={label} value={label} />)}
          </datalist>
        )}
      </DataTable>
    );
  }

  function renderToolbar() {
    return (
      <div className={styles.entryToolbar} role="search" aria-label="Filter students">
        <div className={styles.searchField}>
          <Search size={16} aria-hidden="true" />
          <input
            className={styles.searchInput}
            type="search"
            value={studentSearch}
            placeholder="Search by student name or admission no..."
            aria-label="Search student"
            onChange={(event) => setStudentSearch(event.target.value)}
          />
        </div>
        <select
          className={styles.toolbarSelect}
          aria-label="Filter by assessment status"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="">All Students</option>
          {assessmentStatuses.map((status) => (
            <option key={status} value={status}>{assessmentLabel(status)}</option>
          ))}
        </select>
        <select
          className={styles.toolbarSelect}
          aria-label="Filter by result"
          value={resultFilter}
          onChange={(event) => setResultFilter(event.target.value)}
        >
          <option value="">Result: All</option>
          <option value="passed">Result: Passed</option>
          <option value="failed">Result: Failed</option>
          <option value="pending">Result: Pending</option>
        </select>
        <div className={styles.toolbarRight}>
          <button
            type="button"
            className="btn ghost"
            disabled={!canEdit || reviewing}
            onClick={() => setShowImport((open) => !open)}
          >
            <Upload size={16} aria-hidden="true" />
            Import Marks
          </button>
          <button type="button" className="btn ghost" disabled={Boolean(downloading)} onClick={exportMarks}>
            <Download size={16} aria-hidden="true" />
            {downloading === "export" ? "Exporting…" : "Export"}
          </button>
        </div>
      </div>
    );
  }

  function renderFooterActions() {
    return (
      <div className={styles.entryFooter}>
        <button
          type="button"
          className="btn ghost"
          disabled={!canEdit || !dirtyCount || savingAll || reviewing}
          onClick={saveAllDrafts}
        >
          <Save size={16} aria-hidden="true" />
          {savingAll ? "Saving…" : "Save Draft"}
        </button>
        <button
          type="button"
          className="btn ghost"
          disabled={!canEdit || reviewing || savingAll || submitting || committing}
          onClick={openReview}
        >
          <Eye size={16} aria-hidden="true" />
          {reviewing ? "Reviewing…" : "Review Marks"}
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!canEdit || submitting || savingAll || reviewing}
          onClick={requestSubmit}
        >
          <Send size={16} aria-hidden="true" />
          {submitting ? "Submitting…" : "Submit Marks"}
        </button>
      </div>
    );
  }

  function renderImportPanel() {
    if (!canEdit) return null;
    return (
      <section className={styles.panel} aria-label="Bulk marks import">
        <div className={styles.panelHeader}>
          <div>
            <h2 className={styles.panelTitle}>Bulk import</h2>
            <p className={styles.panelSubtitle}>Preview every row first; nothing is written until you commit.</p>
          </div>
          <div className={styles.toolbar}>
            <button type="button" className="btn ghost sm" disabled={Boolean(downloading)} onClick={downloadTemplate}>
              {downloading === "template" ? "Downloading…" : "Download template"}
            </button>
            <button type="button" className="btn ghost sm" disabled={Boolean(downloading)} onClick={exportMarks}>
              {downloading === "export" ? "Exporting…" : "Export CSV"}
            </button>
          </div>
        </div>
        <form className={styles.importPanel} onSubmit={previewUpload}>
          <div className={styles.field}>
            <label htmlFor="marks-import-file">CSV file</label>
            <input
              id="marks-import-file"
              className={styles.fileInput}
              type="file"
              accept=".csv,text/csv"
              disabled={reviewing || submittingPrep || savingAll}
              onChange={(event) => {
                setImportFile(event.target.files?.[0] || null);
                setPreview(null);
              }}
            />
          </div>
          <div className={styles.toolbar}>
            <button type="submit" className="btn ghost sm" disabled={!importFile || previewing || reviewing}>
              {previewing ? "Checking…" : "Preview import"}
            </button>
            <button
              type="button"
              className="btn primary sm"
              disabled={!previewValid || committing || reviewing || submittingPrep}
              onClick={commitPreview}
            >
              {committing ? "Committing…" : "Commit valid rows"}
            </button>
          </div>
        </form>
        {preview && (
          <div className={styles.drawerStack}>
            <div className={styles.previewGrid}>
              {Object.entries(preview.summary || {}).map(([label, value]) => (
                <div key={label} className={styles.previewCell}>
                  <span className={styles.detailLabel}>{label}</span>
                  <strong className={styles.detailValue}>{shownCount(value)}</strong>
                </div>
              ))}
            </div>
            {!!asArray(preview.rows).length && (
              <DataTable label="Import preview">
                <table className={`${styles.table} ${styles.denseTable}`}>
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Verdict</th>
                      <th>Issues</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => (
                      <tr key={row.row_no}>
                        <td>{display(row.row_no)}</td>
                        <td><Pill tone={row.verdict === "valid" ? "ok" : row.verdict === "warning" ? "warn" : "danger"}>{display(row.verdict)}</Pill></td>
                        <td>{asArray(row.errors).join(", ") || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DataTable>
            )}
            {previewInvalid > 0 && (
              <div className={styles.notice}>
                This batch has invalid rows. Commit is disabled until the file is corrected and previewed again.
              </div>
            )}
          </div>
        )}
      </section>
    );
  }

  if (!examsLoading && !rosterLoading && !sessionRow && !examsError) {
    return (
      <TeacherShell>
        <PageHeader title="Marks Entry" subtitle="This session is not in your assigned scope." />
        <Empty title="Session unavailable" description="Open Marks & Examinations to choose one of your sessions.">
          <button type="button" className="btn primary" onClick={() => navigate("/teacher/academics/marks")}>
            Back to Marks & Examinations
          </button>
        </Empty>
      </TeacherShell>
    );
  }

  return (
    <TeacherShell>
      <div className={styles.page}>
        <header className={styles.pageHeader}>
          <div className={styles.headerTitleWrap}>
            <span className={styles.headerIcon}>
              <ClipboardList size={26} strokeWidth={2} aria-hidden="true" />
            </span>
            <div>
              <h1 className={styles.pageTitle}>Marks Entry</h1>
            </div>
          </div>
          <button
            type="button"
            className="btn ghost"
            onClick={() => navigate("/teacher/academics/marks")}
          >
            Back to Marks &amp; Examinations
          </button>
        </header>
        {!canEdit && !examsLoading && !rosterLoading && (
          <div className={styles.readOnlyBanner}>
            This session is read-only. Published rows can be proposed for correction; a teacher never decides requests.
          </div>
        )}
        {renderSessionStrip()}
        {renderCounters()}

        <section className={styles.panel} aria-label="Marks grid">
          {renderToolbar()}
          {renderRoster()}
          <Pagination
            {...rosterPager}
            label="students"
            pageSizeOptions={[10, 25, 50]}
            onPageSizeChange={(size) => setPageSize(size)}
            alwaysShow
          />
        </section>

        {renderFooterActions()}

        {showImport && renderImportPanel()}
      </div>

      <ConfirmDialog
        open={submitPrompt}
        title="Students are still missing marks"
        message={
          `${
            missingRows.length
              ? missingRows.map((row) => row.name || `Student #${row.student_id}`).join(", ")
              : `${roster?.summary?.missing} students`
          } have no recorded entry. Missing marks are not treated as zero — set Absent or Exempt if they did not sit the exam, or submit anyway to leave them missing.`
        }
        confirmLabel="Submit anyway"
        destructive={false}
        onCancel={() => setSubmitPrompt(false)}
        onConfirm={submitSession}
      />

      {correctionRow && (
        <RightDrawer open
          title="Request a mark correction"
          description={`${display(correctionRow.name)} · ${display(correctionRow.subject_name || sessionRow?.subject_name)}`}
          onClose={() => setCorrectionRow(null)}
        >
          <form className={styles.drawerStack} onSubmit={submitCorrection}>
            <div className={styles.notice}>
              Your proposed value is recorded as a request. The mark stays unchanged until an authorized admin reviews it.
            </div>
            <div className={styles.detailGrid}>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>Current</span>
                <span className={styles.detailValue}>
                  {display(gradeMode ? correctionRow.grade : correctionRow.score)}
                </span>
              </div>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>Maximum</span>
                <span className={styles.detailValue}>{display(correctionRow.max_marks ?? roster?.max_marks)}</span>
              </div>
            </div>
            <div className={styles.field}>
              <label htmlFor="correction-status">Assessment status</label>
              <select
                id="correction-status"
                value={correctionStatus}
                onChange={(event) => setCorrectionStatus(event.target.value)}
              >
                {assessmentStatuses.map((status) => (
                  <option key={status} value={status}>{assessmentLabel(status)}</option>
                ))}
              </select>
            </div>
            {String(correctionStatus).toLowerCase() === "present" && (
              <div className={styles.field}>
                <label htmlFor="correction-value">{gradeMode ? "Corrected grade" : "Corrected score"}</label>
                <input
                  id="correction-value"
                  type={gradeMode ? "text" : "number"}
                  list={gradeMode && gradeOptions.length ? "marks-grade-options" : undefined}
                  value={correctionValue}
                  onChange={(event) => setCorrectionValue(event.target.value)}
                />
              </div>
            )}
            <div className={styles.field}>
              <label htmlFor="correction-reason">Reason</label>
              <textarea
                id="correction-reason"
                rows={4}
                value={correctionReason}
                onChange={(event) => setCorrectionReason(event.target.value)}
              />
            </div>
            <div className={styles.footerActions}>
              <button type="button" className="btn ghost" onClick={() => setCorrectionRow(null)}>Cancel</button>
              <button type="submit" className="btn primary" disabled={savingCorrection}>
                {savingCorrection ? "Sending…" : "Send request"}
              </button>
            </div>
          </form>
        </RightDrawer>
      )}
      {reviewOpen && (
        <RightDrawer open
          title="Review marks"
          description={display(examination?.name || sessionRow?.examination_name)}
          onClose={() => setReviewOpen(false)}
          footer={
            <div className={styles.toolbar}>
              <button type="button" className="btn ghost" onClick={() => setReviewOpen(false)}>Close</button>
              <button
                type="button"
                className="btn primary"
                disabled={!canEdit || submitting}
                onClick={() => { setReviewOpen(false); requestSubmit(); }}
              >
                <Send size={16} aria-hidden="true" />
                Submit Marks
              </button>
            </div>
          }
        >
          <div className={styles.drawerStack}>
            <div className={styles.reviewGrid}>
              {[
                ["Total", counters.total],
                ["Entered", counters.entered],
                ["Pending", counters.missing],
                ["Passed", counters.passed],
                ["Failed", counters.failed],
              ].map(([label, value]) => (
                <div key={label} className={styles.detailItem}>
                  <span className={styles.detailLabel}>{label}</span>
                  <span className={styles.detailValue}>{shownCount(value)}</span>
                </div>
              ))}
            </div>
            <div className={styles.tableScroll}>
              <table className={`${styles.table} ${styles.denseTable}`}>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th className={styles.numeric}>Obtained</th>
                    <th>Grade</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {allStudents.map((row) => {
                    const label = resultLabel(row);
                    return (
                      <tr key={row.student_id}>
                        <td>{display(row.name || `Student #${row.student_id}`)}</td>
                        <td className={styles.numeric}>{display(gradeMode ? row.grade : row.score)}</td>
                        <td>{display(row.grade)}</td>
                        <td><span className={`${styles.badge} ${badgeClass(resultTone(label))}`}>{label}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {missingRows.length > 0 && (
              <div className={styles.notice}>
                {missingRows.length} student{missingRows.length === 1 ? "" : "s"} still have no recorded entry. Missing marks are not treated as zero.
              </div>
            )}
          </div>
        </RightDrawer>
      )}

    </TeacherShell>
  );
}
