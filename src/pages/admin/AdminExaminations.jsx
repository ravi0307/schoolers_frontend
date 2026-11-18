import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Plus,
  Search,
  SlidersHorizontal,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ArrowUpDown,
  CalendarDays,
  CalendarCheck,
  FileText,
  PlayCircle,
  CheckCircle2,
  XCircle,
  BookOpen,
  Users,
  Activity,
  Eye,
  Pencil,
  MoreHorizontal,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner } from "../../components/ui/Primitives";
import Modal from "../../components/ui/Modal";
import { apiErrorMessage } from "../../api/client";
import styles from "./AdminExaminations.module.css";

/**
 * Examinations — dark dashboard shell with pastel stat cards, a filter card
 * and the examination table.
 *
 * Status shown here is the computed `display_status` from the backend
 * (Draft / Scheduled / In Progress / Published / Cancelled), which folds in
 * session progress. Drafts are the only examinations the API lets you edit
 * or delete; everything else moves through publish / cancel.
 */

const ITEMS_PER_PAGE_OPTIONS = [10, 25, 50, 100];

const EMPTY_FILTERS = { search: "", year: "", type: "all", klass: "all", status: "all" };

const STAT_CARDS = [
  { key: "total", label: "Total Examinations", hint: "All examinations (current & past)", Icon: CalendarDays, tone: "total" },
  { key: "draft", label: "Draft", hint: "Under preparation", Icon: FileText, tone: "draft" },
  { key: "scheduled", label: "Scheduled", hint: "Upcoming examinations", Icon: CalendarCheck, tone: "scheduled" },
  { key: "inProgress", label: "In Progress", hint: "Currently conducting", Icon: PlayCircle, tone: "progress" },
  { key: "published", label: "Published", hint: "Results published", Icon: CheckCircle2, tone: "published" },
];

const STATUS_META = {
  Draft: { tone: "draft", Icon: FileText },
  Scheduled: { tone: "scheduled", Icon: CalendarDays },
  "In Progress": { tone: "progress", Icon: PlayCircle },
  Published: { tone: "published", Icon: CheckCircle2 },
  Cancelled: { tone: "cancelled", Icon: XCircle },
};

const TYPE_TONES = [
  { match: /unit test/i, tone: "blue" },
  { match: /mid-?term/i, tone: "purple" },
  { match: /annual/i, tone: "amber" },
  { match: /result/i, tone: "mint" },
  { match: /practice|other|event/i, tone: "slate" },
];

function getDisplayStatus(exam) {
  if (exam.display_status) return exam.display_status;
  const status = exam.status;
  if (status === "draft") return "Draft";
  if (status === "cancelled") return "Cancelled";
  if (status === "published") return exam.sessions_count ? "Published" : "Scheduled";
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : "Draft";
}

function statusMeta(displayStatus) {
  return STATUS_META[displayStatus] || { tone: "slate", Icon: FileText };
}

const cap = (value) => value.charAt(0).toUpperCase() + value.slice(1);

function StatusPill({ status }) {
  const { tone, Icon } = statusMeta(status);
  return (
    <span className={`${styles.statusPill} ${styles[`status${cap(tone)}`]}`}>
      <Icon size={13} />
      {status}
    </span>
  );
}

function typeTone(name) {
  const hit = TYPE_TONES.find((t) => t.match.test(name || ""));
  return hit ? hit.tone : "blue";
}

function examIcon(name) {
  if (/sport|athletic/i.test(name || "")) return Activity;
  if (/parent|teacher|meeting/i.test(name || "")) return Users;
  return BookOpen;
}

// The API hands back calendar dates ("2026-11-18"), not instants. Parsing
// those with `new Date` treats them as UTC midnight, which renders as the
// previous day in any negative-UTC-offset browser, so split the value on its
// own dash/slash parts and format the local calendar date directly.
function formatDate(value) {
  if (!value) return "—";
  const text = String(value).trim();
  const match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
    || text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (match) {
    let year, month, day;
    if (match[1].length === 4) {
      [, year, month, day] = match;
    } else {
      [, day, month, year] = match;
    }
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** "Grade 1".."Grade 10" reads better as "Grades 1 – 10". */
function formatClasses(classes) {
  const list = (classes || []).filter(Boolean);
  if (list.length === 0) return "All classes";
  const numbers = list
    .map((c) => Number(String(c).replace(/^Grade\s+/i, "").replace(/[^0-9]/g, "")))
    .filter((n) => Number.isFinite(n) && n > 0);
  // Only compress when every entry is an exact "Grade N" name and the set
  // forms a contiguous sequence — gaps or suffixes like "Grade 1A" must keep
  // their supplied names so the list never implies extra class membership.
  if (numbers.length === list.length) {
    const sorted = [...numbers].sort((a, b) => a - b);
    const contiguous = sorted.every((n, i) => i === 0 || n === sorted[i - 1] + 1);
    if (contiguous) {
      const min = sorted[0];
      const max = sorted[sorted.length - 1];
      return min === max ? `Grade ${min}` : `Grades ${min} – ${max}`;
    }
  }
  if (list.length <= 3) return list.join(", ");
  return `${list.slice(0, 3).join(", ")} +${list.length - 3}`;
}

export default function AdminExaminations() {
  const toast = useToast();

  const years = useApi(() => academicsApi.listAcademicYears(), []);
  const types = useApi(() => academicsApi.listExaminationTypes(), []);
  const classes = useApi(() => academicsApi.listClasses(), []);

  // Filters are drafted in the form and only applied on submit, matching the
  // explicit "Apply Filters" / "Clear Filters" pair in the design.
  const [draftFilters, setDraftFilters] = useState(EMPTY_FILTERS);
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [sortDir, setSortDir] = useState("asc");

  const [drawer, setDrawer] = useState(null); // 'create' | 'edit' | 'view'
  const [activeExam, setActiveExam] = useState(null);
  const [openMenu, setOpenMenu] = useState(null);
  const [menuAnchor, setMenuAnchor] = useState(null); // DOM node of the trigger
  const [confirm, setConfirm] = useState(null); // { kind: 'cancel' | 'delete', exam, reason }
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  // Mutation tokens: a late response only closes the dialog that started it.
  const requestId = useRef(0);
  const menuTriggerRef = useRef(null);

  // The row menu floats outside the table's clipping containers, so it is
  // rendered in a portal positioned from the trigger's own bounding box.
  const openMenuAt = useCallback((exam, trigger) => {
    setMenuAnchor(trigger);
    setOpenMenu(exam.exam_id);
  }, []);

  const closeMenu = useCallback(() => {
    setMenuAnchor(null);
    setOpenMenu(null);
  }, []);

  const [examDraft, setExamDraft] = useState({
    type_id: "",
    year_id: "",
    period_id: "",
    name: "",
    description: "",
  });

  const exams = useApi(
    () => academicsApi.listExaminations(filters.year ? Number(filters.year) : undefined),
    [filters.year]
  );

  // When the year changes the backend result set changes underneath us.
  useEffect(() => {
    setCurrentPage(1);
  }, [filters.year]);

  const filteredExams = useMemo(() => {
    let result = exams.data || [];
    const query = filters.search.trim().toLowerCase();

    if (query) {
      result = result.filter((exam) =>
        exam.name?.toLowerCase().includes(query) ||
        exam.description?.toLowerCase().includes(query) ||
        exam.type_name?.toLowerCase().includes(query) ||
        exam.year_name?.toLowerCase().includes(query) ||
        exam.classes?.some((c) => c.toLowerCase().includes(query))
      );
    }
    if (filters.type !== "all") {
      result = result.filter((exam) => exam.type_id === Number(filters.type));
    }
    if (filters.klass !== "all") {
      result = result.filter((exam) => exam.classes?.includes(filters.klass));
    }
    if (filters.status !== "all") {
      result = result.filter(
        (exam) => getDisplayStatus(exam).toLowerCase().replace(" ", "_") === filters.status
      );
    }

    return [...result].sort((a, b) => {
      const byName = (a.name || "").localeCompare(b.name || "");
      return sortDir === "asc" ? byName : -byName;
    });
  }, [exams.data, filters, sortDir]);

  const stats = useMemo(() => {
    const all = exams.data || [];
    return {
      total: all.length,
      draft: all.filter((e) => getDisplayStatus(e) === "Draft").length,
      scheduled: all.filter((e) => getDisplayStatus(e) === "Scheduled").length,
      inProgress: all.filter((e) => getDisplayStatus(e) === "In Progress").length,
      published: all.filter((e) => getDisplayStatus(e) === "Published").length,
    };
  }, [exams.data]);

  const totalPages = Math.max(1, Math.ceil(filteredExams.length / itemsPerPage));
  const paginatedExams = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredExams.slice(start, start + itemsPerPage);
  }, [filteredExams, currentPage, itemsPerPage]);

  // A mutation can reduce the result count (delete / cancel). If the last
  // page becomes empty, clamp back to the new final page so the empty state
  // is only ever reached when there is genuinely nothing to show.
  useEffect(() => {
    setCurrentPage((p) => Math.min(p, totalPages));
  }, [totalPages]);

  const shownFrom = filteredExams.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
  const shownTo = Math.min(currentPage * itemsPerPage, filteredExams.length);
  const hasActiveFilters = Object.values(filters).some((v) => v && v !== "all");

  const periods = useApi(
    () => (examDraft.year_id ? academicsApi.listAcademicPeriods(Number(examDraft.year_id)) : Promise.resolve([])),
    [examDraft.year_id]
  );

  const activeYears = (years.data || []).filter((y) => y.is_active);
  const activeTypes = (types.data || []).filter((t) => t.is_active);
  const activeClasses = (classes.data || []).filter((c) => c.is_active);

  // ---- Filters ----
  const setDraft = useCallback((patch) => {
    setDraftFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const applyFilters = useCallback((e) => {
    e?.preventDefault();
    setFilters(draftFilters);
    setCurrentPage(1);
  }, [draftFilters]);

  const clearFilters = useCallback(() => {
    setDraftFilters(EMPTY_FILTERS);
    setFilters(EMPTY_FILTERS);
    setCurrentPage(1);
  }, []);

  // ---- Drawers ----
  const openCreate = useCallback(() => {
    setExamDraft({ type_id: "", year_id: "", period_id: "", name: "", description: "" });
    setActiveExam(null);
    setDrawer("create");
  }, []);

  const openEdit = useCallback((exam) => {
    setActiveExam(exam);
    setExamDraft({
      type_id: String(exam.type_id ?? ""),
      year_id: String(exam.year_id ?? ""),
      period_id: exam.period_id ? String(exam.period_id) : "",
      name: exam.name || "",
      description: exam.description || "",
    });
    setDrawer("edit");
  }, []);

  const openView = useCallback((exam) => {
    setActiveExam(exam);
    setDrawer("view");
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawer(null);
    setActiveExam(null);
  }, []);

  const handleCreate = useCallback(async (e) => {
    e.preventDefault();
    if (!examDraft.type_id || !examDraft.year_id || !examDraft.name.trim()) {
      toast("Choose a type, a year, and name the examination");
      return;
    }
    setBusy(true);
    busyRef.current = true;
    const token = ++requestId.current;
    try {
      await academicsApi.createExamination({
        type_id: Number(examDraft.type_id),
        year_id: Number(examDraft.year_id),
        period_id: examDraft.period_id ? Number(examDraft.period_id) : undefined,
        name: examDraft.name.trim(),
        description: examDraft.description.trim() || undefined,
      });
      toast("Draft examination created");
      // Only close the drawer this request opened. A user who opened a
      // different examination while this was saving keeps their dialog.
      if (token === requestId.current && drawer === "create") {
        closeDrawer();
      }
      exams.refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }, [examDraft, toast, closeDrawer, exams, drawer, requestId]);

  const handleUpdate = useCallback(async (e) => {
    e.preventDefault();
    if (!activeExam) return;
    if (!examDraft.name.trim()) {
      toast("Name the examination");
      return;
    }
    setBusy(true);
    busyRef.current = true;
    const token = ++requestId.current;
    try {
      await academicsApi.updateExamination(activeExam.exam_id, {
        name: examDraft.name.trim(),
        description: examDraft.description.trim() || null,
      });
      toast("Examination updated");
      if (token === requestId.current && drawer === "edit") {
        closeDrawer();
      }
      exams.refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }, [activeExam, examDraft, toast, closeDrawer, exams, drawer, requestId]);

  // ---- Row actions ----
  const publishExam = useCallback(async (exam) => {
    if (busyRef.current) return;
    setOpenMenu(null);
    setBusy(true);
    busyRef.current = true;
    requestId.current += 1;
    try {
      await academicsApi.publishExamination(exam.exam_id);
      toast("Examination published");
      exams.refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }, [toast, exams]);

  const submitConfirm = useCallback(async () => {
    if (!confirm || busyRef.current) return;
    if (confirm.kind === "cancel" && !confirm.reason.trim()) {
      toast("A reason is required");
      return;
    }
    setBusy(true);
    busyRef.current = true;
    requestId.current += 1;
    try {
      if (confirm.kind === "cancel") {
        await academicsApi.cancelExamination(confirm.exam.exam_id, confirm.reason.trim());
        toast("Examination cancelled");
      } else {
        await academicsApi.deleteExamination(confirm.exam.exam_id);
        toast("Draft deleted");
      }
      setConfirm(null);
      exams.refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }, [confirm, toast, exams]);

  const pages = useMemo(() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const list = [1, totalPages];
    for (let p = currentPage - 1; p <= currentPage + 1; p += 1) {
      if (p > 1 && p < totalPages) list.push(p);
    }
    return [...new Set(list)].sort((a, b) => a - b);
  }, [totalPages, currentPage]);

  // Look up an examination by id so the portal can render the same menu items
  // without re-deriving them per row.
  const examById = useMemo(() => {
    const map = new Map();
    for (const e of filteredExams) map.set(e.exam_id, e);
    return (id) => map.get(id) || null;
  }, [filteredExams]);

  // The portal menu opens upward when the trigger sits in the last two rows,
  // so it clears the table wrapper's clipping boundary.
  const menuUpFor = (examId) => {
    const exam = examById(examId);
    if (!exam) return false;
    const index = filteredExams.indexOf(exam);
    return index >= filteredExams.length - 2;
  };

  const menuRef = useRef(null);
  useEffect(() => {
    if (openMenu == null) return undefined;
    const onDown = (e) => {
      if (menuRef.current?.contains(e.target)) return;
      if (menuTriggerRef.current?.contains(e.target)) return;
      closeMenu();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [openMenu, closeMenu]);

  // ---- Render ----
  return (
    <AdminShell>
      <div className={styles.pageShell}>
        <div className={styles.pageHeader}>
          <div className={styles.headerRow}>
            <div className={styles.headerLeft}>
              <h1 className={styles.headerTitle}>Examinations</h1>
              <span className={styles.countPill}>
                <CalendarDays size={14} />
                {stats.total} examinations
              </span>
            </div>
            <button className={styles.btnCreate} onClick={openCreate} disabled={busy}>
              <Plus size={18} />
              Create Examination
            </button>
          </div>
          <p className={styles.headerSubtitle}>
            Create and manage school examinations, sessions and publications.
          </p>
        </div>

        {exams.loading && <Spinner />}

        <ErrorBanner message={exams.error || years.error || types.error || classes.error} />

        {!exams.loading && !exams.error && (
          <>
            {/* ---- Stat cards ---- */}
            <div className={styles.statsRow} role="region" aria-label="Examination statistics">
              {STAT_CARDS.map(({ key, label, hint, Icon, tone }) => (
                <div key={key} className={`${styles.statCard} ${styles[`stat${cap(tone)}`]}`}>
                  <span className={`${styles.statIcon} ${styles[`statIcon${cap(tone)}`]}`}>
                    <Icon size={22} />
                  </span>
                  <span className={styles.statBody}>
                    <span className={styles.statCount}>{stats[key]}</span>
                    <span className={styles.statLabel}>{label}</span>
                    <span className={styles.statHint}>{hint}</span>
                  </span>
                </div>
              ))}
            </div>

            {/* ---- Filters ---- */}
            <form className={styles.filterCard} onSubmit={applyFilters} role="search" aria-label="Examination filters">
              <div className={`${styles.filterGroup} ${styles.filterSearch}`}>
                <label className={styles.filterLabel} htmlFor="examSearch">Search Examination</label>
                <div className={styles.searchWrapper}>
                  <Search className={styles.searchIcon} size={16} />
                  <input
                    id="examSearch"
                    type="search"
                    className={styles.filterInput}
                    placeholder="Search by examination name..."
                    value={draftFilters.search}
                    onChange={(e) => setDraft({ search: e.target.value })}
                  />
                </div>
              </div>

              <div className={styles.filterGroup}>
                <label className={styles.filterLabel} htmlFor="examYear">Academic Year</label>
                <div className={styles.selectWrapper}>
                  <select
                    id="examYear"
                    className={styles.filterSelect}
                    value={draftFilters.year}
                    onChange={(e) => setDraft({ year: e.target.value })}
                  >
                    <option value="">All Years</option>
                    {activeYears.map((y) => (
                      <option key={y.year_id} value={y.year_id}>{y.name}</option>
                    ))}
                  </select>
                  <ChevronDown className={styles.selectChevron} size={15} />
                </div>
              </div>

              <div className={styles.filterGroup}>
                <label className={styles.filterLabel} htmlFor="examType">Examination Type</label>
                <div className={styles.selectWrapper}>
                  <select
                    id="examType"
                    className={styles.filterSelect}
                    value={draftFilters.type}
                    onChange={(e) => setDraft({ type: e.target.value })}
                  >
                    <option value="all">All Types</option>
                    {activeTypes.map((t) => (
                      <option key={t.type_id} value={t.type_id}>{t.name}</option>
                    ))}
                  </select>
                  <ChevronDown className={styles.selectChevron} size={15} />
                </div>
              </div>

              <div className={styles.filterGroup}>
                <label className={styles.filterLabel} htmlFor="examClass">Class</label>
                <div className={styles.selectWrapper}>
                  <select
                    id="examClass"
                    className={styles.filterSelect}
                    value={draftFilters.klass}
                    onChange={(e) => setDraft({ klass: e.target.value })}
                  >
                    <option value="all">All Classes</option>
                    {activeClasses.map((c) => (
                      <option key={c.class_id} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                  <ChevronDown className={styles.selectChevron} size={15} />
                </div>
              </div>

              <div className={styles.filterGroup}>
                <label className={styles.filterLabel} htmlFor="examStatus">Status</label>
                <div className={styles.selectWrapper}>
                  <select
                    id="examStatus"
                    className={styles.filterSelect}
                    value={draftFilters.status}
                    onChange={(e) => setDraft({ status: e.target.value })}
                  >
                    <option value="all">All Status</option>
                    <option value="draft">Draft</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="in_progress">In Progress</option>
                    <option value="published">Published</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  <ChevronDown className={styles.selectChevron} size={15} />
                </div>
              </div>

              <div className={styles.filterActions}>
                <button type="submit" className={styles.btnApply}>
                  <SlidersHorizontal size={15} />
                  Apply Filters
                </button>
                <button
                  type="button"
                  className={styles.btnClear}
                  onClick={clearFilters}
                  disabled={!hasActiveFilters && !Object.values(draftFilters).some((v) => v && v !== "all")}
                >
                  <X size={15} />
                  Clear Filters
                </button>
              </div>
            </form>

            {/* ---- Table ---- */}
            <div className={styles.tableCard}>
              {filteredExams.length === 0 ? (
                <div className={styles.emptyState}>
                  <CalendarDays className={styles.emptyStateIcon} size={42} />
                  <h3 className={styles.emptyStateTitle}>No examinations found</h3>
                  <p className={styles.emptyStateText}>
                    {hasActiveFilters
                      ? "Try adjusting your filters or clear them to see all examinations."
                      : "Create your first examination to get started."}
                  </p>
                  {!hasActiveFilters && (
                    <button className={styles.btnCreate} onClick={openCreate}>
                      <Plus size={16} />
                      Create Examination
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className={styles.tableWrapper}>
                    <table className={styles.examTable}>
                      <thead>
                        <tr>
                          <th scope="col">
                            <button
                              type="button"
                              className={styles.sortButton}
                              onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
                            >
                              EXAMINATION
                              <ArrowUpDown size={13} />
                            </button>
                          </th>
                          <th scope="col">ACADEMIC YEAR</th>
                          <th scope="col">TYPE</th>
                          <th scope="col">CLASSES</th>
                          <th scope="col">START DATE</th>
                          <th scope="col">END DATE</th>
                          <th scope="col">STATUS</th>
                          <th scope="col" className={styles.thActions}>ACTIONS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedExams.map((exam) => {
                          const display = getDisplayStatus(exam);
                          const chipTone = typeTone(exam.type_name);
                          const ExamIcon = examIcon(exam.name);
                          const isDraft = display === "Draft";
                          return (
                            <tr key={exam.exam_id}>
                              <td>
                                <div className={styles.examCell}>
                                  <span className={styles.examIcon}>
                                    <ExamIcon size={17} />
                                  </span>
                                  <span className={styles.examCellText}>
                                    <span className={styles.examName}>{exam.name}</span>
                                    {exam.description && (
                                      <span className={styles.examDescription}>{exam.description}</span>
                                    )}
                                  </span>
                                </div>
                              </td>
                              <td className={styles.examYear}>{exam.year_name || "—"}</td>
                              <td>
                                <span className={`${styles.typeChip} ${styles[`typeChip${cap(chipTone)}`]}`}>
                                  {exam.type_name || "—"}
                                </span>
                              </td>
                              <td className={styles.examClasses}>{formatClasses(exam.classes)}</td>
                              <td className={styles.examDate}>{formatDate(exam.start_date)}</td>
                              <td className={styles.examDate}>{formatDate(exam.end_date)}</td>
                              <td>
                                <StatusPill status={display} />
                              </td>
                              <td>
                                <div className={styles.rowActions}>
                                  <button
                                    type="button"
                                    className={styles.iconBtn}
                                    title="View examination"
                                    onClick={() => openView(exam)}
                                  >
                                    <Eye size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    className={styles.iconBtn}
                                    title={isDraft ? "Edit draft" : "Only drafts can be edited"}
                                    onClick={() => openEdit(exam)}
                                    disabled={!isDraft}
                                  >
                                    <Pencil size={15} />
                                  </button>
                                  <div className={styles.menuWrap} ref={openMenu === exam.exam_id ? menuTriggerRef : null}>
                                    <button
                                      type="button"
                                      className={styles.iconBtn}
                                      title="More actions"
                                      aria-haspopup="menu"
                                      aria-expanded={openMenu === exam.exam_id}
                                      onClick={(e) => {
                                        if (openMenu === exam.exam_id) closeMenu();
                                        else openMenuAt(exam, e.currentTarget);
                                      }}
                                    >
                                      <MoreHorizontal size={17} />
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* ---- Row menu (rendered in a portal so the table wrapper's
                  ---- clipping never hides it) ---- */}
                  {openMenu && menuAnchor && createPortal(
                    (() => {
                      const rect = menuAnchor.getBoundingClientRect();
                      const menuWidth = 180;
                      const gap = 6;
                      // Menu has up to 4 items (~180px). Use fixed estimate for
                      // upward positioning since we can't measure before render.
                      const menuHeight = 190;
                      const openUp = menuUpFor(openMenu);
                      const left = rect.right - menuWidth;
                      // rect.top/bottom are viewport-relative; with position:fixed
                      // the style top must also be viewport-relative.
                      const top = openUp
                        ? rect.top - gap - menuHeight
                        : rect.bottom + gap;
                      const style = {
                        position: "fixed",
                        top: `${top}px`,
                        left: `${Math.max(8, left)}px`,
                        width: `${menuWidth}px`,
                        zIndex: 60,
                      };
                      const exam = examById(openMenu);
                      if (!exam) return null;
                      const display = getDisplayStatus(exam);
                      return (
                        <div
                          ref={menuRef}
                          className={styles.rowMenuPortal}
                          style={style}
                          role="menu"
                        >
                          {display === "Draft" && (
                            <>
                              <button
                                type="button"
                                role="menuitem"
                                className={styles.rowMenuItem}
                                onClick={() => {
                                  closeMenu();
                                  publishExam(exam);
                                }}
                              >
                                Publish
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className={styles.rowMenuItem}
                                onClick={() => {
                                  closeMenu();
                                  openEdit(exam);
                                }}
                              >
                                Edit
                              </button>
                            </>
                          )}
                          {display !== "Cancelled" && (
                            <button
                              type="button"
                              role="menuitem"
                              className={styles.rowMenuItem}
                              onClick={() => {
                                closeMenu();
                                setConfirm({ kind: "cancel", exam, reason: "" });
                              }}
                            >
                              Cancel examination
                            </button>
                          )}
                          {display === "Draft" && (
                            <button
                              type="button"
                              role="menuitem"
                              className={`${styles.rowMenuItem} ${styles.rowMenuDanger}`}
                              onClick={() => {
                                closeMenu();
                                setConfirm({ kind: "delete", exam, reason: "" });
                              }}
                            >
                              Delete draft
                            </button>
                          )}
                        </div>
                      );
                    })(),
                    document.body
                  )}

                  {/* ---- Pagination ---- */}
                  <div className={styles.tableFooter} role="navigation" aria-label="Pagination">
                    <span className={styles.footerInfo}>
                      Showing {shownFrom}–{shownTo} of {filteredExams.length} examinations
                    </span>
                    <div className={styles.footerRight}>
                      <div className={styles.rowsPerPage}>
                        <label className={styles.rowsPerPageLabel} htmlFor="rowsPerPage">Rows per page</label>
                        <div className={styles.selectWrapper}>
                          <select
                            id="rowsPerPage"
                            className={styles.rowsPerPageSelect}
                            value={itemsPerPage}
                            onChange={(e) => {
                              setItemsPerPage(Number(e.target.value));
                              setCurrentPage(1);
                            }}
                          >
                            {ITEMS_PER_PAGE_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                          <ChevronDown className={styles.selectChevron} size={14} />
                        </div>
                      </div>
                      <div className={styles.paginationControls}>
                        <button
                          type="button"
                          className={styles.pageBtn}
                          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                          disabled={currentPage === 1}
                          aria-label="Previous page"
                        >
                          <ChevronLeft size={16} />
                        </button>
                        {pages.map((page, idx) => {
                          const prev = pages[idx - 1];
                          const gap = prev && page - prev > 1;
                          return (
                            <span key={page} className={styles.pageItem}>
                              {gap && <span className={styles.pageEllipsis}>…</span>}
                              <button
                                type="button"
                                className={`${styles.pageBtn} ${page === currentPage ? styles.pageBtnActive : ""}`}
                                onClick={() => setCurrentPage(page)}
                                aria-label={`Page ${page}`}
                                aria-current={page === currentPage ? "page" : undefined}
                              >
                                {page}
                              </button>
                            </span>
                          );
                        })}
                        <button
                          type="button"
                          className={styles.pageBtn}
                          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                          disabled={currentPage === totalPages}
                          aria-label="Next page"
                        >
                          <ChevronRight size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </>
        )}

        {/* ---- Create / Edit / View drawer ---- */}
        {drawer && (
          <div className={styles.drawerOverlay} onClick={closeDrawer}>
            <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
              <div className={styles.drawerHeader}>
                <h2>
                  {drawer === "create" && "Create Examination"}
                  {drawer === "edit" && "Edit Examination"}
                  {drawer === "view" && "Examination Details"}
                </h2>
                <button className={styles.drawerClose} onClick={closeDrawer} aria-label="Close">
                  <X size={19} />
                </button>
              </div>

              {drawer === "view" && activeExam ? (
                <div className={styles.drawerBody}>
                  <dl className={styles.detailList}>
                    <div className={styles.detailRow}>
                      <dt>Name</dt>
                      <dd>{activeExam.name}</dd>
                    </div>
                    <div className={styles.detailRow}>
                      <dt>Status</dt>
                      <dd>
                        <StatusPill status={getDisplayStatus(activeExam)} />
                      </dd>
                    </div>
                    <div className={styles.detailRow}>
                      <dt>Type</dt>
                      <dd>{activeExam.type_name || "—"}</dd>
                    </div>
                    <div className={styles.detailRow}>
                      <dt>Academic year</dt>
                      <dd>{activeExam.year_name || "—"}</dd>
                    </div>
                    <div className={styles.detailRow}>
                      <dt>Classes</dt>
                      <dd>{formatClasses(activeExam.classes)}</dd>
                    </div>
                    <div className={styles.detailRow}>
                      <dt>Start date</dt>
                      <dd>{formatDate(activeExam.start_date)}</dd>
                    </div>
                    <div className={styles.detailRow}>
                      <dt>End date</dt>
                      <dd>{formatDate(activeExam.end_date)}</dd>
                    </div>
                    <div className={styles.detailRow}>
                      <dt>Sessions</dt>
                      <dd>{activeExam.sessions_count ?? 0}</dd>
                    </div>
                    <div className={styles.detailRow}>
                      <dt>Description</dt>
                      <dd>{activeExam.description || "—"}</dd>
                    </div>
                  </dl>
                  <div className={styles.drawerFooter}>
                    <button type="button" className={styles.btnClear} onClick={closeDrawer}>
                      Close
                    </button>
                  </div>
                </div>
              ) : (
                <form className={styles.drawerForm} onSubmit={drawer === "create" ? handleCreate : handleUpdate}>
                  <div className={styles.drawerBody}>
                    <div className={styles.field}>
                      <label className={styles.fieldLabel} htmlFor="examName">Name *</label>
                      <input
                        id="examName"
                        className={styles.fieldInput}
                        value={examDraft.name}
                        onChange={(e) => setExamDraft({ ...examDraft, name: e.target.value })}
                        placeholder="e.g., Mid Term Examination 2024"
                        required
                        autoFocus
                      />
                    </div>

                    {drawer === "create" && (
                      <>
                        <div className={styles.field}>
                          <label className={styles.fieldLabel} htmlFor="examTypeField">Type *</label>
                          <div className={styles.selectWrapper}>
                            <select
                              id="examTypeField"
                              className={styles.filterSelect}
                              value={examDraft.type_id}
                              onChange={(e) => setExamDraft({ ...examDraft, type_id: e.target.value })}
                              required
                            >
                              <option value="">Select type</option>
                              {activeTypes.map((t) => (
                                <option key={t.type_id} value={t.type_id}>
                                  {t.name} (max {t.default_max_marks})
                                </option>
                              ))}
                            </select>
                            <ChevronDown className={styles.selectChevron} size={15} />
                          </div>
                        </div>

                        <div className={styles.field}>
                          <label className={styles.fieldLabel} htmlFor="examYearField">Academic Year *</label>
                          <div className={styles.selectWrapper}>
                            <select
                              id="examYearField"
                              className={styles.filterSelect}
                              value={examDraft.year_id}
                              onChange={(e) => setExamDraft({ ...examDraft, year_id: e.target.value, period_id: "" })}
                              required
                            >
                              <option value="">Select year</option>
                              {activeYears.map((y) => (
                                <option key={y.year_id} value={y.year_id}>{y.name}</option>
                              ))}
                            </select>
                            <ChevronDown className={styles.selectChevron} size={15} />
                          </div>
                        </div>

                        <div className={styles.field}>
                          <label className={styles.fieldLabel} htmlFor="examPeriodField">Term (optional)</label>
                          <div className={styles.selectWrapper}>
                            <select
                              id="examPeriodField"
                              className={styles.filterSelect}
                              value={examDraft.period_id}
                              onChange={(e) => setExamDraft({ ...examDraft, period_id: e.target.value })}
                            >
                              <option value="">No term</option>
                              {(periods.data || []).filter((p) => p.is_active !== false).map((p) => (
                                <option key={p.period_id} value={p.period_id}>{p.name}</option>
                              ))}
                            </select>
                            <ChevronDown className={styles.selectChevron} size={15} />
                          </div>
                        </div>
                      </>
                    )}

                    <div className={styles.field}>
                      <label className={styles.fieldLabel} htmlFor="examDescription">Description (optional)</label>
                      <textarea
                        id="examDescription"
                        className={styles.fieldTextarea}
                        value={examDraft.description}
                        onChange={(e) => setExamDraft({ ...examDraft, description: e.target.value })}
                        rows={3}
                        placeholder="Brief description of this examination..."
                      />
                    </div>
                  </div>

                  <div className={styles.drawerFooter}>
                    <button type="button" className={styles.btnClear} onClick={closeDrawer}>
                      Cancel
                    </button>
                    <button type="submit" className={styles.btnApply} disabled={busy}>
                      {drawer === "create" ? "Create Draft" : "Save Changes"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* ---- Cancel / delete confirmation ---- */}
        {confirm && (
          <Modal
            titleId="confirmExaminationTitle"
            onClose={() => setConfirm(null)}
            panelClassName={styles.confirmPanel}
          >
            <div className={styles.modalHeader}>
              <h3 id="confirmExaminationTitle">{confirm.kind === "cancel" ? "Cancel Examination" : "Delete Draft"}</h3>
            </div>
            <div className={styles.modalBody}>
              <p className={styles.modalText}>
                {confirm.kind === "cancel" ? (
                  <>
                    Cancel <strong>&ldquo;{confirm.exam.name}&rdquo;</strong>? Published results keep
                    their original format; the reason is recorded in the audit trail.
                  </>
                ) : (
                  <>
                    Delete draft <strong>&ldquo;{confirm.exam.name}&rdquo;</strong> and its sessions?
                    This cannot be undone.
                  </>
                )}
              </p>
              {confirm.kind === "cancel" && (
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="cancelReason">Reason *</label>
                  <textarea
                    id="cancelReason"
                    className={styles.fieldTextarea}
                    rows={3}
                    value={confirm.reason}
                    onChange={(e) => setConfirm({ ...confirm, reason: e.target.value })}
                    placeholder="Why is this examination being cancelled?"
                  />
                </div>
              )}
            </div>
            <div className={styles.modalFooter}>
              <button type="button" className={styles.btnClear} onClick={() => setConfirm(null)}>
                Keep it
              </button>
              <button
                type="button"
                className={`${styles.btnApply} ${styles.btnDanger}`}
                onClick={submitConfirm}
                disabled={busy}
              >
                {confirm.kind === "cancel" ? "Cancel Examination" : "Delete"}
              </button>
            </div>
          </Modal>
        )}
      </div>
    </AdminShell>
  );
}
