import { useState, useMemo, useCallback, Fragment } from "react";
import { Plus, Search, Filter, X, ChevronLeft, ChevronRight } from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty } from "../../components/ui/Primitives";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import { apiErrorMessage } from "../../api/client";
import styles from "./AdminExaminations.module.css";

/**
 * Examinations List View — matches mockup design
 * Features: Stats cards, Filters, Table with pagination, Create examination
 */

const ITEMS_PER_PAGE_OPTIONS = [10, 25, 50, 100];

// Status mapping for display
const STATUS_MAP = {
  draft: "Draft",
  scheduled: "Scheduled",
  in_progress: "In Progress",
  published: "Published",
  cancelled: "Cancelled",
};

const STATUS_TONE = {
  draft: "warning",
  scheduled: "info",
  in_progress: "primary",
  published: "success",
  cancelled: "error",
};

function getDisplayStatus(exam) {
  // Use the computed display_status from backend if available
  if (exam.display_status) {
    return exam.display_status;
  }
  // Fallback computation
  const status = exam.status;
  if (status === "draft") return "Draft";
  if (status === "cancelled") return "Cancelled";
  if (status === "published") {
    // Check session statuses if available
    if (exam.sessions_count === 0 || exam.sessions_count === undefined) return "Scheduled";
    // Backend computes this, but fallback:
    return "Published";
  }
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function getStatusTone(displayStatus) {
  const key = displayStatus.toLowerCase().replace(" ", "_");
  return STATUS_TONE[key] || "mute";
}

export default function AdminExaminations() {
  // Data fetching
  const years = useApi(() => academicsApi.listAcademicYears(), []);
  const types = useApi(() => academicsApi.listExaminationTypes(), []);
  const classes = useApi(() => academicsApi.listClasses(), []);
  
  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);
  
  // Create exam drawer
  const [showCreateDrawer, setShowCreateDrawer] = useState(false);
  const [examDraft, setExamDraft] = useState({
    type_id: "",
    year_id: "",
    period_id: "",
    name: "",
    description: "",
  });
  const [drawerBusy, setDrawerBusy] = useState(false);
  
  // Fetch examinations with year filter
  const exams = useApi(
    () => academicsApi.listExaminations(yearFilter ? Number(yearFilter) : undefined),
    [yearFilter]
  );

  // Compute filtered and paginated data
  const filteredExams = useMemo(() => {
    let result = exams.data || [];
    
    // Search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      result = result.filter((exam) =>
        exam.name?.toLowerCase().includes(query) ||
        exam.type_name?.toLowerCase().includes(query) ||
        exam.year_name?.toLowerCase().includes(query) ||
        exam.classes?.some((c) => c.toLowerCase().includes(query))
      );
    }
    
    // Type filter
    if (typeFilter) {
      result = result.filter((exam) => exam.type_id === Number(typeFilter));
    }
    
    // Class filter
    if (classFilter) {
      result = result.filter((exam) => exam.classes?.includes(classFilter));
    }
    
    // Status filter (using display_status or computed)
    if (statusFilter) {
      result = result.filter((exam) => {
        const display = getDisplayStatus(exam);
        return display.toLowerCase().replace(" ", "_") === statusFilter;
      });
    }
    
    return result;
  }, [exams.data, searchQuery, typeFilter, classFilter, statusFilter]);

  // Stats computation
  const stats = useMemo(() => {
    const allExams = exams.data || [];
    const total = allExams.length;
    
    const draft = allExams.filter((e) => getDisplayStatus(e) === "Draft").length;
    const scheduled = allExams.filter((e) => getDisplayStatus(e) === "Scheduled").length;
    const inProgress = allExams.filter((e) => getDisplayStatus(e) === "In Progress").length;
    const published = allExams.filter((e) => getDisplayStatus(e) === "Published").length;
    const cancelled = allExams.filter((e) => getDisplayStatus(e) === "Cancelled").length;
    
    return { total, draft, scheduled, inProgress, published, cancelled };
  }, [exams.data]);

  // Pagination
  const totalPages = Math.ceil(filteredExams.length / itemsPerPage) || 1;
  const paginatedExams = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredExams.slice(start, start + itemsPerPage);
  }, [filteredExams, currentPage, itemsPerPage]);

  // Reset to page 1 when filters change
  const handleFilterChange = useCallback(() => {
    setCurrentPage(1);
  }, []);

  // Create examination
  const handleCreateExam = async (e) => {
    e.preventDefault();
    if (!examDraft.type_id || !examDraft.year_id || !examDraft.name.trim()) {
      toast("Choose a type, a year, and name the examination");
      return;
    }
    setDrawerBusy(true);
    try {
      await academicsApi.createExamination({
        type_id: Number(examDraft.type_id),
        year_id: Number(examDraft.year_id),
        period_id: examDraft.period_id ? Number(examDraft.period_id) : undefined,
        name: examDraft.name.trim(),
        description: examDraft.description.trim() || undefined,
      });
      toast("Draft examination created");
      setExamDraft({ type_id: "", year_id: "", period_id: "", name: "", description: "" });
      setShowCreateDrawer(false);
      exams.refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setDrawerBusy(false);
    }
  };

  // Clear all filters
  const clearFilters = () => {
    setSearchQuery("");
    setYearFilter("");
    setTypeFilter("");
    setClassFilter("");
    setStatusFilter("");
    setCurrentPage(1);
  };

  // Check if any filter is active
  const hasActiveFilters = searchQuery || yearFilter || typeFilter || classFilter || statusFilter;

  // Periods for create drawer
  const periods = useApi(
    () => (examDraft.year_id ? academicsApi.listAcademicPeriods(Number(examDraft.year_id)) : Promise.resolve([])),
    [examDraft.year_id]
  );

  const activeYears = (years.data || []).filter((y) => y.is_active);
  const activeTypes = (types.data || []).filter((t) => t.is_active);
  const activeClasses = (classes.data || []).filter((c) => c.is_active);

  return (
    <AdminShell>
      {/* Page Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerRow}>
          <div className={styles.headerLeft}>
            <h1 className={styles.headerTitle}>Examinations</h1>
            {exams.data && (
              <span className={styles.badgeCount}>{exams.data.length} examinations</span>
            )}
          </div>
          <div className={styles.headerActions}>
            <button
              className="btn primary"
              onClick={() => setShowCreateDrawer(true)}
              disabled={drawerBusy}
            >
              <Plus size={16} /> Create Examination
            </button>
          </div>
        </div>
      </div>

      {exams.loading && (
        <div className={styles.tableLoading}>
          <Spinner />
        </div>
      )}

      <ErrorBanner message={exams.error || years.error || types.error || classes.error} />

      {!exams.loading && !exams.error && (
        <>
          {/* Stats Cards Row */}
          <div className={styles.statsRow} role="region" aria-label="Examination statistics">
            <div className={styles.statCard}>
              <div className={styles.statCardTop}>
                <div className={styles.statIcon}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </div>
              </div>
              <div className={styles.statCount}>{stats.total}</div>
              <div className={styles.statLabel}>Total Examinations</div>
            </div>
            
            <div className={styles.statCard}>
              <div className={styles.statCardTop}>
                <div className={`${styles.statIcon} ${styles.statIcon.draft}`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                </div>
              </div>
              <div className={styles.statCount}>{stats.draft}</div>
              <div className={styles.statLabel}>Draft</div>
            </div>
            
            <div className={styles.statCard}>
              <div className={styles.statCardTop}>
                <div className={`${styles.statIcon} ${styles.statIcon.scheduled}`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                </div>
              </div>
              <div className={styles.statCount}>{stats.scheduled}</div>
              <div className={styles.statLabel}>Scheduled</div>
            </div>
            
            <div className={styles.statCard}>
              <div className={styles.statCardTop}>
                <div className={`${styles.statIcon} ${styles.statIcon.inProgress}`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                  </svg>
                </div>
              </div>
              <div className={styles.statCount}>{stats.inProgress}</div>
              <div className={styles.statLabel}>In Progress</div>
            </div>
            
            <div className={styles.statCard}>
              <div className={styles.statCardTop}>
                <div className={`${styles.statIcon} ${styles.statIcon.published}`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <polyline points="22 4 12 14.01 9 11.01" />
                  </svg>
                </div>
              </div>
              <div className={styles.statCount}>{stats.published}</div>
              <div className={styles.statLabel}>Published</div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className={styles.filterBar} role="search" aria-label="Examination filters">
            <div className={`${styles.filterGroup} ${styles.search}`}>
              <label className={styles.filterLabel} htmlFor="search">Search</label>
              <div style={{ position: "relative" }}>
                <Search className={styles.searchIcon} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", width: 16, height: 16, color: "var(--color-text-muted)", pointerEvents: "none" }} />
                <input
                  id="search"
                  type="text"
                  className={styles.filterInput}
                  placeholder="Search examinations..."
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); handleFilterChange(); }}
                  style={{ paddingLeft: "36px" }}
                />
              </div>
            </div>
            
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel} htmlFor="yearFilter">Academic Year</label>
              <Select
                id="yearFilter"
                value={yearFilter}
                onChange={(e) => { setYearFilter(e.target.value); handleFilterChange(); }}
                aria-label="Filter by academic year"
              >
                <option value="">All years</option>
                {activeYears.map((y) => (
                  <option key={y.year_id} value={y.year_id}>{y.name}</option>
                ))}
              </Select>
            </div>
            
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel} htmlFor="typeFilter">Examination Type</label>
              <Select
                id="typeFilter"
                value={typeFilter}
                onChange={(e) => { setTypeFilter(e.target.value); handleFilterChange(); }}
                aria-label="Filter by examination type"
              >
                <option value="">All types</option>
                {activeTypes.map((t) => (
                  <option key={t.type_id} value={t.type_id}>{t.name}</option>
                ))}
              </Select>
            </div>
            
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel} htmlFor="classFilter">Class</label>
              <Select
                id="classFilter"
                value={classFilter}
                onChange={(e) => { setClassFilter(e.target.value); handleFilterChange(); }}
                aria-label="Filter by class"
              >
                <option value="">All classes</option>
                {activeClasses.map((c) => (
                  <option key={c.class_id} value={c.name}>{c.name}</option>
                ))}
              </Select>
            </div>
            
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel} htmlFor="statusFilter">Status</label>
              <Select
                id="statusFilter"
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); handleFilterChange(); }}
                aria-label="Filter by status"
              >
                <option value="">All statuses</option>
                <option value="draft">Draft</option>
                <option value="scheduled">Scheduled</option>
                <option value="in_progress">In Progress</option>
                <option value="published">Published</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            </div>
            
            <div className={`${styles.filterGroup} ${styles.actions}`}>
              <button
                className={`btn ${hasActiveFilters ? "primary" : ""}`}
                onClick={clearFilters}
                disabled={!hasActiveFilters}
              >
                <Filter size={16} /> Apply
              </button>
              {hasActiveFilters && (
                <button
                  className="btn"
                  onClick={clearFilters}
                >
                  <X size={16} /> Clear
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          <div className={styles.tableContainer}>
            {paginatedExams.length === 0 ? (
              <div className={styles.emptyState}>
                <svg className={styles.emptyStateIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                  <path d="M9 14h11" />
                  <path d="M9 18h7" />
                </svg>
                <div className={styles.emptyStateTitle}>No examinations found</div>
                <div className={styles.emptyStateText}>
                  {hasActiveFilters
                    ? "Try adjusting your filters or clear them to see all examinations."
                    : "Create your first examination to get started."}
                </div>
                {!hasActiveFilters && (
                  <button className="btn primary" style={{ marginTop: "var(--space-4)" }} onClick={() => setShowCreateDrawer(true)}>
                    <Plus size={16} /> Create Examination
                  </button>
                )}
              </div>
            ) : (
              <table className={styles.examTable} role="grid">
                <thead>
                  <tr>
                    <th scope="col">EXAMINATION</th>
                    <th scope="col">ACADEMIC YEAR</th>
                    <th scope="col">TYPE</th>
                    <th scope="col">CLASSES</th>
                    <th scope="col">START DATE</th>
                    <th scope="col">END DATE</th>
                    <th scope="col">STATUS</th>
                    <th scope="col">ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedExams.map((exam) => (
                    <tr key={exam.exam_id}>
                      <td>
                        <div className={styles.examName}>{exam.name}</div>
                        {exam.description && (
                          <div className={styles.examMeta}>
                            <span className={styles.examType}>{exam.description}</span>
                          </div>
                        )}
                      </td>
                      <td>
                        <div className={styles.examYear}>{exam.year_name || "—"}</div>
                        {exam.period_id && exam.period_name && (
                          <div className={styles.examType}>{exam.period_name}</div>
                        )}
                      </td>
                      <td>
                        <div>{exam.type_name || "—"}</div>
                      </td>
                      <td>
                        <div className={styles.classesCell}>
                          {(exam.classes || []).slice(0, 3).map((cls, idx) => (
                            <span key={idx} className={styles.classChip}>{cls}</span>
                          ))}
                          {(exam.classes || []).length > 3 && (
                            <span className={styles.classChipMore}>
                              +{(exam.classes || []).length - 3} more
                            </span>
                          )}
                          {(!exam.classes || exam.classes.length === 0) && (
                            <span className={styles.classChipMore}>No classes</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className={`${styles.dateCell} ${exam.start_date ? "" : styles.empty}`}>
                          {exam.start_date ? new Date(exam.start_date).toLocaleDateString() : "—"}
                        </div>
                      </td>
                      <td>
                        <div className={`${styles.dateCell} ${exam.end_date ? "" : styles.empty}`}>
                          {exam.end_date ? new Date(exam.end_date).toLocaleDateString() : "—"}
                        </div>
                      </td>
                      <td>
                        <span className={`${styles.statusPill} ${styles.statusPill[getStatusTone(getDisplayStatus(exam))]}`}>
                          {getDisplayStatus(exam)}
                        </span>
                      </td>
                      <td>
                        <div className={styles.actionsCell}>
                          <button
                            className={`${styles.actionBtn} ${styles.actionBtn.primary}`}
                            onClick={() => setShowCreateDrawer(true)}
                            title="View/Edit"
                          >
                            Edit
                          </button>
                          {getDisplayStatus(exam) === "Draft" && (
                            <button
                              className={`${styles.actionBtn} ${styles.actionBtn.primary}`}
                              onClick={async () => {
                                try {
                                  await academicsApi.publishExamination(exam.exam_id);
                                  toast("Examination published");
                                  exams.refetch();
                                } catch (err) {
                                  toast(apiErrorMessage(err));
                                }
                              }}
                            >
                              Publish
                            </button>
                          )}
                          {getDisplayStatus(exam) !== "Cancelled" && (
                            <button
                              className={`${styles.actionBtn} ${styles.actionBtn.danger}`}
                              onClick={async () => {
                                const reason = window.prompt("Reason for cancellation (recorded in history):", "");
                                if (reason === null) return;
                                if (!reason.trim()) {
                                  toast("A reason is required");
                                  return;
                                }
                                try {
                                  await academicsApi.cancelExamination(exam.exam_id, reason.trim());
                                  toast("Examination cancelled");
                                  exams.refetch();
                                } catch (err) {
                                  toast(apiErrorMessage(err));
                                }
                              }}
                            >
                              Cancel
                            </button>
                          )}
                          {getDisplayStatus(exam) === "Draft" && (
                            <button
                              className={`${styles.actionBtn} ${styles.actionBtn.danger}`}
                              onClick={async () => {
                                if (!window.confirm(`Delete draft "${exam.name}" and its sessions?`)) return;
                                try {
                                  await academicsApi.deleteExamination(exam.exam_id);
                                  toast("Draft deleted");
                                  exams.refetch();
                                } catch (err) {
                                  toast(apiErrorMessage(err));
                                }
                              }}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination */}
          {paginatedExams.length > 0 && (
            <div className={styles.pagination} role="navigation" aria-label="Pagination">
              <div className={styles.paginationInfo}>
                Showing {(currentPage - 1) * itemsPerPage + 1} to {Math.min(currentPage * itemsPerPage, filteredExams.length)} of {filteredExams.length} examinations
              </div>
              <div className={styles.rowsPerPage}>
                <span className={styles.rowsPerPageLabel}>Rows per page:</span>
                <select
                  className={styles.rowsPerPageSelect}
                  value={itemsPerPage}
                  onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                >
                  {ITEMS_PER_PAGE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
              <div className={styles.paginationControls}>
                <button
                  className={styles.pageBtn}
                  onClick={() => setCurrentPage(1)}
                  disabled={currentPage === 1}
                  aria-label="First page"
                >
                  <ChevronLeft size={16} />
                  <ChevronLeft size={16} />
                </button>
                <button
                  className={styles.pageBtn}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={16} />
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((page) => {
                    if (totalPages <= 7) return true;
                    if (page <= 2) return true;
                    if (page > totalPages - 2) return true;
                    if (page >= currentPage - 1 && page <= currentPage + 1) return true;
                    return false;
                  })
                  .map((page, idx, arr) => {
                    const showEllipsisBefore = idx > 0 && page - arr[idx - 1] > 1;
                    const showEllipsisAfter = idx < arr.length - 1 && arr[idx + 1] - page > 1;
                    return (
                      <Fragment key={page}>
                        {showEllipsisBefore && <span className={styles.pageEllipsis}>…</span>}
                        <button
                          className={`${styles.pageBtn} ${page === currentPage ? styles.active : ""}`}
                          onClick={() => setCurrentPage(page)}
                          aria-label={`Page ${page}`}
                          aria-current={page === currentPage ? "page" : undefined}
                        >
                          {page}
                        </button>
                        {showEllipsisAfter && <span className={styles.pageEllipsis}>…</span>}
                      </Fragment>
                    );
                  })}
                <button
                  className={styles.pageBtn}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  aria-label="Next page"
                >
                  <ChevronRight size={16} />
                </button>
                <button
                  className={styles.pageBtn}
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={currentPage === totalPages}
                  aria-label="Last page"
                >
                  <ChevronRight size={16} />
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}

          {/* Create Examination Drawer */}
          {showCreateDrawer && (
            <div className={styles.drawerOverlay} onClick={() => setShowCreateDrawer(false)}>
              <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
                <div className={styles.drawerHeader}>
                  <h2>Create Examination</h2>
                  <button className={styles.btnIcon} onClick={() => setShowCreateDrawer(false)} aria-label="Close">
                    <X size={20} />
                  </button>
                </div>
                <form onSubmit={handleCreateExam}>
                  <div className={styles.drawerBody}>
                    <div className={styles.grid2}>
                      <div className="field">
                        <label>Name *</label>
                        <input
                          value={examDraft.name}
                          onChange={(e) => setExamDraft({ ...examDraft, name: e.target.value })}
                          placeholder="e.g., Mid Term Examination 2024"
                          required
                        />
                      </div>
                      <div className="field">
                        <label>Type *</label>
                        <Select
                          value={examDraft.type_id}
                          onChange={(e) => setExamDraft({ ...examDraft, type_id: e.target.value })}
                          aria-label="Examination type"
                          required
                        >
                          <option value="">Select type</option>
                          {activeTypes.map((t) => (
                            <option key={t.type_id} value={t.type_id}>{t.name} (max {t.default_max_marks})</option>
                          ))}
                        </Select>
                      </div>
                      <div className="field">
                        <label>Academic Year *</label>
                        <Select
                          value={examDraft.year_id}
                          onChange={(e) => setExamDraft({ ...examDraft, year_id: e.target.value, period_id: "" })}
                          aria-label="Academic year"
                          required
                        >
                          <option value="">Select year</option>
                          {activeYears.map((y) => (
                            <option key={y.year_id} value={y.year_id}>{y.name}</option>
                          ))}
                        </Select>
                      </div>
                      <div className="field">
                        <label>Term (optional)</label>
                        <Select
                          value={examDraft.period_id}
                          onChange={(e) => setExamDraft({ ...examDraft, period_id: e.target.value })}
                          aria-label="Academic term"
                        >
                          <option value="">No term</option>
                          {(periods.data || []).filter((p) => p.is_active !== false).map((p) => (
                            <option key={p.period_id} value={p.period_id}>{p.name}</option>
                          ))}
                        </Select>
                      </div>
                      <div className={`${styles.field} ${styles.fieldFull}`}>
                        <label>Description (optional)</label>
                        <textarea
                          value={examDraft.description}
                          onChange={(e) => setExamDraft({ ...examDraft, description: e.target.value })}
                          rows={3}
                          placeholder="Brief description of this examination..."
                        />
                      </div>
                    </div>
                  </div>
                  <div className={styles.drawerFooter}>
                    <button type="button" className="btn" onClick={() => setShowCreateDrawer(false)}>Cancel</button>
                    <button type="submit" className="btn primary" disabled={drawerBusy}>
                      {drawerBusy ? <Spinner size={16} /> : "Create Draft"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}
    </AdminShell>
  );
}