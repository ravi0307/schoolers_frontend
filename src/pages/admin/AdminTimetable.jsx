import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calculator,
  CalendarClock,
  CalendarDays,
  CalendarX2,
  Check,
  Clock,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Coffee,
  FileText,
  FlaskConical,
  Globe2,
  GraduationCap,
  Languages,
  Layers,
  ListOrdered,
  Monitor,
  Palette,
  Plus,
  Printer,
  Search,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import * as timetableApi from "../../api/timetable";
import * as peopleApi from "../../api/people";
import { useToast } from "../../context/ToastContext";
import { ErrorBanner } from "../../components/ui/Primitives";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import LoadingState from "../../components/ui/LoadingState";
import EmptyState from "../../components/ui/EmptyState";
import DatePicker from "../../components/ui/DatePicker";
import { apiErrorMessage } from "../../api/client";
import {
  TIMETABLE_DAYS,
  buildCreatePeriodPayload,
  buildUpdateEntryPayload,
  buildWeekColumns,
  displayTime,
  formatHolidayDate,
  formatWeekRange,
  formatWeekRangeLabel,
  isValidTimeRange,
  mergeWeekColumns,
  resolveEntryTimes,
  shiftWeekIso,
  startOfWeekIso,
  toIsoDate,
  toTimeInput,
} from "../../utils/timetableFlow";
import {
  buildTimetablePdfModel,
  downloadTimetablePdf,
} from "../../utils/timetablePdf";
import styles from "./AdminTimetable.module.css";

const TONE_COUNT = 10;
const EMPTY_DRAWER = {
  mode: "create",
  entry: null,
  day: "Mon",
  periodId: "",
  start: "",
  end: "",
  subjectId: "",
  teacherId: "",
};

const EVENT_LABELS = {
  exam_period: "Exam period",
  revision: "Revision",
  result_date: "Results",
  other: "Event",
};

/** "P4 (4th Period)" — descriptive enough to match the design reference. */
function ordinalPeriodLabel(periodNo) {
  const number = Number(periodNo);
  if (!Number.isInteger(number) || number <= 0) return "";
  const remainder = number % 100;
  const suffix =
    remainder >= 11 && remainder <= 13
      ? "th"
      : { 1: "st", 2: "nd", 3: "rd" }[number % 10] || "th";
  return `P${number} (${number}${suffix} Period)`;
}

/** A stable pastel tone per subject, so a colour never moves between weeks. */
function subjectTone(subjectId) {
  const numeric = Number(subjectId);
  const index = Number.isFinite(numeric) && numeric > 0 ? numeric % TONE_COUNT : 0;
  return styles[`tone${index}`];
}

function shortClock(value) {
  const text = String(value || "");
  return /^\d{2}:\d{2}/.test(text)
    ? text.slice(0, 5).replace(/^0/, "")
    : text;
}

function cellRange(start, end) {
  const left = shortClock(toTimeInput(start) || start);
  const right = shortClock(toTimeInput(end) || end);
  return left && right ? `${left} – ${right}` : left || right || "";
}

function periodRange(periodTime) {
  const [start = "", end = ""] = String(periodTime || "").split(" - ");
  return [toTimeInput(start), toTimeInput(end)];
}

function addMinutesToTime(start, minutes) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(start || "");
  if (!match) return "";
  const total = Math.min(
    Number(match[1]) * 60 + Number(match[2]) + minutes,
    23 * 60 + 59,
  );
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

const DAY_FULL_NAMES = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
  Sun: "Sunday",
};

/** Numeric collation keeps Grade 2 before Grade 10. */
function compareClassNames(a, b) {
  return String(a.name || "").localeCompare(String(b.name || ""), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

/** One recognisable glyph per subject, falling back to an open book. */
const SUBJECT_ICON_MATCHERS = [
  [/math/i, Calculator],
  [/english/i, BookOpen],
  [/science/i, FlaskConical],
  [/social/i, Globe2],
  [/hindi/i, Languages],
  [/computer|ict|coding/i, Monitor],
  [/art|drawing|craft/i, Palette],
];

function subjectIcon(name) {
  const value = String(name || "");
  for (const [matcher, Icon] of SUBJECT_ICON_MATCHERS) {
    if (matcher.test(value)) return Icon;
  }
  return BookOpen;
}

/** "11:00 AM - 11:30 AM" -> "11:00 AM – 11:30 AM", without leading zeros. */
function displayPeriodRange(periodTime) {
  const [start, end] = periodRange(periodTime);
  if (start && end) return `${displayTime(start)} – ${displayTime(end)}`;
  return String(periodTime || "").replace(" - ", " – ");
}

function breakLengthMinutes(periodTime) {
  const [start, end] = periodRange(periodTime);
  if (!start || !end) return 0;
  const toMinutes = (value) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  return toMinutes(end) - toMinutes(start);
}

function breakLabel(periodTime) {
  const minutes = breakLengthMinutes(periodTime);
  const kind = minutes > 0 && minutes <= 30 ? "Short Break" : "Break";
  return `${kind} (${displayPeriodRange(periodTime)})`;
}

function buildPeriodRows(periods, entries) {
  const rows = new Map();
  for (const period of periods || []) {
    rows.set(String(period.period_id), {
      period_id: period.period_id,
      period_no: period.period_no,
      period_time: period.period_time,
    });
  }
  // An entry can outlive a deleted/renamed period row; keep its slot visible
  // rather than quietly dropping a real lesson from the grid.
  for (const entry of entries || []) {
    const key = String(entry.period_id);
    if (rows.has(key)) continue;
    const [start, end] = resolveEntryTimes(entry, new Map());
    rows.set(key, {
      period_id: entry.period_id,
      period_no: null,
      period_time: start && end ? `${displayTime(start)} - ${displayTime(end)}` : "",
    });
  }
  return [...rows.values()].sort(
    (a, b) =>
      (a.period_no ?? Number.MAX_SAFE_INTEGER) -
        (b.period_no ?? Number.MAX_SAFE_INTEGER) ||
      Number(a.period_id) - Number(b.period_id),
  );
}

function buildEventDateMap(events) {
  const map = new Map();
  for (const event of events || []) {
    if (!event?.start_date || !event?.end_date) continue;
    const cursor = new Date(`${event.start_date}T12:00:00`);
    const end = new Date(`${event.end_date}T12:00:00`);
    if (Number.isNaN(cursor.getTime()) || Number.isNaN(end.getTime())) continue;
    while (cursor <= end) {
      map.set(toIsoDate(cursor), event);
      cursor.setDate(cursor.getDate() + 1);
    }
  }
  return map;
}

/**
 * A destructive confirmation with visible, light-surface buttons.
 *
 * The shared ConfirmDialog styles its Cancel with `.btn.ghost`, which the
 * portal themes light-on-dark for the sidebar; inside a light dialog that
 * renders white on white. Modal still owns Escape, focus trapping and the
 * backdrop click, so only the panel and its buttons live here.
 */
function ConfirmAction({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  busy = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;
  return (
    <Modal
      onClose={onCancel}
      titleId="timetable-confirm-title"
      overlayClassName="confirm-overlay"
      panelClassName={styles.confirmPanel}
    >
      <div className={styles.confirmTitle} id="timetable-confirm-title">
        {title}
      </div>
      <p className={styles.confirmMessage}>{message}</p>
      <div className={styles.confirmActions}>
        <button
          className={styles.secondaryButton}
          type="button"
          onClick={onCancel}
          disabled={busy}
        >
          Cancel
        </button>
        <button
          className={styles.dangerButton}
          type="button"
          onClick={onConfirm}
          disabled={busy}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export default function AdminTimetable() {
  const toast = useToast();
  const { data: classes, loading: classesLoading, error: classesError } = useApi(
    () => academicsApi.listClasses(),
    [],
  );
  const { data: subjects } = useApi(() => academicsApi.listSubjects(), []);
  const { data: periods, refetch: refetchPeriods } = useApi(
    () => academicsApi.listPeriods(),
    [],
  );
  const { data: teachers } = useApi(() => peopleApi.listTeachers(), []);
  const { data: years } = useApi(() => academicsApi.listAcademicYears(), []);

  const [selectedClassId, setSelectedClassId] = useState("");
  const [classSearch, setClassSearch] = useState("");
  const [classTab, setClassTab] = useState("classes");
  const [railEdges, setRailEdges] = useState({ left: false, right: false });
  const classRailRef = useRef(null);
  const [weekStart, setWeekStart] = useState(() => startOfWeekIso());
  const [academicYearId, setAcademicYearId] = useState("");
  const [mobileDay, setMobileDay] = useState("");
  const [drawer, setDrawer] = useState(null);
  const [formError, setFormError] = useState("");
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [copySourceId, setCopySourceId] = useState("");
  const [copying, setCopying] = useState(false);
  const [busyAction, setBusyAction] = useState("");

  const today = toIsoDate(new Date());

  useEffect(() => {
    if (academicYearId) return;
    const active = (years || []).find((year) => year.is_active) || (years || [])[0];
    if (active) setAcademicYearId(String(active.year_id));
  }, [years, academicYearId]);

  useEffect(() => {
    if (!(classes || []).length) return;
    if (
      !selectedClassId ||
      !(classes || []).some((item) => String(item.class_id) === selectedClassId)
    ) {
      setSelectedClassId(String(classes[0].class_id));
    }
  }, [classes, selectedClassId]);

  const { data: events } = useApi(
    () =>
      academicYearId
        ? academicsApi.listAcademicEvents(academicYearId).catch(() => [])
        : Promise.resolve([]),
    [academicYearId],
  );

  const {
    data: week,
    loading: weekLoading,
    error: weekError,
    refetch: refetchWeek,
  } = useApi(
    () =>
      selectedClassId
        ? timetableApi.classTimetableWeek(selectedClassId, weekStart)
        : Promise.resolve(null),
    [selectedClassId, weekStart],
  );

  const {
    data: classTimetables,
    loading: classTimetablesLoading,
    error: classTimetablesError,
    refetch: refetchClassTimetables,
  } = useApi(
    () =>
      Promise.all(
        (classes || []).map(async (item) => ({
          classId: item.class_id,
          entries: await timetableApi.classTimetable(item.class_id),
        })),
      ),
    [classes],
  );

  const refreshWeek = useCallback(() => {
    refetchWeek();
    refetchClassTimetables();
    refetchPeriods();
  }, [refetchWeek, refetchClassTimetables, refetchPeriods]);

  const selectedClass = useMemo(
    () =>
      (classes || []).find(
        (item) => String(item.class_id) === String(selectedClassId),
      ) || null,
    [classes, selectedClassId],
  );
  const className = selectedClass?.name || "Class";

  const entries = useMemo(
    () => (week?.days || []).flatMap((day) => day.entries || []),
    [week],
  );
  const periodById = useMemo(
    () => new Map((periods || []).map((item) => [String(item.period_id), item])),
    [periods],
  );
  const teacherById = useMemo(
    () => new Map((teachers || []).map((item) => [String(item.teacher_id), item.name])),
    [teachers],
  );
  const subjectById = useMemo(
    () => new Map((subjects || []).map((item) => [String(item.subject_id), item])),
    [subjects],
  );

  const subjectName = useCallback(
    (id) => subjectById.get(String(id))?.name || `Subject #${id}`,
    [subjectById],
  );
  const teacherName = useCallback(
    (id) => teacherById.get(String(id)) || `Teacher #${id}`,
    [teacherById],
  );

  const weekColumns = useMemo(
    () => mergeWeekColumns(buildWeekColumns(weekStart), week),
    [weekStart, week],
  );
  const hasSunday = useMemo(
    () => entries.some((entry) => entry.day_of_week === "Sun"),
    [entries],
  );
  const visibleColumns = useMemo(
    () => weekColumns.filter((column) => column.day !== "Sun" || hasSunday),
    [weekColumns, hasSunday],
  );

  const periodRows = useMemo(
    () => buildPeriodRows(periods, entries),
    [periods, entries],
  );
  const entryByCell = useMemo(() => {
    const map = new Map();
    for (const entry of entries) {
      map.set(`${entry.day_of_week}|${entry.period_id}`, entry);
    }
    return map;
  }, [entries]);

  const classTimetableById = useMemo(
    () =>
      new Map(
        (classTimetables || []).map((record) => [
          String(record.classId),
          record.entries || [],
        ]),
      ),
    [classTimetables],
  );

  /**
   * A period is a real break only when every class leaves it unassigned.
   * Looking across the loaded timetables stops one class's free slot from
   * being drawn as a school-wide break.
   */
  const globalBreakPeriods = useMemo(() => {
    const state = new Map();
    for (const record of classTimetables || []) {
      for (const entry of record.entries || []) {
        const key = String(entry.period_id);
        const current = state.get(key) || { hasEntry: false, allEmpty: true };
        current.hasEntry = true;
        if (entry.subject_id != null) current.allEmpty = false;
        state.set(key, current);
      }
    }
    return new Set(
      [...state.entries()]
        .filter(([, value]) => value.hasEntry && value.allEmpty)
        .map(([key]) => key),
    );
  }, [classTimetables]);

  // Breaks are not numbered as teaching periods, so the grid reads P1…P8 on
  // both sides of the break instead of skipping a number.
  const displayPeriodNumber = useMemo(() => {
    const map = new Map();
    let count = 0;
    for (const row of periodRows) {
      if (globalBreakPeriods.has(String(row.period_id))) continue;
      count += 1;
      map.set(String(row.period_id), count);
    }
    return map;
  }, [periodRows, globalBreakPeriods]);

  const eventByDate = useMemo(() => buildEventDateMap(events), [events]);

  useEffect(() => {
    if (!visibleColumns.length) return;
    if (mobileDay && visibleColumns.some((column) => column.day === mobileDay)) return;
    const todayColumn = visibleColumns.find((column) => column.date === today);
    setMobileDay(todayColumn?.day || visibleColumns[0].day);
  }, [visibleColumns, mobileDay, today]);

  const filteredClasses = useMemo(() => {
    const query = classSearch.trim().toLowerCase();
    const items = [...(classes || [])].sort(compareClassNames);
    if (!query) return items;
    return items.filter((item) =>
      String(item.name || "").toLowerCase().includes(query),
    );
  }, [classes, classSearch]);

  /** Track whether the class rail has more cards off either edge. */
  const syncClassRail = useCallback(() => {
    const rail = classRailRef.current;
    if (!rail) return;
    const maxScroll = rail.scrollWidth - rail.clientWidth;
    const next = {
      left: rail.scrollLeft > 1,
      right: maxScroll > 1 && rail.scrollLeft < maxScroll - 1,
    };
    setRailEdges((prev) =>
      prev.left === next.left && prev.right === next.right ? prev : next,
    );
  }, []);

  useEffect(() => {
    if (classTab !== "classes") return;
    syncClassRail();
    window.addEventListener("resize", syncClassRail);
    return () => window.removeEventListener("resize", syncClassRail);
  }, [classTab, filteredClasses, syncClassRail]);

  const scrollClassRail = useCallback((direction) => {
    const rail = classRailRef.current;
    if (!rail) return;
    const card = rail.querySelector("[data-class-card]");
    const step = card
      ? card.getBoundingClientRect().width + 12
      : Math.round(rail.clientWidth * 0.8);
    rail.scrollBy({ left: direction * step, behavior: "smooth" });
  }, []);

  const dayCountFor = useCallback(
    (classEntries) =>
      (classEntries || []).some((entry) => entry.day_of_week === "Sun") ? 7 : 6,
    [],
  );

  const classSummary = useCallback(
    (classEntries) => {
      const scheduled = (classEntries || []).length;
      const slots = periodRows.length * dayCountFor(classEntries);
      return { scheduled, empty: Math.max(0, slots - scheduled) };
    },
    [periodRows.length, dayCountFor],
  );

  /** Subjects that actually appear in the loaded timetables keep their
      stable colour chip. Test/retired subjects never reach the legend. */
  const legendSubjects = useMemo(() => {
    const ids = new Set();
    for (const record of classTimetables || []) {
      for (const entry of record.entries || []) {
        if (entry.subject_id != null) ids.add(entry.subject_id);
      }
    }
    return (subjects || [])
      .filter((subject) => ids.has(subject.subject_id))
      .sort((a, b) => a.subject_id - b.subject_id);
  }, [classTimetables, subjects]);

  /** School-wide view built from the same per-class timetables as the rail. */
  const weekOverview = useMemo(() => {
    const rows = [...(classes || [])].sort(compareClassNames).map((item) => {
      const classEntries = classTimetableById.get(String(item.class_id)) || [];
      const counts = classSummary(classEntries);
      return {
        classId: item.class_id,
        name: item.name,
        teacher: teacherById.get(String(item.class_teacher_staff_id)) || "",
        ...counts,
      };
    });
    const scheduled = rows.reduce((total, row) => total + row.scheduled, 0);
    const slots = rows.reduce(
      (total, row) => total + row.scheduled + row.empty,
      0,
    );
    return {
      classes: rows.length,
      periodsPerDay: periodRows.length,
      totalPeriods: slots,
      scheduled,
      unassigned: Math.max(0, slots - scheduled),
      rows,
    };
  }, [classes, classTimetableById, classSummary, teacherById, periodRows.length]);

  const teacherBusy = useMemo(() => {
    const map = new Map();
    for (const record of classTimetables || []) {
      for (const entry of record.entries || []) {
        if (!entry.teacher_id) continue;
        const [start, end] = resolveEntryTimes(entry, periodById);
        if (!start || !end) continue;
        const key = `${entry.teacher_id}|${entry.day_of_week}`;
        if (!map.has(key)) map.set(key, []);
        map.get(key).push({ entryId: entry.entry_id, start, end });
      }
    }
    return map;
  }, [classTimetables, periodById]);

  const isTeacherBusy = useCallback(
    (teacherId, day, start, end, ignoreEntryId) => {
      if (!teacherId || !day || !start || !end) return false;
      const slots = teacherBusy.get(`${teacherId}|${day}`) || [];
      return slots.some(
        (slot) =>
          String(slot.entryId) !== String(ignoreEntryId || "") &&
          slot.start < end &&
          start < slot.end,
      );
    },
    [teacherBusy],
  );

  const findClassConflict = useCallback(
    (day, start, end, ignoreEntryId) => {
      if (!day || !start || !end) return null;
      const classEntries =
        classTimetableById.get(String(selectedClassId)) || entries;
      for (const entry of classEntries) {
        if (entry.day_of_week !== day) continue;
        if (String(entry.entry_id) === String(ignoreEntryId || "")) continue;
        const [entryStart, entryEnd] = resolveEntryTimes(entry, periodById);
        if (!entryStart || !entryEnd) continue;
        if (start < entryEnd && end > entryStart) return entry;
      }
      return null;
    },
    [classTimetableById, selectedClassId, entries, periodById],
  );

  const selectedDayColumn = visibleColumns.find((column) => column.day === mobileDay);
  const selectedDayHoliday = selectedDayColumn?.isHoliday
    ? selectedDayColumn.holidayName || "Holiday"
    : null;

  const subjectOptions = useMemo(() => {
    const assigned = new Set(
      entries.map((entry) => entry.subject_id).filter((id) => id != null),
    );
    return (subjects || [])
      .filter(
        (subject) =>
          subject.is_active !== false || assigned.has(subject.subject_id),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [subjects, entries]);

  function selectClass(classId) {
    setSelectedClassId(String(classId));
    setDrawer(null);
    setFormError("");
    setSubmitAttempted(false);
  }

  function changeWeek(nextWeek) {
    setWeekStart(nextWeek);
    setDrawer(null);
    setFormError("");
  }

  function openCell(column, row) {
    const entry = entryByCell.get(`${column.day}|${row.period_id}`);
    setFormError("");
    setSubmitAttempted(false);
    if (entry) {
      const [start, end] = resolveEntryTimes(entry, periodById);
      setDrawer({
        mode: "edit",
        entry,
        day: entry.day_of_week,
        periodId: entry.period_id,
        start,
        end,
        subjectId: entry.subject_id != null ? String(entry.subject_id) : "",
        teacherId: entry.teacher_id != null ? String(entry.teacher_id) : "",
      });
      return;
    }
    const [start, end] = periodRange(row.period_time);
    setDrawer({
      ...EMPTY_DRAWER,
      mode: "create",
      day: column.day,
      periodId: row.period_id,
      start,
      end,
    });
  }

  function openNewPeriod() {
    const lastRow = periodRows[periodRows.length - 1];
    const [lastStart, lastEnd] = lastRow
      ? periodRange(lastRow.period_time)
      : ["09:00", "09:45"];
    const start = lastEnd || lastStart || "09:00";
    const end = addMinutesToTime(start, 45);
    const fallbackDay =
      visibleColumns.find((column) => column.date === today)?.day ||
      visibleColumns[0]?.day ||
      "Mon";
    setFormError("");
    setSubmitAttempted(false);
    setDrawer({
      ...EMPTY_DRAWER,
      mode: "new",
      day: mobileDay || fallbackDay,
      periodId: "",
      start,
      end: end || "09:45",
    });
  }

  function closeDrawer() {
    if (saving) return;
    setDrawer(null);
    setFormError("");
    setSubmitAttempted(false);
  }

  function updateDrawer(patch) {
    setDrawer((current) => (current ? { ...current, ...patch } : current));
  }

  useEffect(() => {
    if (!drawer) return undefined;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (!saving) setDrawer(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [drawer, saving]);

  const drawerPeriod = periodRows.find(
    (row) => String(row.period_id) === String(drawer?.periodId),
  );
  const teacherChoices = (teachers || []).map((teacher) => ({
    ...teacher,
    busy: drawer
      ? isTeacherBusy(
          teacher.teacher_id,
          drawer.day,
          drawer.start,
          drawer.end,
          drawer.entry?.entry_id,
        )
      : false,
  }));

  const timeProblem = drawer
    ? !drawer.start || !drawer.end
      ? "Set a start and end time"
      : isValidTimeRange(drawer.start, drawer.end)
        ? ""
        : "The end time must be later than the start time"
    : "";
  const dayProblem = drawer && !drawer.day ? "Choose a day" : "";
  const showTimeProblem = (submitAttempted || drawer?.start || drawer?.end) && timeProblem;
  const showDayProblem = submitAttempted && dayProblem;

  // A lesson needs a subject and a teacher. An empty subject is the existing
  // model's way of saying "break / non-teaching", and the period list marks a
  // break when every class leaves that slot empty.
  const drawerColumn = drawer
    ? visibleColumns.find((column) => column.day === drawer.day)
    : null;
  const drawerIsBreak = Boolean(
    drawer &&
      !drawer.subjectId &&
      drawer.periodId &&
      globalBreakPeriods.has(String(drawer.periodId)),
  );
  const drawerSlotType = !drawer
    ? ""
    : drawer.subjectId
      ? "Lesson"
      : drawerIsBreak
        ? "Break"
        : "Non-teaching";
  const slotTypeClass = !drawer
    ? ""
    : drawer.subjectId
      ? styles.slotLesson
      : drawerIsBreak
        ? styles.slotBreak
        : styles.slotNonTeaching;
  const teacherProblem =
    drawer && drawer.subjectId && !drawer.teacherId
      ? "Choose a teacher for this lesson"
      : "";
  const showTeacherProblem = Boolean(submitAttempted && teacherProblem);
  const convertingLesson = Boolean(
    drawer?.mode === "edit" && drawer.entry?.subject_id != null && !drawer.subjectId,
  );
  const drawerPeriodLabel =
    drawer?.mode === "new"
      ? "New period"
      : ordinalPeriodLabel(drawerPeriod?.period_no) || "—";
  const drawerDayLabel = DAY_FULL_NAMES[drawer?.day] || drawer?.day || "";

  async function saveDrawer(event) {
    event.preventDefault();
    if (!drawer || saving) return;
    setSubmitAttempted(true);
    setFormError("");
    if (dayProblem || timeProblem || teacherProblem) return;

    const conflict = findClassConflict(
      drawer.day,
      drawer.start,
      drawer.end,
      drawer.entry?.entry_id,
    );
    if (conflict) {
      const [start, end] = resolveEntryTimes(conflict, periodById);
      setFormError(
        `This class already has ${conflict.subject_id ? subjectName(conflict.subject_id) : "a period"} on ${drawer.day} from ${displayTime(start)} to ${displayTime(end)}. Choose a different time.`,
      );
      return;
    }
    if (
      drawer.teacherId &&
      isTeacherBusy(
        drawer.teacherId,
        drawer.day,
        drawer.start,
        drawer.end,
        drawer.entry?.entry_id,
      )
    ) {
      setFormError(
        `${teacherName(drawer.teacherId)} is already teaching another class at this time on ${drawer.day}. Choose a different teacher or time.`,
      );
      return;
    }

    setSaving(true);
    try {
      if (drawer.mode === "edit" && drawer.entry) {
        await timetableApi.updateEntry(
          drawer.entry.entry_id,
          buildUpdateEntryPayload({
            start: drawer.start,
            end: drawer.end,
            subjectId: drawer.subjectId,
            teacherId: drawer.teacherId,
          }),
        );
        toast("Timetable period updated");
      } else {
        await timetableApi.createWeekPeriod(
          selectedClassId,
          buildCreatePeriodPayload({
            start: drawer.start,
            end: drawer.end,
            subjectId: drawer.subjectId,
            teacherId: drawer.teacherId,
            day: drawer.day,
            periodId: drawer.mode === "create" ? drawer.periodId : null,
          }),
        );
        toast(drawer.mode === "new" ? "New period added" : "Period scheduled");
      }
      setDrawer(null);
      setSubmitAttempted(false);
      refreshWeek();
    } catch (err) {
      setFormError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || removing) return;
    setRemoving(true);
    try {
      await timetableApi.deleteEntry(deleteTarget.entry_id);
      toast("Period removed");
      setDeleteTarget(null);
      setDrawer(null);
      refreshWeek();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setRemoving(false);
    }
  }

  async function confirmClear() {
    if (clearing || !selectedClassId) return;
    setClearing(true);
    try {
      const result = await timetableApi.clearClassSchedule(selectedClassId);
      toast(
        `${result.deleted} ${result.deleted === 1 ? "period" : "periods"} cleared from ${className}`,
      );
      setClearOpen(false);
      setDrawer(null);
      refreshWeek();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setClearing(false);
    }
  }

  async function confirmCopy() {
    if (!copySourceId || copying || !selectedClassId) return;
    setCopying(true);
    try {
      const result = await timetableApi.copyClassSchedule(
        selectedClassId,
        copySourceId,
      );
      const sourceName =
        (classes || []).find(
          (item) => String(item.class_id) === String(copySourceId),
        )?.name || "the source class";
      const parts = [
        `${result.copied} ${result.copied === 1 ? "period" : "periods"} copied from ${sourceName}`,
      ];
      if (result.skipped_existing) {
        parts.push(`${result.skipped_existing} already filled`);
      }
      if (result.skipped_conflicts) {
        parts.push(`${result.skipped_conflicts} skipped for a time clash`);
      }
      if (result.teacher_cleared) {
        parts.push(`${result.teacher_cleared} teacher slots left open`);
      }
      toast(parts.join(" · "));
      setCopyOpen(false);
      setCopySourceId("");
      refreshWeek();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setCopying(false);
    }
  }

  async function printTimetable() {
    setBusyAction("print");
    try {
      if (typeof window !== "undefined" && typeof window.print === "function") {
        window.print();
      } else {
        toast("Printing is not available in this browser");
      }
    } finally {
      setBusyAction("");
    }
  }

  async function exportPdf() {
    setBusyAction("pdf");
    try {
      const model = buildTimetablePdfModel({
        className,
        weekLabel: formatWeekRange(weekStart),
        weekStart,
        columns: visibleColumns,
        rows: periodRows,
        entryAt: (periodId, day) => entryByCell.get(`${day}|${periodId}`),
        subjectName,
        teacherName,
      });
      await downloadTimetablePdf(model);
    } catch {
      toast("Could not export the timetable PDF");
    } finally {
      setBusyAction("");
    }
  }

  const headerControls = (
    <div className={styles.headerControls}>
      <label className={styles.yearPicker}>
        <CalendarDays className={styles.yearIcon} size={16} aria-hidden="true" />
        <span className={styles.yearPrefix}>Academic Year:</span>
        <Select
          value={academicYearId}
          onChange={(event) => setAcademicYearId(event.target.value)}
          aria-label="Academic year"
          disabled={!(years || []).length}
        >
          {!(years || []).length && <option value="">No academic years</option>}
          {(years || []).map((year) => (
            <option key={year.year_id} value={year.year_id}>
              {year.name}
            </option>
          ))}
        </Select>
      </label>
      <div className={styles.weekNav} role="group" aria-label="Timetable week">
        <button
          className={styles.weekArrow}
          type="button"
          onClick={() => changeWeek(shiftWeekIso(weekStart, -1))}
          aria-label="Previous week"
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <div className={styles.weekPill}>
          <span className={styles.weekRange}>
            {formatWeekRangeLabel(weekStart, visibleColumns.length || 6)}
          </span>
          {/* The range pill is the week picker: the real date input sits
              invisibly on top so the visible label can match the design. */}
          <DatePicker
            className={styles.weekPicker}
            type="date"
            value={weekStart}
            onChange={(event) => {
              if (event.target.value) changeWeek(startOfWeekIso(event.target.value));
            }}
            aria-label="Jump to week"
          />
        </div>
        <button
          className={styles.weekArrow}
          type="button"
          onClick={() => changeWeek(shiftWeekIso(weekStart, 1))}
          aria-label="Next week"
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
      <button
        className={styles.weekButton}
        type="button"
        onClick={() => changeWeek(startOfWeekIso())}
        aria-pressed={weekStart === startOfWeekIso()}
      >
        Today
      </button>
    </div>
  );

  const kpiCards = [
    {
      key: "classes",
      label: "Total Classes",
      value: weekOverview.classes,
      icon: Users,
      tone: styles.kpiToneBlue,
    },
    {
      key: "periods",
      label: "Total Periods (Per Week)",
      value: weekOverview.totalPeriods,
      icon: Layers,
      tone: styles.kpiToneGreen,
    },
    {
      key: "scheduled",
      label: "Scheduled Periods",
      value: weekOverview.scheduled,
      icon: BookOpen,
      tone: styles.kpiToneTeal,
    },
    {
      key: "unassigned",
      label: "Unassigned Periods",
      value: weekOverview.unassigned,
      icon: Clock,
      tone: styles.kpiToneRose,
    },
  ];


  return (
    <AdminShell>
      <PageHeader
        title="Manage Timetable"
        subtitle="Manage weekly class schedules, subjects and periods."
        icon={<CalendarClock size={22} aria-hidden="true" />}
        action={headerControls}
      />

      <section className={styles.kpiRow} aria-label="Timetable summary">
        {kpiCards.map(({ key, label, value, icon: Icon, tone }) => (
          <article key={key} className={`${styles.kpiCard} ${tone}`}>
            <span className={styles.kpiIcon} aria-hidden="true">
              <Icon size={20} />
            </span>
            <span className={styles.kpiText}>
              <small>{label}</small>
              <strong>{value}</strong>
            </span>
          </article>
        ))}
      </section>

      <section className={styles.classSection} aria-label="Select class">
        <div className={styles.classToolbar}>
          <div className={styles.classTabs} role="tablist" aria-label="Class view">
            <button
              className={`${styles.classTab} ${classTab === "classes" ? styles.classTabActive : ""}`}
              type="button"
              role="tab"
              aria-selected={classTab === "classes"}
              onClick={() => setClassTab("classes")}
            >
              <Users size={15} aria-hidden="true" />
              Classes
            </button>
            <button
              className={`${styles.classTab} ${classTab === "overview" ? styles.classTabActive : ""}`}
              type="button"
              role="tab"
              aria-selected={classTab === "overview"}
              onClick={() => setClassTab("overview")}
            >
              <BarChart3 size={15} aria-hidden="true" />
              Overview
            </button>
          </div>

          {classTab === "classes" && (
            <label className={styles.searchBox}>
              <Search size={15} aria-hidden="true" />
              <span className="sr-only">Search classes</span>
              <input
                value={classSearch}
                onChange={(event) => setClassSearch(event.target.value)}
                placeholder="Search class by name…"
                aria-label="Search classes"
              />
            </label>
          )}

          <div className={styles.classActions}>
            <button
              className={styles.toolButton}
              type="button"
              onClick={() => {
                setCopySourceId("");
                setCopyOpen(true);
              }}
              disabled={
                !(classes || []).some(
                  (item) => String(item.class_id) !== String(selectedClassId),
                )
              }
              title="Copy a weekly template from another class"
            >
              <ClipboardCopy size={15} aria-hidden="true" />
              Copy From Class
            </button>
            <button
              className={styles.toolButton}
              type="button"
              onClick={exportPdf}
              disabled={busyAction === "pdf"}
            >
              <FileText size={15} aria-hidden="true" />
              Export PDF
            </button>
            <button
              className={styles.toolButton}
              type="button"
              onClick={printTimetable}
              disabled={busyAction === "print"}
            >
              <Printer size={15} aria-hidden="true" />
              Print
            </button>
          </div>
        </div>

        <ErrorBanner message={classesError || classTimetablesError} />
        {classTab === "overview" ? (
          <div className={styles.classOverview} role="tabpanel" aria-label="Overview">
            <div className={styles.overviewStats}>
              {[
                {
                  key: "classes",
                  label: "Classes",
                  value: weekOverview.classes,
                  icon: GraduationCap,
                  tone: styles.overviewToneTeal,
                },
                {
                  key: "periods",
                  label: "Periods / day",
                  value: weekOverview.periodsPerDay,
                  icon: CalendarClock,
                  tone: styles.overviewToneViolet,
                },
                {
                  key: "scheduled",
                  label: "Scheduled periods",
                  value: weekOverview.scheduled,
                  icon: BookOpen,
                  tone: styles.overviewToneGreen,
                },
                {
                  key: "unassigned",
                  label: "Unassigned periods",
                  value: weekOverview.unassigned,
                  icon: CalendarX2,
                  tone: styles.overviewToneRose,
                },
              ].map(({ key, label, value, icon: Icon, tone }) => (
                <div key={key} className={`${styles.overviewStat} ${tone}`}>
                  <span className={styles.overviewStatIcon} aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <span>
                    <small>{label}</small>
                    <strong>{value}</strong>
                  </span>
                </div>
              ))}
            </div>

            <div className={styles.overviewCoverage}>
              <div className={styles.overviewCoverageHead}>
                <h3>Coverage by class</h3>
                <p>Assigned periods in the weekly template. Pick a row to open that class.</p>
              </div>
              <ul className={styles.coverageList}>
                {weekOverview.rows.map((row) => {
                  const total = row.scheduled + row.empty;
                  const percent = total
                    ? Math.round((row.scheduled / total) * 100)
                    : 0;
                  return (
                    <li key={row.classId}>
                      <button
                        className={styles.coverageRow}
                        type="button"
                        onClick={() => {
                          selectClass(row.classId);
                          setClassTab("classes");
                        }}
                        aria-label={`${row.name}, ${row.scheduled} of ${total} periods assigned, open class`}
                      >
                        <span className={styles.coverageName}>{row.name}</span>
                        <span className={styles.coverageTeacher}>
                          {row.teacher || "No class teacher"}
                        </span>
                        <span className={styles.coverageBar} aria-hidden="true">
                          <span
                            className={styles.coverageFill}
                            style={{ width: `${percent}%` }}
                          />
                        </span>
                        <span className={styles.coverageValue}>
                          {row.scheduled} / {total}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        ) : classesLoading || classTimetablesLoading ? (
          <LoadingState label="Loading classes…" />
        ) : !(classes || []).length ? (
          <EmptyState>No classes available. Create a class first.</EmptyState>
        ) : !filteredClasses.length ? (
          <EmptyState>No classes match “{classSearch}”.</EmptyState>
        ) : (
          <div className={styles.classRailWrap} role="tabpanel" aria-label="Classes">
            <button
              className={`${styles.railArrow} ${styles.railArrowLeft}`}
              type="button"
              onClick={() => scrollClassRail(-1)}
              disabled={!railEdges.left}
              aria-label="Scroll classes left"
            >
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
            <div className={styles.classRail} ref={classRailRef} onScroll={syncClassRail}>
              {filteredClasses.map((item) => {
                const classEntries = classTimetableById.get(String(item.class_id)) || [];
                const counts = classSummary(classEntries);
                const total = counts.scheduled + counts.empty;
                const selected = String(selectedClassId) === String(item.class_id);
                const teacher = teacherById.get(String(item.class_teacher_staff_id));
                return (
                  <button
                    key={item.class_id}
                    className={`${styles.classCard} ${selected ? styles.classCardSelected : ""}`}
                    type="button"
                    onClick={() => selectClass(item.class_id)}
                    aria-pressed={selected}
                    aria-label={`${item.name}, ${counts.scheduled} periods scheduled, ${counts.empty} empty`}
                    data-class-card
                  >
                    <span className={styles.classIcon} aria-hidden="true">
                      <GraduationCap size={18} />
                    </span>
                    <span className={styles.classCardBody}>
                      <span className={styles.classCardName}>{item.name}</span>
                      <span className={styles.classTeacher}>
                        {teacher ? `Teacher: ${teacher}` : "No class teacher assigned"}
                      </span>
                      <span className={styles.classCounts}>
                        <strong>{counts.scheduled}</strong> / {total} periods
                      </span>
                    </span>
                    {selected && (
                      <span className={styles.selectedTick} aria-hidden="true">
                        <Check size={13} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <button
              className={`${styles.railArrow} ${styles.railArrowRight}`}
              type="button"
              onClick={() => scrollClassRail(1)}
              disabled={!railEdges.right}
              aria-label="Scroll classes right"
            >
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        )}
      </section>

      <ErrorBanner message={weekError} />

      {!selectedClassId ? (
        <EmptyState>Select a class to manage its timetable.</EmptyState>
      ) : (
        <section className={styles.timetableCard} aria-label={`Timetable for ${className}`}>
          <div className={`${styles.timetableHead} ${styles.noPrint}`}>
            <div className={styles.timetableHeading}>
              <span className={styles.timetableIcon} aria-hidden="true">
                <GraduationCap size={20} />
              </span>
              <div className={styles.timetableTitleBlock}>
                <h2 className={styles.timetableTitle}>Timetable – {className}</h2>
                <p className={styles.timetableWeek}>
                  Week: {formatWeekRange(weekStart)}
                </p>
              </div>
            </div>
            <div className={styles.timetableActions}>
              <button
                className={styles.primaryButton}
                type="button"
                onClick={openNewPeriod}
                disabled={!selectedClassId}
              >
                <Plus size={16} aria-hidden="true" />
                Add Period
              </button>
              <button
                className={`${styles.footerButton} ${styles.clearButton}`}
                type="button"
                onClick={() => setClearOpen(true)}
                disabled={!entries.length}
              >
                <Trash2 size={15} aria-hidden="true" />
                Clear Schedule
              </button>
            </div>
          </div>

          {weekLoading && !week ? (
            <LoadingState label="Loading timetable…" />
          ) : !periodRows.length ? (
            <EmptyState>
              No periods defined yet. Use Add Period to create the first one.
            </EmptyState>
          ) : (
            <div className={styles.printArea}>
              <div className={styles.printHeader}>
                <strong>
                  Timetable – {className}
                </strong>
                <span>{formatWeekRange(weekStart)}</span>
              </div>
              {visibleColumns.some((column) => column.isHoliday) && (
                <div className={styles.holidayNotice} role="status">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span>
                    School closed{" "}
                    {visibleColumns
                      .filter((column) => column.isHoliday)
                      .map(
                        (column) =>
                          `${column.day} ${formatHolidayDate(column.date)} (${column.holidayName || "Holiday"})`,
                      )
                      .join(" · ")}
                    . Regular periods are paused for those dates; the weekly
                    template stays intact.
                  </span>
                </div>
              )}

              <div className={styles.desktopGrid}>
                <div className={styles.tableWrap}>
                  <table className={styles.grid}>
                    <thead>
                      <tr>
                        <th scope="col" className={styles.periodHead}>
                          Period
                        </th>
                        <th scope="col" className={styles.timeHead}>
                          Time
                        </th>
                        {visibleColumns.map((column) => {
                          const event = eventByDate.get(column.date);
                          return (
                            <th
                              key={column.day}
                              scope="col"
                              className={[
                                styles.dayHead,
                                column.date === today ? styles.dayHeadToday : "",
                                column.isHoliday ? styles.dayHeadHoliday : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              <span className={styles.dayName}>
                                {DAY_FULL_NAMES[column.day] || column.day}
                              </span>
                              <span className={styles.dayDate}>
                                {formatHolidayDate(column.date)}
                              </span>
                              {column.isHoliday && (
                                <span className={styles.holidayChip}>
                                  {column.holidayName || "Holiday"}
                                </span>
                              )}
                              {event && !column.isHoliday && (
                                <span className={styles.eventChip} title={event.title}>
                                  {EVENT_LABELS[event.event_type] || "Event"}
                                </span>
                              )}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {periodRows.map((row) => {
                        if (globalBreakPeriods.has(String(row.period_id))) {
                          return (
                            <tr key={row.period_id} className={styles.breakRow}>
                              <th scope="row" className={styles.periodCell} />
                              <td className={styles.timeCell}>
                                <span className={styles.timeValue}>
                                  {displayPeriodRange(row.period_time)}
                                </span>
                              </td>
                              <td
                                className={styles.breakCell}
                                colSpan={visibleColumns.length}
                              >
                                <span className={styles.breakBand}>
                                  <Coffee size={15} aria-hidden="true" />
                                  {breakLabel(row.period_time)}
                                </span>
                              </td>
                            </tr>
                          );
                        }

                        const periodLabel =
                          displayPeriodNumber.get(String(row.period_id)) ??
                          row.period_no;

                        return (
                          <tr key={row.period_id}>
                            <th scope="row" className={styles.periodCell}>
                              <span className={styles.periodNo}>
                                {periodLabel != null ? `P${periodLabel}` : "P–"}
                              </span>
                            </th>
                            <td className={styles.timeCell}>
                              <span className={styles.timeValue}>
                                {displayPeriodRange(row.period_time) || "—"}
                              </span>
                            </td>
                            {visibleColumns.map((column) => {
                              const entry = entryByCell.get(
                                `${column.day}|${row.period_id}`,
                              );
                              const isToday = column.date === today;
                              const paused =
                                entry && column.isHoliday && !entry.is_holiday_override;
                              if (!entry) {
                                return (
                                  <td
                                    key={column.day}
                                    className={`${styles.slotCell} ${column.isHoliday ? styles.slotHoliday : ""} ${isToday ? styles.slotToday : ""}`}
                                  >
                                    <button
                                      className={styles.emptySlot}
                                      type="button"
                                      onClick={() => openCell(column, row)}
                                      aria-label={`Add a period on ${column.day} at ${row.period_time}`}
                                    >
                                      {column.isHoliday ? (
                                        <span className={styles.closedLabel}>
                                          School closed
                                        </span>
                                      ) : (
                                        <>
                                          <Plus size={13} aria-hidden="true" />
                                          <span>Empty</span>
                                        </>
                                      )}
                                    </button>
                                  </td>
                                );
                              }
                              const [entryStart, entryEnd] = resolveEntryTimes(
                                entry,
                                periodById,
                              );
                              const subjectLabel = entry.subject_id
                                ? subjectName(entry.subject_id)
                                : "Unassigned";
                              const SubjectIcon = entry.subject_id
                                ? subjectIcon(subjectLabel)
                                : Coffee;
                              return (
                                <td
                                  key={column.day}
                                  className={`${styles.slotCell} ${column.isHoliday ? styles.slotHoliday : ""} ${isToday ? styles.slotToday : ""}`}
                                >
                                  <button
                                    className={[
                                      styles.lesson,
                                      subjectTone(entry.subject_id),
                                      paused ? styles.lessonPaused : "",
                                    ]
                                      .filter(Boolean)
                                      .join(" ")}
                                    type="button"
                                    onClick={() => openCell(column, row)}
                                    aria-label={`Edit ${entry.subject_id ? subjectName(entry.subject_id) : "unassigned period"} on ${column.day} at ${row.period_time}`}
                                    title={`${subjectLabel}${entry.teacher_id ? ` · ${teacherName(entry.teacher_id)}` : ""}`}
                                  >
                                    <span className={styles.lessonIcon} aria-hidden="true">
                                      <SubjectIcon size={15} strokeWidth={2} />
                                    </span>
                                    <span className={styles.lessonBody}>
                                      <span className={styles.lessonSubject}>
                                        {subjectLabel}
                                      </span>
                                      {paused ? (
                                        <span className={styles.pausedTag}>Paused</span>
                                      ) : (
                                        <span className={styles.lessonTime}>
                                          {cellRange(entryStart, entryEnd)}
                                        </span>
                                      )}
                                    </span>
                                    {entry.is_holiday_override && column.isHoliday && (
                                      <span className={styles.overrideTag}>Extra class</span>
                                    )}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className={styles.mobileGrid}>
                <div
                  className={styles.mobileDayPicker}
                  role="group"
                  aria-label="Choose a day"
                >
                  {visibleColumns.map((column) => (
                    <button
                      key={column.day}
                      type="button"
                      className={[
                        styles.mobileDayButton,
                        mobileDay === column.day ? styles.mobileDayButtonActive : "",
                        column.isHoliday ? styles.mobileDayButtonHoliday : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={() => setMobileDay(column.day)}
                      aria-pressed={mobileDay === column.day}
                    >
                      <span>{column.day}</span>
                      <small>{formatHolidayDate(column.date).replace(/ \d{4}$/, "")}</small>
                    </button>
                  ))}
                </div>
                {selectedDayHoliday && (
                  <div className={styles.mobileHoliday} role="status">
                    <AlertTriangle size={15} aria-hidden="true" />
                    School closed — {selectedDayHoliday}
                  </div>
                )}
                <div className={styles.mobilePeriods}>
                  {periodRows.map((row) => {
                    if (globalBreakPeriods.has(String(row.period_id))) {
                      return (
                        <div key={row.period_id} className={styles.mobileBreak}>
                          <Coffee size={15} aria-hidden="true" />
                          {breakLabel(row.period_time)}
                        </div>
                      );
                    }
                    const column =
                      selectedDayColumn || visibleColumns[0] || { day: mobileDay };
                    const entry = entryByCell.get(`${column.day}|${row.period_id}`);
                    const paused =
                      entry && column.isHoliday && !entry.is_holiday_override;
                    const [mobileStart, mobileEnd] = entry
                      ? resolveEntryTimes(entry, periodById)
                      : [];
                    const mobilePeriodLabel =
                      displayPeriodNumber.get(String(row.period_id)) ??
                      row.period_no;
                    return (
                      <button
                        key={row.period_id}
                        type="button"
                        className={`${styles.mobilePeriodCard} ${entry ? subjectTone(entry.subject_id) : styles.mobilePeriodEmpty} ${paused ? styles.lessonPaused : ""}`}
                        onClick={() => openCell(column, row)}
                      >
                        <span className={styles.mobilePeriodMeta}>
                          <span className={styles.mobilePeriodNo}>
                            {mobilePeriodLabel != null
                              ? `P${mobilePeriodLabel}`
                              : "Period"}
                          </span>
                          <span className={styles.mobilePeriodTime}>
                            {row.period_time || "—"}
                          </span>
                        </span>
                        {entry ? (
                          <>
                            <span className={styles.mobileSubject}>
                              {entry.subject_id
                                ? subjectName(entry.subject_id)
                                : "Unassigned"}
                            </span>
                            <span className={styles.mobileDetail}>
                              {cellRange(mobileStart, mobileEnd)}
                              {entry.teacher_id
                                ? ` · ${teacherName(entry.teacher_id)}`
                                : ""}
                            </span>
                            {paused && (
                              <span className={styles.pausedTag}>Paused for holiday</span>
                            )}
                          </>
                        ) : (
                          <span className={styles.mobileEmptyLabel}>
                            {column.isHoliday ? "School closed" : "+ Add period"}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className={`${styles.timetableFooter} ${styles.noPrint}`}>
            <span className={styles.legendLabel}>Subject Colours:</span>
            <div className={styles.legendItems}>
              {legendSubjects.map((subject) => (
                <span
                  key={subject.subject_id}
                  className={`${styles.legendChip} ${subjectTone(subject.subject_id)}`}
                >
                  <span className={styles.legendSwatch} aria-hidden="true" />
                  {subject.name}
                </span>
              ))}
              <span className={`${styles.legendChip} ${styles.legendEmpty}`}>
                <span className={styles.legendSwatch} aria-hidden="true" />
                Empty
              </span>
            </div>
          </div>
        </section>
      )}

      {drawer && (
        <>
          <div
            className={styles.drawerBackdrop}
            onClick={closeDrawer}
            aria-hidden="true"
          />
          <aside
            className={styles.drawer}
            role="dialog"
            aria-modal="true"
            aria-labelledby="timetable-drawer-title"
          >
            <div className={styles.drawerTop}>
              <div className={styles.drawerHeading}>
                <div className={styles.drawerTitleRow}>
                  <h2 id="timetable-drawer-title" className={styles.drawerTitle}>
                    {drawer.mode === "edit" ? "Edit Period" : "Add Period"}
                  </h2>
                  <span
                    className={`${styles.slotBadge} ${slotTypeClass}`}
                    title="Slot type follows the subject: a subject makes it a lesson"
                  >
                    {drawerSlotType}
                  </span>
                </div>
                <p className={styles.drawerSubtitle}>
                  {className} · {drawerDayLabel} · {drawerPeriodLabel}
                  {drawer.mode === "edit" ? " · weekly template" : ""}
                </p>
              </div>
              <button
                className={styles.drawerClose}
                type="button"
                onClick={closeDrawer}
                aria-label="Close period form"
                disabled={saving}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <form className={styles.drawerForm} onSubmit={saveDrawer} noValidate>
              <div className={styles.drawerBody}>
                <div className={styles.drawerField}>
                  <label className={styles.fieldLabel} htmlFor="tt-class">
                    Class <span className={styles.requiredMark}>*</span>
                  </label>
                  <div className={`${styles.fieldControl} ${styles.readOnlyControl}`}>
                    <span className={styles.fieldIcon} aria-hidden="true">
                      <GraduationCap size={17} />
                    </span>
                    <input
                      id="tt-class"
                      className={styles.textControl}
                      type="text"
                      value={className}
                      readOnly
                      aria-readonly="true"
                    />
                  </div>
                  <span className={styles.fieldHint}>
                    Set by the class you selected on the timetable.
                  </span>
                </div>

                <div className={styles.drawerField}>
                  <label className={styles.fieldLabel} htmlFor="tt-day">
                    Day <span className={styles.requiredMark}>*</span>
                  </label>
                  <div
                    className={`${styles.fieldControl} ${
                      drawer.mode !== "new" ? styles.readOnlyControl : ""
                    }`}
                  >
                    <span className={styles.fieldIcon} aria-hidden="true">
                      <CalendarDays size={17} />
                    </span>
                    <Select
                      id="tt-day"
                      className={styles.selectControl}
                      value={drawer.day}
                      onChange={(event) => updateDrawer({ day: event.target.value })}
                      disabled={drawer.mode !== "new"}
                      aria-label="Day"
                      aria-required="true"
                      aria-invalid={Boolean(showDayProblem)}
                    >
                      {TIMETABLE_DAYS.map((day) => (
                        <option key={day} value={day}>
                          {DAY_FULL_NAMES[day] || day}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <span className={styles.fieldHint}>
                    {drawer.mode === "new"
                      ? "The new period is added to this day."
                      : "The day is fixed for an existing period."}
                  </span>
                  {showDayProblem && (
                    <span className={styles.fieldError} role="alert">
                      {dayProblem}
                    </span>
                  )}
                </div>

                <div className={styles.drawerField}>
                  <label className={styles.fieldLabel} htmlFor="tt-period">
                    Period Number <span className={styles.requiredMark}>*</span>
                  </label>
                  <div className={`${styles.fieldControl} ${styles.readOnlyControl}`}>
                    <span className={styles.fieldIcon} aria-hidden="true">
                      <ListOrdered size={17} />
                    </span>
                    <input
                      id="tt-period"
                      className={styles.textControl}
                      type="text"
                      value={drawerPeriodLabel}
                      readOnly
                      aria-readonly="true"
                    />
                  </div>
                  <span className={styles.fieldHint}>
                    {drawerPeriod?.period_time
                      ? `Shared period time: ${drawerPeriod.period_time}`
                      : "A new period row gets the next free period number."}
                  </span>
                </div>

                <div className={styles.drawerField}>
                  <label className={styles.fieldLabel} htmlFor="tt-subject">
                    Subject <span className={styles.requiredMark}>*</span>
                  </label>
                  <div className={styles.fieldControl}>
                    <span className={styles.fieldIcon} aria-hidden="true">
                      <BookOpen size={17} />
                    </span>
                    <Select
                      id="tt-subject"
                      className={styles.selectControl}
                      value={drawer.subjectId}
                      onChange={(event) => {
                        const subjectId = event.target.value;
                        // Clearing the subject is an explicit move to a
                        // non-teaching slot, so the teacher goes with it.
                        updateDrawer({
                          subjectId,
                          teacherId: subjectId ? drawer.teacherId : "",
                        });
                      }}
                      aria-label="Subject"
                      aria-required="true"
                    >
                      <option value="">No subject — non-teaching slot</option>
                      {subjectOptions.map((subject) => (
                        <option key={subject.subject_id} value={subject.subject_id}>
                          {subject.name}
                          {subject.is_active === false ? " (inactive)" : ""}
                        </option>
                      ))}
                    </Select>
                  </div>
                  {drawer.subjectId ? (
                    <span className={styles.fieldHint}>
                      A lesson needs both a subject and a teacher.
                    </span>
                  ) : (
                    <span className={styles.fieldHint}>
                      Leave empty for a break or non-teaching slot; no teacher is
                      required.
                    </span>
                  )}
                  {convertingLesson && (
                    <span className={styles.fieldWarning} role="status">
                      <AlertTriangle size={14} aria-hidden="true" />
                      Saving removes this lesson and turns the slot into a
                      non-teaching slot.
                    </span>
                  )}
                </div>

                <div className={styles.drawerField}>
                  <label className={styles.fieldLabel} htmlFor="tt-teacher">
                    Teacher
                    {drawer.subjectId && (
                      <span className={styles.requiredMark}>*</span>
                    )}
                  </label>
                  <div
                    className={`${styles.fieldControl} ${
                      drawer.subjectId ? "" : styles.readOnlyControl
                    }`}
                  >
                    <span className={styles.fieldIcon} aria-hidden="true">
                      <UserRound size={17} />
                    </span>
                    <Select
                      id="tt-teacher"
                      className={styles.selectControl}
                      value={drawer.teacherId}
                      onChange={(event) =>
                        updateDrawer({ teacherId: event.target.value })
                      }
                      disabled={!drawer.subjectId}
                      aria-label="Teacher"
                      aria-required={drawer.subjectId ? "true" : "false"}
                    >
                      <option value="">
                        {drawer.subjectId ? "Choose a teacher" : "Not required"}
                      </option>
                      {teacherChoices.map((teacher) => (
                        <option
                          key={teacher.teacher_id}
                          value={teacher.teacher_id}
                          disabled={teacher.busy}
                        >
                          {teacher.name}
                          {teacher.busy ? " (busy at this time)" : ""}
                        </option>
                      ))}
                    </Select>
                  </div>
                  {!drawer.subjectId && (
                    <span className={styles.fieldHint}>
                      Teacher is only required when the slot is a lesson.
                    </span>
                  )}
                  {showTeacherProblem && (
                    <span className={styles.fieldError} role="alert">
                      {teacherProblem}
                    </span>
                  )}
                  {drawer.teacherId &&
                    teacherChoices.find(
                      (teacher) =>
                        String(teacher.teacher_id) === String(drawer.teacherId),
                    )?.busy && (
                      <span className={styles.fieldError} role="alert">
                        This teacher already has a class at this time.
                      </span>
                    )}
                </div>

                <div className={styles.drawerRow}>
                  <div className={styles.drawerField}>
                    <label className={styles.fieldLabel} htmlFor="tt-start">
                      Start Time
                      {drawer.mode !== "create" && (
                        <span className={styles.requiredMark}>*</span>
                      )}
                    </label>
                    <div className={styles.fieldControl}>
                      <span className={styles.fieldIcon} aria-hidden="true">
                        <Clock size={17} />
                      </span>
                      <input
                        id="tt-start"
                        className={`${styles.textControl} ${styles.timeControl}`}
                        type="time"
                        value={drawer.start}
                        onChange={(event) =>
                          updateDrawer({ start: event.target.value })
                        }
                        readOnly={drawer.mode === "create"}
                        aria-invalid={Boolean(showTimeProblem)}
                        aria-required={drawer.mode !== "create" ? "true" : "false"}
                      />
                    </div>
                  </div>
                  <div className={styles.drawerField}>
                    <label className={styles.fieldLabel} htmlFor="tt-end">
                      End Time
                      {drawer.mode !== "create" && (
                        <span className={styles.requiredMark}>*</span>
                      )}
                    </label>
                    <div className={styles.fieldControl}>
                      <span className={styles.fieldIcon} aria-hidden="true">
                        <Clock size={17} />
                      </span>
                      <input
                        id="tt-end"
                        className={`${styles.textControl} ${styles.timeControl}`}
                        type="time"
                        value={drawer.end}
                        onChange={(event) =>
                          updateDrawer({ end: event.target.value })
                        }
                        readOnly={drawer.mode === "create"}
                        aria-invalid={Boolean(showTimeProblem)}
                        aria-required={drawer.mode !== "create" ? "true" : "false"}
                      />
                    </div>
                  </div>
                </div>
                {showTimeProblem && (
                  <span className={styles.fieldError} role="alert">
                    {timeProblem}
                  </span>
                )}
                {drawer.mode === "create" && (
                  <p className={styles.drawerNote}>
                    This cell uses the shared period row. Its time is fixed so
                    every class stays aligned; edit the period to adjust it.
                  </p>
                )}
                {drawer.mode === "new" && (
                  <p className={styles.drawerNote}>
                    A new period row is created and added to {drawerDayLabel}. Other
                    days stay empty until you schedule them.
                  </p>
                )}

                {drawerColumn?.isHoliday && (
                  <div className={styles.drawerHolidayNote} role="note">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>
                      {drawerDayLabel} {formatHolidayDate(drawerColumn.date)} is a
                      school holiday ({drawerColumn.holidayName || "Holiday"}).
                      Saving updates the recurring weekly template; no periods are
                      deleted.
                    </span>
                  </div>
                )}

                {formError && (
                  <div className={styles.formError} role="alert">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>{formError}</span>
                  </div>
                )}
              </div>

              <div className={styles.drawerFooter}>
                <div className={styles.footerDelete}>
                  {drawer.mode === "edit" && (
                    <button
                      className={styles.drawerDelete}
                      type="button"
                      onClick={() => setDeleteTarget(drawer.entry)}
                      disabled={saving || removing}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                      Delete
                    </button>
                  )}
                </div>
                <div className={styles.footerActions}>
                  <button
                    className={styles.drawerCancel}
                    type="button"
                    onClick={closeDrawer}
                    disabled={saving}
                  >
                    Cancel
                  </button>
                  <button
                    className={styles.drawerSave}
                    type="submit"
                    disabled={saving}
                  >
                    {saving ? (
                      "Saving…"
                    ) : (
                      <>
                        <Check size={17} aria-hidden="true" />
                        {drawer.mode === "edit" ? "Save Changes" : "Add Period"}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </aside>
        </>
      )}

      <ConfirmAction
        open={Boolean(deleteTarget)}
        title="Delete this period?"
        message={
          deleteTarget
            ? `This removes ${deleteTarget.subject_id ? subjectName(deleteTarget.subject_id) : "the unassigned period"} on ${deleteTarget.day_of_week} from ${className}. Other periods are not affected.`
            : ""
        }
        confirmLabel={removing ? "Deleting…" : "Delete period"}
        busy={removing}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmAction
        open={clearOpen}
        title="Clear the weekly schedule?"
        message={`This removes all ${entries.length} scheduled periods from ${className}. Shared period rows and other classes are not affected.`}
        confirmLabel={clearing ? "Clearing…" : "Clear Schedule"}
        busy={clearing}
        onConfirm={confirmClear}
        onCancel={() => setClearOpen(false)}
      />

      {copyOpen && (
        <Modal
          onClose={() => {
            if (!copying) setCopyOpen(false);
          }}
          titleId="copy-title"
          overlayClassName="confirm-overlay"
          panelClassName={styles.modalCard}
        >
          <div className={styles.modalHead}>
            <h2 id="copy-title" className={styles.drawerTitle}>
              Copy timetable from another class
            </h2>
            <button
              className={styles.drawerClose}
              type="button"
              onClick={() => setCopyOpen(false)}
              aria-label="Close copy dialog"
              disabled={copying}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <p className={styles.modalText}>
            Copies the source class's subjects and times into empty slots in{" "}
            <strong>{className}</strong>. Filled slots stay as they are. A
            teacher who is already booked at that time is left unassigned so
            the copy never creates a clash.
          </p>
          <div className="field">
            <label htmlFor="copy-source">Copy from</label>
            <Select
              id="copy-source"
              value={copySourceId}
              onChange={(event) => setCopySourceId(event.target.value)}
              aria-label="Source class"
            >
              <option value="">Select a class</option>
              {(classes || [])
                .filter(
                  (item) => String(item.class_id) !== String(selectedClassId),
                )
                .map((item) => (
                  <option key={item.class_id} value={item.class_id}>
                    {item.name}
                  </option>
                ))}
            </Select>
          </div>
          <div className={styles.modalActions}>
            <button
              className={styles.secondaryButton}
              type="button"
              onClick={() => setCopyOpen(false)}
              disabled={copying}
            >
              Cancel
            </button>
            <button
              className="btn primary"
              type="button"
              onClick={confirmCopy}
              disabled={copying || !copySourceId}
            >
              {copying ? "Copying…" : "Copy timetable"}
            </button>
          </div>
        </Modal>
      )}
    </AdminShell>
  );
}
