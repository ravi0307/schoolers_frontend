import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  BookMarked,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  History,
  Info,
  Layers,
  MoreHorizontal,
  Pencil,
  Save,
  Send,
  Trophy,
  Upload,
  Users,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import Modal from "../../components/ui/Modal";
import { Spinner, ErrorBanner, ConfirmDialog } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import * as academicsApi from "../../api/academics";
import * as marksApi from "../../api/marks";
import { apiErrorMessage, friendlyApiMessage } from "../../api/client";
import styles from "./AdminMarksEntry.module.css";

/**
 * Marks Entry — dense session grid.
 *
 * Filters: academic year -> examination -> session/class/subject. A session
 * is the unit that actually carries class, subject and max marks, so the
 * class/subject pickers derive from the examination's session list and
 * selecting a session restores its class and subject.
 *
 * Entry rules mirror the backend exactly: absent/exempt never carry a score,
 * a blank present row is "missing" (never an invented zero), published rows
 * are locked and only move through the correction flow. Saves are debounced
 * per cell via PATCH/POST; Submit and Publish stay server-authoritative.
 */

const PER_PAGE_OPTIONS = [10, 25, 50, 100];

function round2(n) {
  return Math.round(n * 100) / 100;
}

function pct(n, total) {
  if (!total) return 0;
  return Math.round((n / total) * 1000) / 10;
}

function fmtWhen(value) {
  if (!value) return null;
  const when = new Date(value);
  if (Number.isNaN(when.getTime())) return null;
  const now = new Date();
  const sameDay = when.toDateString() === now.toDateString();
  const time = when.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return sameDay ? `Today, ${time}` : `${when.toLocaleDateString()} ${time}`;
}

function fmtSessionDate(value) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { day: "2-digit", month: "short" });
}

function attendanceClass(attendance) {
  if (attendance === "absent") return styles.pillAbsent;
  if (attendance === "exempt") return styles.pillExempt;
  return styles.pillPresent;
}

function statusClass(status) {
  if (status === "valid") return styles.pillValid;
  if (status === "absent") return styles.pillAbsent;
  if (status === "exempt") return styles.pillExempt;
  if (status === "withheld") return styles.pillWithheld;
  return styles.pillMissing;
}

function statusLabel(status) {
  if (status === "valid") return "Valid";
  if (status === "absent") return "Absent";
  if (status === "exempt") return "Exempt";
  if (status === "withheld") return "Withheld";
  return "Missing Marks";
}

function StatusIcon({ status }) {
  if (status === "valid") return <CheckCircle2 size={13} aria-hidden="true" />;
  if (status === "absent") return <AlertTriangle size={13} aria-hidden="true" />;
  if (status === "withheld") return <AlertTriangle size={13} aria-hidden="true" />;
  return <AlertTriangle size={13} aria-hidden="true" />;
}

export default function AdminMarksEntry() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === "admin";

  /* ---------------- Reference data ---------------- */
  const years = useApi(() => academicsApi.listAcademicYears(), []);
  const classes = useApi(() => academicsApi.listClasses(), []);
  const subjects = useApi(() => academicsApi.listSubjects(), []);

  const classNames = useMemo(() => {
    const map = {};
    for (const c of classes.data || []) map[c.class_id] = c.name;
    return map;
  }, [classes.data]);

  const subjectNames = useMemo(() => {
    const map = {};
    for (const s of subjects.data || []) map[s.subject_id] = s.name;
    return map;
  }, [subjects.data]);

  /* ---------------- Filter selection ---------------- */
  const [yearId, setYearId] = useState("");
  const [examId, setExamId] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [sessionId, setSessionId] = useState("");

  useEffect(() => {
    if (!yearId && years.data?.length) {
      const active = years.data.find((y) => y.is_active) || years.data[0];
      setYearId(String(active.year_id));
    }
  }, [years.data, yearId]);

  const exams = useApi(
    () => (yearId ? academicsApi.listExaminations(Number(yearId)) : Promise.resolve([])),
    [yearId]
  );

  useEffect(() => {
    if (!exams.data) return;
    const rows = exams.data;
    if (!rows.length) {
      if (examId) setExamId("");
      return;
    }
    if (examId && rows.some((e) => String(e.exam_id) === examId)) return;
    const pick = rows.find((e) => e.status !== "cancelled") || rows[0];
    setExamId(String(pick.exam_id));
  }, [exams.data, examId]);

  const sessions = useApi(
    () => (examId ? academicsApi.listExaminationSessions(Number(examId)) : Promise.resolve([])),
    [examId]
  );

  const sessionRows = useMemo(() => sessions.data || [], [sessions.data]);

  const classOptions = useMemo(() => {
    const seen = new Map();
    for (const s of sessionRows) {
      if (!seen.has(s.class_id)) {
        seen.set(s.class_id, classNames[s.class_id] || `Class #${s.class_id}`);
      }
    }
    return [...seen.entries()].map(([id, name]) => ({ id: String(id), name }));
  }, [sessionRows, classNames]);

  const subjectOptions = useMemo(() => {
    const seen = new Map();
    for (const s of sessionRows) {
      if (classId && String(s.class_id) !== classId) continue;
      if (!seen.has(s.subject_id)) {
        seen.set(s.subject_id, subjectNames[s.subject_id] || `Subject #${s.subject_id}`);
      }
    }
    return [...seen.entries()].map(([id, name]) => ({ id: String(id), name }));
  }, [sessionRows, classId, subjectNames]);

  // Pick sensible defaults once a new examination's sessions arrive.
  useEffect(() => {
    if (sessions.loading) return;
    const rows = sessionRows;
    if (!rows.length) {
      setClassId("");
      setSubjectId("");
      setSessionId("");
      return;
    }
    if (sessionId && rows.some((s) => String(s.session_id) === sessionId)) return;
    const first = rows[0];
    setClassId(String(first.class_id));
    setSubjectId(String(first.subject_id));
    setSessionId(String(first.session_id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionRows, sessions.loading]);

  function chooseYear(next) {
    setYearId(next);
    setExamId("");
    setClassId("");
    setSubjectId("");
    setSessionId("");
  }

  function chooseExam(next) {
    setExamId(next);
    setClassId("");
    setSubjectId("");
    setSessionId("");
  }

  function chooseSession(next) {
    setSessionId(next);
    const row = sessionRows.find((s) => String(s.session_id) === next);
    if (row) {
      setClassId(String(row.class_id));
      setSubjectId(String(row.subject_id));
    }
  }

  function chooseClass(next) {
    setClassId(next);
    const rowsForClass = sessionRows.filter((s) => String(s.class_id) === next);
    const subjectStillValid = rowsForClass.some((s) => String(s.subject_id) === subjectId);
    const nextSubject = subjectStillValid
      ? subjectId
      : rowsForClass[0]
        ? String(rowsForClass[0].subject_id)
        : "";
    setSubjectId(nextSubject);
    const candidate = rowsForClass.find((s) => String(s.subject_id) === nextSubject);
    setSessionId(candidate ? String(candidate.session_id) : "");
  }

  function chooseSubject(next) {
    setSubjectId(next);
    const candidate = sessionRows.find(
      (s) => String(s.class_id) === classId && String(s.subject_id) === next
    );
    setSessionId(candidate ? String(candidate.session_id) : "");
  }

  /* ---------------- Roster ---------------- */
  const roster = useApi(
    () => (sessionId ? marksApi.sessionRoster(Number(sessionId)) : Promise.resolve(null)),
    [sessionId]
  );

  const activeRoster =
    roster.data && sessionId && Number(roster.data.session_id) === Number(sessionId)
      ? roster.data
      : null;

  const activeExam = useMemo(
    () => (exams.data || []).find((e) => String(e.exam_id) === examId) || null,
    [exams.data, examId]
  );

  const gradeLevels = useApi(
    () =>
      activeExam?.grade_scale_id
        ? academicsApi.listGradeLevels(activeExam.grade_scale_id)
        : Promise.resolve([]),
    [activeExam?.grade_scale_id]
  );

  const gradeBands = useMemo(
    () =>
      (gradeLevels.data || []).filter(
        (l) => l.min_score != null && l.max_score != null
      ),
    [gradeLevels.data]
  );

  const gradeForPct = useCallback(
    (value) => {
      if (value == null) return null;
      const band = gradeBands.find(
        (l) => value >= l.min_score && value <= l.max_score
      );
      return band?.label ?? null;
    },
    [gradeBands]
  );

  const [students, setStudents] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState({});
  const [lastSaved, setLastSaved] = useState(null);
  const [focusedRow, setFocusedRow] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [busy, setBusy] = useState("");
  const [dialog, setDialog] = useState(null);
  const [importPreview, setImportPreview] = useState(null);
  const [importNotice, setImportNotice] = useState(null);
  const [importReceipt, setImportReceipt] = useState(null);
  const [applyPartial, setApplyPartial] = useState(false);
  const [commitConfirm, setCommitConfirm] = useState(false);
  const [rowMenu, setRowMenu] = useState(null); // roster row whose actions are open
  const [correcting, setCorrecting] = useState(null); // roster row being corrected
  const [correctValue, setCorrectValue] = useState("");
  const [correctReason, setCorrectReason] = useState("");
  const [correctError, setCorrectError] = useState(null);
  const [historyRow, setHistoryRow] = useState(null);
  const fileRef = useRef(null);

  const studentsRef = useRef(students);
  const rosterRef = useRef(activeRoster);
  useEffect(() => {
    studentsRef.current = students;
  }, [students]);
  useEffect(() => {
    rosterRef.current = activeRoster;
  }, [activeRoster]);

  useEffect(() => {
    if (!activeRoster) {
      setStudents([]);
      setDrafts({});
      setErrors({});
      setSelected(new Set());
      return;
    }
    // Increment session version to invalidate any in-flight responses from previous session
    sessionVersion.current += 1;
    const thisVersion = sessionVersion.current;
    setStudents(activeRoster.students.map((s) => ({ ...s })));
    setDrafts({});
    setErrors({});
    setSelected(new Set());
    setLastSaved(activeRoster.last_saved ? new Date(activeRoster.last_saved) : null);
    setPage(1);
    // Clear any pending/pending saves for the old session
    pending.current = {};
    inFlight.current = {};
    Object.values(timers.current).forEach((id) => clearTimeout(id));
    timers.current = {};
  }, [activeRoster]);

  // Import previews and receipts belong to one session; switching sessions
  // must never leave a stale batch on screen.
  useEffect(() => {
    setImportPreview(null);
    setImportNotice(null);
    setImportReceipt(null);
    setApplyPartial(false);
  }, [sessionId]);

  const timers = useRef({});
  const pending = useRef({});
  const inFlight = useRef({}); // Track in-flight promises per student
  const sessionVersion = useRef(0); // Incremented on session switch to discard stale responses

  useEffect(
    () => () => {
      Object.values(timers.current).forEach((id) => clearTimeout(id));
    },
    []
  );

  const maxMarks = activeRoster?.max_marks ?? 0;
  const isGradeFormat = activeRoster?.result_format === "grade";
  const examCancelled = activeExam?.status === "cancelled";

  const summary = useMemo(() => {
    const total = students.length;
    const missing = students.filter((s) => s.status === "missing").length;
    const absent = students.filter((s) => s.status === "absent").length;
    const exempt = students.filter((s) => s.status === "exempt").length;
    const entered = total - missing;
    return {
      total,
      missing,
      absent,
      exempt,
      entered,
      enteredPct: pct(entered, total),
      missingPct: pct(missing, total),
    };
  }, [students]);

  const workflow = useMemo(() => {
    const statuses = students.map((s) => s.workflow_status).filter(Boolean);
    if (statuses.includes("published")) return "published";
    if (statuses.includes("submitted")) return "submitted";
    return "draft";
  }, [students]);

  /* ---------------- Saving ---------------- */
  const persistMark = useCallback(async (row, payload) => {
    const meta = rosterRef.current;
    if (!meta) return null;
    if (row.mark_id) {
      return marksApi.updateSessionMark(row.mark_id, payload);
    }
    return marksApi.createSessionMark({
      session_id: meta.session_id,
      student_id: row.student_id,
      subject_id: meta.subject_id,
      ...payload,
    });
  }, []);

  const applySavedRow = useCallback((studentId, patch, version) => {
    // Only apply if the session version still matches (prevents stale responses from previous session)
    if (version !== sessionVersion.current) return;
    setStudents((prev) =>
      prev.map((s) => (s.student_id === studentId ? { ...s, ...patch } : s))
    );
    setLastSaved(new Date());
  }, []);

  const saveScore = useCallback(
    async (studentId, rawScore) => {
      const meta = rosterRef.current;
      const row = studentsRef.current.find((s) => s.student_id === studentId);
      if (!meta || !row) return { success: false, error: "Row or session not found" };
      if (row.workflow_status === "published") return { success: false, error: "Published marks cannot be edited" };
      if (rawScore === "" || rawScore == null) {
        setErrors((e) => ({ ...e, [studentId]: "Enter marks or mark absent" }));
        return { success: false, error: "Enter marks or mark absent" };
      }
      const value = Number(rawScore);
      if (!Number.isFinite(value) || !Number.isInteger(value)) {
        setErrors((e) => ({ ...e, [studentId]: "Marks must be a whole number" }));
        return { success: false, error: "Marks must be a whole number" };
      }
      if (value < 0) {
        setErrors((e) => ({ ...e, [studentId]: "Marks cannot be negative" }));
        return { success: false, error: "Marks cannot be negative" };
      }
      if (meta.max_marks && value > meta.max_marks) {
        setErrors((e) => ({
          ...e,
          [studentId]: `Must be between 0 and ${meta.max_marks}`,
        }));
        return { success: false, error: `Must be between 0 and ${meta.max_marks}` };
      }

      const version = sessionVersion.current;
      setSaving((s) => ({ ...s, [studentId]: true }));

      // Serialize: wait for any in-flight write for this student
      if (inFlight.current[studentId]) {
        try {
          await inFlight.current[studentId];
        } catch {
          // Previous write failed; we continue with this one
        }
      }

      const promise = (async () => {
        try {
          const res = await persistMark(row, {
            assessment_status: "present",
            score: value,
          });
          // Check session version before applying
          if (version !== sessionVersion.current) {
            return { success: false, error: "Session changed, save discarded" };
          }
          const percentage =
            meta.max_marks > 0 ? round2((value / meta.max_marks) * 100) : null;
          // Resolve grade from response's grade_level_id, not stale row.grade
          let grade = gradeForPct(percentage) || null;
          if (res?.grade_level_id != null && gradeLevels.data) {
            const level = gradeLevels.data.find((l) => l.level_id === res.grade_level_id);
            if (level) grade = level.label;
          }
          applySavedRow(studentId, {
            attendance: "present",
            status: "valid",
            marks_obtained: value,
            percentage,
            grade,
            mark_id: res?.mark_id ?? row.mark_id,
            workflow_status: res?.workflow_status ?? row.workflow_status ?? "draft",
          }, version);
          setErrors((e) => ({ ...e, [studentId]: null }));
          return { success: true };
        } catch (err) {
          if (version !== sessionVersion.current) {
            return { success: false, error: "Session changed, save discarded" };
          }
          const msg = friendlyApiMessage(apiErrorMessage(err));
          setErrors((e) => ({ ...e, [studentId]: msg }));
          return { success: false, error: msg };
        } finally {
          setSaving((s) => ({ ...s, [studentId]: false }));
        }
      })();

      inFlight.current[studentId] = promise;
      try {
        return await promise;
      } finally {
        // Keep inFlight entry until the next write for this student
      }
    },
    [applySavedRow, gradeForPct, persistMark]
  );

  const scheduleSave = useCallback(
    (studentId, value) => {
      // Always clear any existing timer and pending value first
      if (timers.current[studentId]) {
        clearTimeout(timers.current[studentId]);
        delete timers.current[studentId];
      }
      // Only schedule a save for valid values; invalid input clears the queue
      if (value !== "" && value != null) {
        pending.current[studentId] = value;
        timers.current[studentId] = setTimeout(() => {
          delete timers.current[studentId];
          const score = pending.current[studentId];
          delete pending.current[studentId];
          saveScore(studentId, score);
        }, 700);
      } else {
        delete pending.current[studentId];
      }
    },
    [saveScore]
  );

  function handleScoreChange(row, raw) {
    const rawText = String(raw);
    // Always clear pending and timer on ANY input change (valid or invalid)
    // This prevents stale valid prefixes from being saved when user types invalid input
    if (timers.current[row.student_id]) {
      clearTimeout(timers.current[row.student_id]);
      delete timers.current[row.student_id];
    }
    delete pending.current[row.student_id];

    // A minus sign is never coerced away into a smaller number: it is
    // reported and the displayed value stays as it was.
    if (rawText.includes("-")) {
      setErrors((e) => ({
        ...e,
        [row.student_id]: "Marks cannot be negative",
      }));
      setDrafts((d) => ({ ...d, [row.student_id]: rawText }));
      return;
    }
    if (!/^\d*$/.test(rawText)) {
      setErrors((e) => ({
        ...e,
        [row.student_id]: "Marks must be a whole number",
      }));
      setDrafts((d) => ({ ...d, [row.student_id]: rawText }));
      return;
    }
    const cleaned = rawText.slice(0, 4);
    if (cleaned === "" && row.marks_obtained != null) {
      // A stored value cannot be blanked: the backend keeps score and
      // assessment coherent, so clearing would silently show a lie.
      setErrors((e) => ({
        ...e,
        [row.student_id]: "Enter marks (the stored value is kept)",
      }));
      setDrafts((d) => ({ ...d, [row.student_id]: rawText }));
      return;
    }
    setDrafts((d) => ({ ...d, [row.student_id]: cleaned }));
    setErrors((e) => ({ ...e, [row.student_id]: null }));
    const numeric = Number(cleaned);
    if (maxMarks && numeric > maxMarks) {
      setErrors((e) => ({
        ...e,
        [row.student_id]: `Must be between 0 and ${maxMarks}`,
      }));
      // Keep the invalid draft displayed but don't schedule a save
      return;
    }
    // Only schedule save for valid input
    scheduleSave(row.student_id, cleaned);
  }

  function flushRow(studentId) {
    if (timers.current[studentId]) {
      clearTimeout(timers.current[studentId]);
      delete timers.current[studentId];
    }
    const pendingScore = pending.current[studentId];
    if (pendingScore !== undefined) {
      delete pending.current[studentId];
      return saveScore(studentId, pendingScore);
    }
    // If there's an in-flight write, return its promise
    return inFlight.current[studentId] || Promise.resolve({ success: true });
  }

  async function flushAll() {
    const ids = Object.keys(pending.current);
    const tasks = ids.map((studentId) => {
      if (timers.current[studentId]) {
        clearTimeout(timers.current[studentId]);
        delete timers.current[studentId];
      }
      const score = pending.current[studentId];
      delete pending.current[studentId];
      return score === "" ? null : saveScore(Number(studentId), score);
    });
    const results = await Promise.all(tasks.filter(Boolean));
    const failures = results.filter((r) => r && !r.success);
    if (failures.length > 0) {
      toast(`${failures.length} save(s) failed — check errors and retry`);
      return { success: false, failures };
    }
    toast("Draft saved");
    return { success: true };
  }

  // Flush pending AND wait for all in-flight writes to complete
  async function flushAndWaitAll() {
    // First flush any pending edits
    const flushResult = await flushAll();
    if (!flushResult.success) return flushResult;

    // Then wait for any in-flight writes
    const inFlightPromises = Object.values(inFlight.current).filter(Boolean);
    if (inFlightPromises.length > 0) {
      const results = await Promise.allSettled(inFlightPromises);
      const failures = results
        .filter((r) => r.status === "rejected" || (r.status === "fulfilled" && !r.value?.success))
        .map((r) => (r.status === "rejected" ? r.reason : r.value?.error))
        .filter(Boolean);
      if (failures.length > 0) {
        toast(`${failures.length} save(s) failed — check errors and retry`);
        return { success: false, failures };
      }
    }
    return { success: true };
  }

  async function persistStatus(row, status) {
    if (!rosterRef.current) return { success: false, error: "No session active" };
    if (row.workflow_status === "published") {
      toast("Published marks change only through the correction flow");
      return { success: false, error: "Published marks cannot be edited" };
    }
    const studentId = row.student_id;
    const version = sessionVersion.current;
    setSaving((s) => ({ ...s, [studentId]: true }));

    // Serialize with any in-flight write for this student
    if (inFlight.current[studentId]) {
      try {
        await inFlight.current[studentId];
      } catch {
        // Previous write failed; continue
      }
    }

    const promise = (async () => {
      try {
        const res = await persistMark(row, { assessment_status: status });
        if (version !== sessionVersion.current) {
          return { success: false, error: "Session changed, save discarded" };
        }
        applySavedRow(studentId, {
          attendance: status,
          status,
          marks_obtained: null,
          percentage: null,
          grade: null,
          mark_id: res?.mark_id ?? row.mark_id,
          workflow_status: res?.workflow_status ?? row.workflow_status ?? "draft",
        }, version);
        setDrafts((d) => {
          const next = { ...d };
          delete next[studentId];
          return next;
        });
        return { success: true };
      } catch (err) {
        if (version !== sessionVersion.current) {
          return { success: false, error: "Session changed, save discarded" };
        }
        const msg = friendlyApiMessage(apiErrorMessage(err));
        setErrors((e) => ({ ...e, [studentId]: msg }));
        return { success: false, error: msg };
      } finally {
        setSaving((s) => ({ ...s, [studentId]: false }));
      }
    })();

    inFlight.current[studentId] = promise;
    try {
      return await promise;
    } finally {
      // Keep inFlight entry until next write
    }
  }

  async function handleAttendanceChange(row, next) {
    if (next === row.attendance) return;
    if (next !== "present") {
      await persistStatus(row, next);
      return;
    }
    // Present with an existing value can be written straight away; present
    // without a score stays local until the user types one (no invented 0).
    const raw =
      drafts[row.student_id] !== undefined
        ? drafts[row.student_id]
        : row.marks_obtained != null
          ? String(row.marks_obtained)
          : "";
    if (raw !== "") {
      await saveScore(row.student_id, raw);
      return;
    }
    setStudents((prev) =>
      prev.map((s) =>
        s.student_id === row.student_id
          ? { ...s, attendance: "present", status: "missing" }
          : s
      )
    );
  }

  async function saveGrade(studentId, label) {
    const row = studentsRef.current.find((s) => s.student_id === studentId);
    if (!row || !rosterRef.current) return { success: false, error: "Row or session not found" };
    if (row.workflow_status === "published") return { success: false, error: "Published marks cannot be edited" };
    const version = sessionVersion.current;
    setSaving((s) => ({ ...s, [studentId]: true }));

    // Serialize with any in-flight write for this student
    if (inFlight.current[studentId]) {
      try {
        await inFlight.current[studentId];
      } catch {
        // Previous write failed; continue
      }
    }

    const promise = (async () => {
      try {
        const res = await persistMark(row, {
          assessment_status: "present",
          grade_label: label,
        });
        if (version !== sessionVersion.current) {
          return { success: false, error: "Session changed, save discarded" };
        }
        applySavedRow(studentId, {
          attendance: "present",
          status: "valid",
          grade: label,
          marks_obtained: null,
          percentage: null,
          mark_id: res?.mark_id ?? row.mark_id,
          workflow_status: res?.workflow_status ?? row.workflow_status ?? "draft",
        }, version);
        return { success: true };
      } catch (err) {
        if (version !== sessionVersion.current) {
          return { success: false, error: "Session changed, save discarded" };
        }
        const msg = friendlyApiMessage(apiErrorMessage(err));
        setErrors((e) => ({ ...e, [studentId]: msg }));
        return { success: false, error: msg };
      } finally {
        setSaving((s) => ({ ...s, [studentId]: false }));
      }
    })();

    inFlight.current[studentId] = promise;
    try {
      return await promise;
    } finally {
      // Keep inFlight entry until next write
    }
  }

  /* ---------------- Pagination & selection ---------------- */
  const totalPages = Math.max(1, Math.ceil(students.length / perPage));

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const pageRows = useMemo(
    () => students.slice((page - 1) * perPage, page * perPage),
    [students, page, perPage]
  );

  const pageIds = pageRows.map((s) => s.student_id);
  const allPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selected.has(id));

  function toggleRow(studentId) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  }

  function togglePage() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allPageSelected) pageIds.forEach((id) => next.delete(id));
      else pageIds.forEach((id) => next.add(id));
      return next;
    });
  }

  async function bulkMarkAbsent() {
    const ids = [...selected];
    setBusy("bulk");
    let successCount = 0;
    let failCount = 0;
    let skippedCount = 0;
    try {
      for (const id of ids) {
        const row = studentsRef.current.find((s) => s.student_id === id);
        if (!row) {
          skippedCount++;
          continue;
        }
        if (row.status === "absent" || row.workflow_status === "published") {
          skippedCount++;
          continue;
        }
        const result = await persistStatus(row, "absent");
        if (result.success) {
          successCount++;
        } else {
          failCount++;
        }
      }
      const parts = [];
      if (successCount) parts.push(`${successCount} marked absent`);
      if (failCount) parts.push(`${failCount} failed`);
      if (skippedCount) parts.push(`${skippedCount} skipped`);
      toast(parts.join(" · "));
      setSelected(new Set());
    } finally {
      setBusy("");
    }
  }

  const pageButtons = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = new Set([1, totalPages, page - 1, page, page + 1]);
    return [...pages]
      .filter((p) => p >= 1 && p <= totalPages)
      .sort((a, b) => a - b);
  }, [page, totalPages]);

  /* ---------------- Toolbar actions ---------------- */
  async function downloadTemplate() {
    if (!sessionId || busy) return;
    setBusy("template");
    try {
      const text = await marksApi.importTemplate(sessionId);
      const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `marks-session-${sessionId}-template.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast("Template downloaded");
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy("");
    }
  }

  async function downloadExport() {
    if (!sessionId || busy) return;
    setBusy("export");
    try {
      const text = await marksApi.exportSessionMarks(sessionId);
      const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `marks-session-${sessionId}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy("");
    }
  }

  async function uploadFile(file) {
    if (!file || !sessionId || busy) return;
    setBusy("import");
    setImportNotice(null);
    setImportReceipt(null);
    setApplyPartial(false);
    try {
      const preview = await marksApi.previewImport(sessionId, file);
      setImportPreview(preview);
      const bad = preview.summary?.invalid || 0;
      const warn = preview.summary?.warning || 0;
      if (preview.status && preview.status !== "preview") {
        setImportNotice(
          `Batch ${preview.batch_id} was already processed (${preview.status}) — this exact file hashes to it, so a commit only reports a duplicate receipt and writes nothing.`
        );
      } else if (bad) {
        setImportNotice(
          `${bad} invalid row(s)${warn ? ` and ${warn} warning(s)` : ""} — nothing is written yet. Fix the file and re-upload, or apply valid rows only (admin; invalid rows are skipped and reported, never written).`
        );
      } else {
        toast(
          warn
            ? `All rows valid, ${warn} warning(s) — review and commit`
            : "All rows valid — ready to commit"
        );
      }
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy("");
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function doCommit() {
    setCommitConfirm(false);
    if (!importPreview || busy) return;
    setBusy("import");
    setImportNotice(null);
    try {
      const receipt = await marksApi.commitImport(importPreview.batch_id, applyPartial);
      setImportReceipt({ ...receipt, batch_id: importPreview.batch_id });
      setImportPreview(null);
      setApplyPartial(false);
      toast(
        receipt.duplicate_receipt
          ? "Already committed — duplicate receipt, no new writes"
          : `Import applied: ${receipt.applied} row(s)`
      );
      roster.refetch();
    } catch (err) {
      // Keep the preview on failure so the partial choice can be adjusted
      // and the commit retried without re-uploading the file.
      setImportNotice(friendlyApiMessage(apiErrorMessage(err)));
    } finally {
      setBusy("");
    }
  }

  async function setWithheld(row, withheld) {
    if (!row?.mark_id || busy) return;
    setBusy("withhold");
    try {
      if (withheld) {
        await marksApi.withholdMarks([row.mark_id], "Withheld by admin");
        toast("Withheld — reversible, the row is preserved");
      } else {
        await marksApi.unwithholdMarks([row.mark_id]);
        toast("Withholding lifted");
      }
      setRowMenu(null);
      roster.refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy("");
    }
  }

  function openCorrect(row) {
    setRowMenu(null);
    setCorrecting(row);
    setCorrectValue("");
    setCorrectReason("");
    setCorrectError(null);
  }

  async function submitCorrection() {
    const row = correcting;
    if (!row || !row.mark_id) return;
    const value = correctValue.trim();
    const reason = correctReason.trim();
    if (!value) {
      setCorrectError("Enter the corrected value.");
      return;
    }
    if (!reason) {
      setCorrectError("A reason is required — it is stored in the audit history.");
      return;
    }
    const payload = { assessment_status: "present", reason };
    if (isGradeFormat) {
      const labels = (gradeLevels.data || []).map((g) => g.label);
      if (labels.length && !labels.includes(value)) {
        setCorrectError(`Invalid grade. Valid: ${labels.join(", ")}`);
        return;
      }
      payload.grade_label = value;
    } else {
      const numeric = Number(value);
      if (!Number.isFinite(numeric) || !Number.isInteger(numeric) || numeric < 0) {
        setCorrectError("Enter a valid whole-number score.");
        return;
      }
      if (maxMarks && numeric > maxMarks) {
        setCorrectError(`Score must be between 0 and ${maxMarks}.`);
        return;
      }
      payload.score = numeric;
    }
    setBusy("correct");
    try {
      await marksApi.correctMark(row.mark_id, payload);
      setCorrecting(null);
      toast("Correction recorded — open History for the audit trail");
      roster.refetch();
    } catch (err) {
      setCorrectError(friendlyApiMessage(apiErrorMessage(err)));
    } finally {
      setBusy("");
    }
  }

  async function doSubmit() {
    setDialog(null);
    // Flush and wait for all pending/in-flight saves before submitting
    const flushResult = await flushAndWaitAll();
    if (!flushResult.success) return;

    setBusy("submit");
    try {
      const res = await marksApi.submitSessionMarks(Number(sessionId));
      const missing = res.missing_student_ids?.length || 0;
      toast(
        `Submitted ${res.submitted} draft(s)` +
          (missing ? ` · ${missing} student(s) still missing marks` : "")
      );
      roster.refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy("");
    }
  }

  async function doPublish() {
    setDialog(null);
    // Flush and wait for all pending/in-flight saves before publishing
    const flushResult = await flushAndWaitAll();
    if (!flushResult.success) return;

    setBusy("publish");
    try {
      await marksApi.publishSessionMarks(Number(sessionId));
      toast("Session published");
      roster.refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy("");
    }
  }

  /* ---------------- Render helpers ---------------- */
  const filtersLoading = years.loading || exams.loading || sessions.loading;
  const rosterLoading = Boolean(sessionId) && (roster.loading || !activeRoster);
  // Only cancelled exams lock the entire session; published rows are handled per-row
  const locked = examCancelled;
  const lastSavedLabel = fmtWhen(lastSaved) || "Not saved yet";

  // Action availability based on eligible rows (not session-wide workflow)
  const hasDraftRows = useMemo(
    () =>
      students.some(
        (s) =>
          s.workflow_status === "draft" &&
          !rowLocked(s) &&
          s.attendance !== "absent" &&
          s.attendance !== "exempt"
      ),
    [students]
  );
  const hasSubmittedRows = useMemo(
    () =>
      students.some(
        (s) => s.workflow_status === "submitted" && !rowLocked(s)
      ),
    [students]
  );
  const anySaving = useMemo(
    () => Object.values(saving).some((v) => v),
    [saving]
  );

  function rowLocked(row) {
    return examCancelled || row.workflow_status === "published";
  }

  function inputValue(row) {
    if (drafts[row.student_id] !== undefined) return drafts[row.student_id];
    return row.marks_obtained != null ? String(row.marks_obtained) : "";
  }

  return (
    <AdminShell>
      <div className={styles.page}>
        <PageHeader
          title="Marks Entry"
          subtitle="Enter, review, and publish marks for examinations."
          icon={<BookOpen size={22} />}
        />

        {/* Filters */}
        <section className={styles.filtersCard} aria-label="Examination filters">
          <div className={styles.filtersGrid}>
            <div className={styles.filterField}>
              <label className={styles.filterLabel} htmlFor="marks-year">
                <Calendar size={16} aria-hidden="true" /> Academic Year
              </label>
              <Select
                id="marks-year"
                value={yearId}
                onChange={(e) => chooseYear(e.target.value)}
                className={styles.filterSelect}
                aria-label="Academic year"
                disabled={years.loading}
              >
                {(years.data || []).map((y) => (
                  <option key={y.year_id} value={String(y.year_id)}>
                    {y.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className={styles.filterField}>
              <label className={styles.filterLabel} htmlFor="marks-exam">
                <FileText size={16} aria-hidden="true" /> Examination
              </label>
              <Select
                id="marks-exam"
                value={examId}
                onChange={(e) => chooseExam(e.target.value)}
                className={styles.filterSelect}
                aria-label="Examination"
                disabled={!yearId || exams.loading}
              >
                {(exams.data || []).map((e) => (
                  <option key={e.exam_id} value={String(e.exam_id)}>
                    {e.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className={styles.filterField}>
              <label className={styles.filterLabel} htmlFor="marks-session">
                <Layers size={16} aria-hidden="true" /> Session
              </label>
              <Select
                id="marks-session"
                value={sessionId}
                onChange={(e) => chooseSession(e.target.value)}
                className={styles.filterSelect}
                aria-label="Session"
                disabled={!examId || sessions.loading}
              >
                {sessionRows.map((s) => (
                  <option key={s.session_id} value={String(s.session_id)}>
                    {fmtSessionDate(s.date)} ·{" "}
                    {subjectNames[s.subject_id] || `Subject #${s.subject_id}`}
                  </option>
                ))}
              </Select>
            </div>

            <div className={styles.filterField}>
              <label className={styles.filterLabel} htmlFor="marks-class">
                <Users size={16} aria-hidden="true" /> Class
              </label>
              <Select
                id="marks-class"
                value={classId}
                onChange={(e) => chooseClass(e.target.value)}
                className={styles.filterSelect}
                aria-label="Class"
                disabled={!examId || sessions.loading}
              >
                {classOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className={styles.filterField}>
              <label className={styles.filterLabel} htmlFor="marks-subject">
                <BookMarked size={16} aria-hidden="true" /> Subject
              </label>
              <Select
                id="marks-subject"
                value={subjectId}
                onChange={(e) => chooseSubject(e.target.value)}
                className={styles.filterSelect}
                aria-label="Subject"
                disabled={!examId || sessions.loading}
              >
                {subjectOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </section>

        <ErrorBanner
          message={
            friendlyApiMessage(years.error) ||
            friendlyApiMessage(exams.error) ||
            friendlyApiMessage(sessions.error)
          }
        />

        {/* Summary */}
        <section className={styles.summaryGrid} aria-label="Marks summary">
          <div className={`${styles.summaryCard} ${styles.blue}`}>
            <span className={styles.summaryIcon} aria-hidden="true">
              <Trophy size={22} />
            </span>
            <div className={styles.summaryBody}>
              <span className={styles.summaryLabel}>Maximum Marks</span>
              <div className={styles.summaryValueRow}>
                <span className={styles.summaryValue}>
                  {activeRoster ? maxMarks : "—"}
                </span>
              </div>
            </div>
          </div>

          <div className={`${styles.summaryCard} ${styles.purple}`}>
            <span className={styles.summaryIcon} aria-hidden="true">
              <Users size={22} />
            </span>
            <div className={styles.summaryBody}>
              <span className={styles.summaryLabel}>Total Students</span>
              <div className={styles.summaryValueRow}>
                <span className={styles.summaryValue}>{summary.total}</span>
              </div>
            </div>
          </div>

          <div className={`${styles.summaryCard} ${styles.green}`}>
            <span className={styles.summaryIcon} aria-hidden="true">
              <CheckCircle2 size={22} />
            </span>
            <div className={styles.summaryBody}>
              <span className={styles.summaryLabel}>Entered Marks</span>
              <div className={styles.summaryValueRow}>
                <span className={styles.summaryValue}>{summary.entered}</span>
                <span className={styles.summaryHint}>({summary.enteredPct}%)</span>
              </div>
            </div>
          </div>

          <div className={`${styles.summaryCard} ${styles.orange}`}>
            <span className={styles.summaryIcon} aria-hidden="true">
              <AlertTriangle size={22} />
            </span>
            <div className={styles.summaryBody}>
              <span className={styles.summaryLabel}>Missing Marks</span>
              <div className={styles.summaryValueRow}>
                <span className={styles.summaryValue}>{summary.missing}</span>
                <span className={styles.summaryHint}>({summary.missingPct}%)</span>
              </div>
            </div>
          </div>
        </section>

        {/* Toolbar */}
        <section className={styles.toolbarCard} aria-label="Marks actions">
          <div className={styles.toolbar}>
            <div className={styles.toolbarLeft}>
              <span
                className={`${styles.statusBadge} ${styles[workflow] || ""}`}
              >
                <Info size={14} aria-hidden="true" />
                Status: {workflow.charAt(0).toUpperCase() + workflow.slice(1)}
              </span>
              <span className={styles.lastSaved}>
                <CheckCircle2 size={15} aria-hidden="true" />
                Last saved: {lastSavedLabel}
              </span>
            </div>
            <div className={styles.toolbarRight}>
              <button
                type="button"
                className={styles.ghostButton}
                onClick={downloadTemplate}
                disabled={!sessionId || Boolean(busy)}
              >
                <Download size={16} aria-hidden="true" /> Download Template
              </button>
              <button
                type="button"
                className={styles.ghostButton}
                onClick={downloadExport}
                disabled={!sessionId || Boolean(busy)}
                title="Export this session's marks as CSV"
              >
                <FileDown size={16} aria-hidden="true" /> Export CSV
              </button>
              <label className={`${styles.ghostButton}`} htmlFor="marks-import-file">
                <Upload size={16} aria-hidden="true" /> Import Marks
                <input
                  id="marks-import-file"
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv"
                  className={styles.hiddenInput}
                  onChange={(e) => uploadFile(e.target.files?.[0])}
                  disabled={!sessionId || Boolean(busy)}
                />
              </label>
              <span className={styles.toolbarDivider} aria-hidden="true" />
              <button
                type="button"
                className={styles.outlineButton}
                onClick={flushAll}
                disabled={!sessionId || Boolean(busy) || locked || anySaving}
              >
                <Save size={16} aria-hidden="true" /> Save Draft
              </button>
              <button
                type="button"
                className={styles.solidGreenButton}
                onClick={() => setDialog("submit")}
                disabled={!sessionId || Boolean(busy) || locked || !hasDraftRows || anySaving}
              >
                <Send size={16} aria-hidden="true" /> Submit Session
              </button>
              <button
                type="button"
                className={styles.solidTealButton}
                onClick={() => setDialog("publish")}
                disabled={!sessionId || Boolean(busy) || !isAdmin || locked || !hasSubmittedRows || anySaving}
                title={isAdmin ? undefined : "Admins publish results"}
              >
                <CheckCircle2 size={16} aria-hidden="true" /> Publish
              </button>
            </div>
          </div>

          {selected.size > 0 && (
            <div className={styles.bulkBar}>
              <span className={styles.bulkCount}>{selected.size} selected</span>
              <button
                type="button"
                className={styles.ghostButton}
                onClick={bulkMarkAbsent}
                disabled={Boolean(busy) || locked}
              >
                Mark Absent
              </button>
              <button
                type="button"
                className={styles.ghostButton}
                onClick={() => setSelected(new Set())}
              >
                Clear selection
              </button>
            </div>
          )}
        </section>

        <ErrorBanner message={friendlyApiMessage(roster.error)} />

        {importReceipt && (
          <div className={styles.receipt} role="status">
            <CheckCircle2 size={18} aria-hidden="true" />
            <div className={styles.receiptBody}>
              <strong>
                {importReceipt.duplicate_receipt
                  ? "Already committed — no new writes"
                  : "Import committed"}
              </strong>
              <span>
                Applied {importReceipt.applied ?? 0} · Updated{" "}
                {importReceipt.updated_drafts ?? 0} · Skipped{" "}
                {importReceipt.skipped ?? 0}
                {importReceipt.batch_id ? ` · batch ${importReceipt.batch_id}` : ""}
              </span>
            </div>
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => setImportReceipt(null)}
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Table */}
        <section className={styles.tableCard} aria-label="Marks entry table">
          {filtersLoading && !activeRoster && (
            <div className={styles.stateBlock}>
              <Spinner label="Loading examinations…" />
            </div>
          )}

          {!filtersLoading && !sessionId && (
            <div className={styles.stateBlock}>
              <div className={styles.stateTitle}>Select an examination session</div>
              <p className={styles.stateText}>
                Choose an academic year, examination, session, class and subject
                to load the student marks grid.
              </p>
            </div>
          )}

          {sessionId && rosterLoading && (
            <div className={styles.stateBlock}>
              <Spinner label="Loading students…" />
            </div>
          )}

          {sessionId && !rosterLoading && activeRoster && students.length === 0 && (
            <div className={styles.stateBlock}>
              <div className={styles.stateTitle}>No students in this class</div>
              <p className={styles.stateText}>
                This session's class has no active students to mark.
              </p>
            </div>
          )}

          {sessionId && !rosterLoading && activeRoster && students.length > 0 && (
            <>
              <div className={styles.tableScroll}>
                <table className={styles.marksTable}>
                  <thead>
                    <tr>
                      <th className={styles.checkboxCell} scope="col">
                        <input
                          type="checkbox"
                          className={styles.checkbox}
                          checked={allPageSelected}
                          onChange={togglePage}
                          aria-label="Select all students on this page"
                        />
                      </th>
                      <th scope="col">#</th>
                      <th scope="col">Student ID</th>
                      <th scope="col">Student Name</th>
                      <th scope="col">Attendance</th>
                      <th scope="col">Maximum Marks</th>
                      <th scope="col">Marks Obtained</th>
                      <th scope="col">Percentage</th>
                      <th scope="col">Grade</th>
                      <th scope="col">Validation Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((row, index) => {
                      const rowLocked = examCancelled || row.workflow_status === "published";
                      const active = focusedRow === row.student_id;
                      const error = errors[row.student_id];
                      const isSaving = saving[row.student_id];
                      const displayPct =
                        row.percentage != null
                          ? `${Number(row.percentage).toFixed(2)}%`
                          : "—";
                      return (
                        <tr
                          key={row.student_id}
                          className={active ? styles.rowActive : ""}
                        >
                          <td className={styles.checkboxCell}>
                            <input
                              type="checkbox"
                              className={styles.checkbox}
                              checked={selected.has(row.student_id)}
                              onChange={() => toggleRow(row.student_id)}
                              aria-label={`Select ${row.name}`}
                            />
                          </td>
                          <td className={styles.indexCell}>
                            {(page - 1) * perPage + index + 1}
                          </td>
                          <td className={styles.idCell}>{row.admission_no}</td>
                          <td className={styles.nameCell}>{row.name}</td>
                          <td>
                            <select
                              className={`${styles.pillBase} ${styles.attendanceSelect} ${attendanceClass(
                                row.attendance
                              )}`}
                              value={row.attendance}
                              onChange={(e) =>
                                handleAttendanceChange(row, e.target.value)
                              }
                              disabled={rowLocked || isSaving}
                              aria-label={`Attendance for ${row.name}`}
                            >
                              <option value="present">Present</option>
                              <option value="absent">Absent</option>
                              <option value="exempt">Exempt</option>
                            </select>
                          </td>
                          <td className={`${styles.centerCell} ${styles.monoCell}`}>
                            {row.max_marks}
                          </td>
                          <td>
                            <div className={styles.inputWrap}>
                              {isGradeFormat ? (
                                <select
                                  className={styles.marksInput}
                                  value={row.grade || ""}
                                  onChange={(e) =>
                                    saveGrade(row.student_id, e.target.value)
                                  }
                                  disabled={rowLocked || isSaving}
                                  aria-label={`Grade for ${row.name}`}
                                >
                                  <option value="">Select grade</option>
                                  {(gradeLevels.data || []).map((g) => (
                                    <option key={g.level_id} value={g.label}>
                                      {g.label}
                                    </option>
                                  ))}
                                </select>
                              ) : row.attendance === "absent" ||
                                row.attendance === "exempt" ? (
                                <span className={styles.missingPlaceholder}>—</span>
                              ) : (
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  className={`${styles.marksInput} ${
                                    error
                                      ? styles.invalid
                                      : row.status === "missing"
                                        ? styles.missing
                                        : ""
                                  }`}
                                  value={inputValue(row)}
                                  placeholder="—"
                                  disabled={rowLocked}
                                  onFocus={() => setFocusedRow(row.student_id)}
                                  onBlur={() => {
                                    setFocusedRow(null);
                                    flushRow(row.student_id);
                                  }}
                                  onChange={(e) =>
                                    handleScoreChange(row, e.target.value)
                                  }
                                  aria-label={`Marks obtained by ${row.name}`}
                                  aria-invalid={Boolean(error)}
                                />
                              )}
                              {error && (
                                <span className={styles.inputError}>{error}</span>
                              )}
                              {!error && isSaving && (
                                <span className={styles.saveState}>Saving…</span>
                              )}
                            </div>
                          </td>
                          <td className={`${styles.centerCell} ${styles.monoCell}`}>
                            {displayPct}
                          </td>
                          <td className={styles.centerCell}>
                            {row.grade ? (
                              <span className={styles.gradePill}>{row.grade}</span>
                            ) : (
                              <span className={styles.gradeDash}>—</span>
                            )}
                          </td>
                          <td>
                            <div className={styles.statusCell}>
                              <span
                                className={`${styles.pillBase} ${statusClass(
                                  row.status
                                )}`}
                              >
                                <StatusIcon status={row.status} />
                                {statusLabel(row.status)}
                              </span>
                              {row.mark_id && (
                                <button
                                  type="button"
                                  className={styles.rowMenuButton}
                                  onClick={() => setRowMenu(row)}
                                  aria-label={`Actions for ${row.name}`}
                                  title="Row actions"
                                >
                                  <MoreHorizontal size={16} aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className={styles.pagination}>
                <span className={styles.paginationInfo}>
                  Showing {(page - 1) * perPage + 1}–
                  {Math.min(page * perPage, students.length)} of {students.length}{" "}
                  students
                </span>

                <div className={styles.legend} aria-label="Status legend">
                  <span className={`${styles.legendChip} ${styles.entered}`}>
                    Entered: {summary.entered}
                  </span>
                  <span className={`${styles.legendChip} ${styles.missing}`}>
                    Missing: {summary.missing}
                  </span>
                  <span className={`${styles.legendChip} ${styles.absent}`}>
                    Absent: {summary.absent}
                  </span>
                </div>

                <div className={styles.paginationRight}>
                  <label className={styles.rowsPerPage} htmlFor="marks-per-page">
                    Rows per page
                    <select
                      id="marks-per-page"
                      className={styles.rowsSelect}
                      value={perPage}
                      onChange={(e) => {
                        setPerPage(Number(e.target.value));
                        setPage(1);
                      }}
                    >
                      {PER_PAGE_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className={styles.pageControls}>
                    <button
                      type="button"
                      className={styles.pageButton}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                      aria-label="Previous page"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    {pageButtons.map((p, i) => {
                      const previous = pageButtons[i - 1];
                      const gap = previous != null && p - previous > 1;
                      return (
                        <Fragment key={p}>
                          {gap && <span className={styles.pageEllipsis}>…</span>}
                          <button
                            type="button"
                            className={`${styles.pageButton} ${
                              p === page ? styles.active : ""
                            }`}
                            onClick={() => setPage(p)}
                            aria-label={`Page ${p}`}
                            aria-current={p === page ? "page" : undefined}
                          >
                            {p}
                          </button>
                        </Fragment>
                      );
                    })}
                    <button
                      type="button"
                      className={styles.pageButton}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                      aria-label="Next page"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Submit / publish confirmations */}
      <ConfirmDialog
        open={dialog === "submit"}
        title="Submit session"
        destructive={false}
        confirmLabel="Submit"
        message={`Submit all draft marks for this session? ${
          summary.missing
            ? `${summary.missing} student(s) still have missing marks and will be reported.`
            : "Every student has an entry."
        }`}
        onCancel={() => setDialog(null)}
        onConfirm={doSubmit}
      />
      <ConfirmDialog
        open={dialog === "publish"}
        title="Publish session"
        destructive={false}
        confirmLabel="Publish"
        message="Publish results for this session? Published marks become visible to parents and change only through the correction flow."
        onCancel={() => setDialog(null)}
        onConfirm={doPublish}
      />

      {/* Import preview */}
      {importPreview && (
        <Modal onClose={() => setImportPreview(null)} titleId="marks-import-title">
          <div className="confirm-title" id="marks-import-title">
            Import marks preview
          </div>
          <div className={styles.importSummary}>
            <span className={styles.importStat}>
              Valid: {importPreview.summary?.valid || 0}
            </span>
            <span className={styles.importStat}>
              Invalid: {importPreview.summary?.invalid || 0}
            </span>
            <span className={styles.importStat}>
              Warnings: {importPreview.summary?.warning || 0}
            </span>
          </div>
          <ErrorBanner message={importNotice} />
          {(importPreview.rows || [])
            .filter((r) => r.verdict !== "valid")
            .slice(0, 8)
            .map((r) => (
              <div key={r.row_no} className={styles.importRowError}>
                Row {r.row_no} [{r.verdict}]: {(r.errors || []).join("; ")}
              </div>
            ))}
          <p className={styles.previewNote}>
            Nothing is written until you commit. Rows that fail validation are
            never written.
          </p>
          {(importPreview.summary?.invalid || 0) > 0 && isAdmin && (
            <label className={styles.partialToggle}>
              <input
                type="checkbox"
                checked={applyPartial}
                onChange={(e) => setApplyPartial(e.target.checked)}
              />
              <span>
                Apply valid rows only — {importPreview.summary?.valid || 0}{" "}
                applied, {importPreview.summary?.invalid || 0} skipped and
                reported. Invalid rows are never written.
              </span>
            </label>
          )}
          <div className={styles.importActions}>
            <button
              type="button"
              className="btn ghost"
              onClick={() => setImportPreview(null)}
              disabled={busy === "import"}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => setCommitConfirm(true)}
              disabled={
                busy === "import" ||
                ((importPreview.summary?.invalid || 0) > 0 && !applyPartial)
              }
              title={
                (importPreview.summary?.invalid || 0) > 0 && !applyPartial
                  ? "Fix invalid rows or choose valid-rows-only before committing"
                  : undefined
              }
            >
              {busy === "import" ? <Spinner /> : "Review commit"}
            </button>
          </div>
        </Modal>
      )}
      <ConfirmDialog
        open={commitConfirm}
        title="Commit import"
        destructive={false}
        confirmLabel="Commit"
        message={
          !importPreview
            ? ""
            : applyPartial
              ? `Partial commit: apply ${importPreview.summary?.valid || 0} valid row(s) and skip ${importPreview.summary?.invalid || 0} invalid row(s)? Skipped rows stay in the receipt and are never written.`
              : `Commit ${importPreview.summary?.valid || 0} valid row(s)? Nothing is written until you confirm — drafts update, published rows are left alone.`
        }
        onCancel={() => setCommitConfirm(false)}
        onConfirm={doCommit}
      />

      {/* Row actions: correction, withholding and audit history */}
      {rowMenu && (
        <Modal onClose={() => setRowMenu(null)} titleId="marks-row-actions-title">
          <div className="confirm-title" id="marks-row-actions-title">
            Row actions · {rowMenu.name}
          </div>
          <p className={styles.previewNote}>
            {rowMenu.workflow_status === "published"
              ? "This row is published. Changes are recorded as auditable corrections; the original value stays in history."
              : "This row is still a draft — edit it directly in the grid."}
            {rowMenu.is_withheld
              ? " It is currently withheld from parent-facing results."
              : ""}
          </p>
          <div className={styles.actionList}>
            {rowMenu.workflow_status === "published" && (
              <button
                type="button"
                className={styles.actionButton}
                onClick={() => openCorrect(rowMenu)}
              >
                <Pencil size={16} aria-hidden="true" /> Correct published mark
              </button>
            )}
            {rowMenu.workflow_status === "published" && !rowMenu.is_withheld && (
              <button
                type="button"
                className={styles.actionButton}
                onClick={() => setWithheld(rowMenu, true)}
                disabled={Boolean(busy)}
              >
                <EyeOff size={16} aria-hidden="true" /> Withhold from results
              </button>
            )}
            {rowMenu.is_withheld && (
              <button
                type="button"
                className={styles.actionButton}
                onClick={() => setWithheld(rowMenu, false)}
                disabled={Boolean(busy)}
              >
                <Eye size={16} aria-hidden="true" /> Unwithhold
              </button>
            )}
            <button
              type="button"
              className={styles.actionButton}
              onClick={() => {
                setHistoryRow(rowMenu);
                setRowMenu(null);
              }}
            >
              <History size={16} aria-hidden="true" /> Correction history
            </button>
          </div>
          <div className={styles.importActions}>
            <button
              type="button"
              className="btn ghost"
              onClick={() => setRowMenu(null)}
            >
              Close
            </button>
          </div>
        </Modal>
      )}

      {/* Published-mark correction */}
      {correcting && (
        <Modal onClose={() => setCorrecting(null)} titleId="correct-mark-title">
          <div className="confirm-title" id="correct-mark-title">
            Correct published mark · {correcting.name}
          </div>
          <div className="confirm-message">
            Current:{" "}
            {isGradeFormat
              ? correcting.grade || "—"
              : correcting.marks_obtained != null
                ? `${correcting.marks_obtained}/${correcting.max_marks ?? maxMarks}`
                : correcting.attendance}
            {" → new value below. The original stays in history."}
          </div>
          <div className="field">
            <label>
              Corrected value ({isGradeFormat ? "grade label" : `0–${maxMarks}`})
            </label>
            <input
              value={correctValue}
              onChange={(e) => setCorrectValue(e.target.value)}
              aria-label="Corrected value"
              autoFocus
            />
          </div>
          <div className="field">
            <label>Reason (required — kept in the audit history)</label>
            <textarea
              value={correctReason}
              onChange={(e) => setCorrectReason(e.target.value)}
              rows={2}
              aria-label="Correction reason"
            />
          </div>
          <div className="confirm-message">
            Self-approval: as an admin you approve your own correction — no
            second approver exists under the current policy. Both the correction
            and approval timestamps are recorded.
          </div>
          <ErrorBanner message={correctError} />
          <div className={styles.importActions}>
            <button
              type="button"
              className="btn ghost"
              onClick={() => setCorrecting(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={busy === "correct"}
              onClick={submitCorrection}
            >
              {busy === "correct" ? <Spinner /> : "Record correction"}
            </button>
          </div>
        </Modal>
      )}

      {historyRow && (
        <CorrectionHistoryModal
          row={historyRow}
          isGradeFormat={isGradeFormat}
          onClose={() => setHistoryRow(null)}
        />
      )}
    </AdminShell>
  );
}

function CorrectionHistoryModal({ row, isGradeFormat, onClose }) {
  const trail = useApi(() => marksApi.listCorrections(row.mark_id), [row.mark_id]);
  return (
    <Modal onClose={onClose} titleId="correction-history-title">
      <div className="confirm-title" id="correction-history-title">
        Correction history · {row.name}
      </div>
      {trail.loading && <Spinner />}
      <ErrorBanner message={friendlyApiMessage(trail.error)} />
      {!trail.loading && !trail.error && !(trail.data || []).length && (
        <div className="confirm-message">
          No corrections yet — this mark has never been changed after
          publication.
        </div>
      )}
      {!trail.loading &&
        !trail.error &&
        (trail.data || []).map((c) => (
          <div key={c.correction_id} className="confirm-message">
            <div className="meta">
              <b>
                {isGradeFormat
                  ? `${c.old_grade ?? "—"} → ${c.new_grade ?? "—"}`
                  : `${c.old_score ?? "—"} → ${c.new_score ?? "—"}`}
              </b>
              <span>{c.reason}</span>
            </div>
            <div className="meta">
              <span>
                Corrected by {c.corrected_by_name || `#${c.corrected_by}`} at{" "}
                {fmtWhen(c.corrected_at) || "—"}
                {" · approved "}
                {c.approved_at
                  ? `by ${c.approved_by_name || `#${c.approved_by}`} at ${
                      fmtWhen(c.approved_at) || "—"
                    }`
                  : "— (recorded before the audit fix; approval time unavailable)"}
              </span>
            </div>
          </div>
        ))}
      <div className={styles.importActions}>
        <button type="button" className="btn ghost" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
