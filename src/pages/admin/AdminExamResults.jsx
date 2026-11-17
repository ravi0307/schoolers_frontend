import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import {
  Download,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  FileText,
  Printer,
  Search,
  Users,
  X,
  Trophy,
  AlertTriangle,
  BarChart2,
  Folder,
  Filter,
  Eye,
  MoreHorizontal,
  Table2,
  CalendarDays,
  History,
  MessageSquare,
  Home,
  CircleSlash,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import PageHeader from "../../components/ui/PageHeader";
import { Spinner, ErrorBanner, Empty } from "../../components/ui/Primitives";
import * as academicsApi from "../../api/academics";
import * as marksApi from "../../api/marks";
import styles from "./AdminExamResults.module.css";

const PAGE_SIZE_OPTIONS = [10, 20, 50];

export default function AdminExamResults() {
  const { user } = useAuth();
  const school_id = user?.schoolId;
  const toast = useToast();

  // Exam selector state
  const [exams, setExams] = useState([]);
  const [selectedExam, setSelectedExam] = useState(null);
  const [examLoading, setExamLoading] = useState(true);
  const [examError, setExamError] = useState(null);

  // Filter state
  const [selectedClass, setSelectedClass] = useState(null);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchText, setSearchText] = useState("");
  const [pageSize, setPageSize] = useState(10);

  // KPI state
  const [kpiOverview, setKpiOverview] = useState(null);

  // Results listing state
  const [results, setResults] = useState(null);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [resultsError, setResultsError] = useState(null);
  const [allClasses, setAllClasses] = useState([]);
  const [allSubjects, setAllSubjects] = useState([]);
  const [reportCardBusy, setReportCardBusy] = useState(false);

  // Pagination and sorting
  const [currentPage, setCurrentPage] = useState(1);
  const [sortBy, setSortBy] = useState("admission_no");
  const [sortOrder, setSortOrder] = useState("asc");

  // Student drawer state
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [drawerTab, setDrawerTab] = useState("subject-wise");

  // Computed filter options (moved from renderFilterCard to useMemo properly)
  // Filter options come from the full class/subject catalog, not just the
// current page — otherwise classes and subjects that appear only on later
// pages are unavailable until those pages are visited.
  const classOptions = useMemo(() => {
    if (!allClasses.length) return [];
    return allClasses
      .map((cls) => ({ value: String(cls.class_id), label: cls.name }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [allClasses]);

  const subjectOptions = useMemo(() => {
    if (!allSubjects.length) return [];
    return allSubjects
      .map((subj) => ({ value: String(subj.subject_id), label: subj.name }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [allSubjects]);

  const yearOptions = useMemo(() => {
    const years = new Set(exams.map((e) => e.year_name).filter(Boolean));
    if (selectedExam?.year_name) years.add(selectedExam.year_name);
    return Array.from(years);
  }, [exams, selectedExam]);

  // Load published examinations
  useEffect(() => {
    setExamLoading(true);
    setExamError(null);
    Promise.all([
      academicsApi.listExaminations(),
      academicsApi.listClasses(),
      academicsApi.listSubjects(),
    ]).then(([examData, classData, subjectData]) => {
      const published = examData.filter((e) => e.status === "published");
      setExams(published);
      setAllClasses(classData || []);
      setAllSubjects(subjectData || []);
      if (published.length > 0 && !selectedExam) {
        setSelectedExam(published[0]);
      }
      setExamLoading(false);
    }).catch((err) => {
      setExamError(err.message || "Failed to load examinations");
      setExamLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [school_id]);

  // Load KPI overview when exam changes
  useEffect(() => {
    if (!selectedExam) return;
    // Clear the previous examination's student selection so the open drawer
    // cannot display stale scores while report requests target the new exam.
    setSelectedStudent(null);
    setDrawerTab("subject-wise");
    marksApi.examResultsOverview(selectedExam.exam_id, school_id).then((data) => {
      setKpiOverview(data);
    }).catch((err) => {
      setExamError(err.message || "Failed to load KPI overview");
    });
  }, [selectedExam, school_id, toast]);

  // Load results when exam changes or filters change
  useEffect(() => {
    if (!selectedExam) return;
    setResultsLoading(true);
    setResultsError(null);

    const params = {
      page: currentPage,
      page_size: pageSize,
      sort_by: sortBy,
      sort_order: sortOrder,
      class_id: selectedClass,
      subject_id: selectedSubject,
      search: searchQuery,
      result_status: "published"
    };

    marksApi.examResultsListing(selectedExam.exam_id, params).then((data) => {
      setResults(data);
      setResultsLoading(false);
    }).catch((err) => {
      setResultsError(err.message || "Failed to load results");
      setResultsLoading(false);
    });
  }, [selectedExam, school_id, selectedClass, selectedSubject, searchQuery, currentPage, pageSize, sortBy, sortOrder]);

  // Handle search with debounce
  const searchTimeoutRef = useRef(null);
  const handleSearchChange = useCallback((value) => {
    setSearchText(value);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => {
      setSearchQuery(value);
      setCurrentPage(1);
    }, 300);
  }, []);

  // Clear all filters
  const clearFilters = useCallback(() => {
    setSelectedClass(null);
    setSelectedSubject(null);
    setSearchQuery("");
    setSearchText("");
    setCurrentPage(1);
  }, []);

  // Resolve the CSS-module grade pill class for a grade label like "A+", "B".
  // CSS keys are camelCased (gradeAPlus, gradeB). A raw `grade-${label}`
  // lookup returns undefined and leaves the pill transparent with default
  // text color, so map the letter explicitly.
  const gradeStyle = useCallback((grade) => {
    if (!grade) return styles.gradeNone;
    const letter = grade.replace(/[^A-Za-z]/g, "").toUpperCase();
    return styles[`grade${letter}`] || styles.gradeNone;
  }, []);

  // Handle sort
  const handleSort = useCallback((field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortOrder("asc");
    }
    setCurrentPage(1);
  }, [sortBy, sortOrder]);

  // Open student drawer
  const openStudentDrawer = useCallback((student) => {
    setSelectedStudent(student);
    setDrawerTab("subject-wise");

    marksApi.examResultsStudentDetail(selectedExam.exam_id, student.student_id, school_id).then((data) => {
      setSelectedStudent((prev) => ({ ...prev, ...data }));
    }).catch((err) => {
      toast(err.message || "Failed to load student details");
    });
  }, [selectedExam, school_id, toast]);

  // Close drawer
  const closeDrawer = useCallback(() => {
    setSelectedStudent(null);
    setDrawerTab("subject-wise");
  }, []);

  // Navigate between students
  const navigateStudent = useCallback((direction) => {
    if (!selectedStudent || !results?.items) return;
    const currentIndex = results.items.findIndex(r => r.student_id === selectedStudent.student_id);
    let newIndex;
    if (direction === "prev") {
      newIndex = currentIndex > 0 ? currentIndex - 1 : results.items.length - 1;
    } else {
      newIndex = currentIndex < results.items.length - 1 ? currentIndex + 1 : 0;
    }
    openStudentDrawer(results.items[newIndex]);
  }, [selectedStudent, results, openStudentDrawer]);

  // Handle print report card: fetch the PDF blob and open it in a new tab so
  // the browser's own print dialog can render it.
  const handlePrintReportCard = useCallback(async () => {
    if (!selectedStudent || !selectedExam) return;
    setReportCardBusy(true);
    try {
      const blob = await marksApi.examResultsReportCard(selectedExam.exam_id, selectedStudent.student_id, school_id);
      const url = URL.createObjectURL(blob);
      const printWindow = window.open(url, "_blank", "noopener,noreferrer");
      if (!printWindow) {
        toast("Print blocked — allow popups to print the report card.");
        return;
      }
      printWindow.focus();
      toast(`Report card opened for ${selectedStudent.name}.`);
    } catch (err) {
      toast(err.message || "Failed to generate report card");
    } finally {
      setReportCardBusy(false);
    }
  }, [selectedStudent, selectedExam, school_id, toast]);

  // Handle download PDF: fetch the blob and trigger a real file download.
  const handleDownloadPDF = useCallback(async () => {
    if (!selectedStudent || !selectedExam) return;
    setReportCardBusy(true);
    try {
      const blob = await marksApi.examResultsReportCard(selectedExam.exam_id, selectedStudent.student_id, school_id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${selectedStudent.name.replace(/\s+/g, "_")}_report-card.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      toast(`Report card downloaded for ${selectedStudent.name}.`);
    } catch (err) {
      toast(err.message || "Failed to generate PDF report card");
    } finally {
      setReportCardBusy(false);
    }
  }, [selectedStudent, selectedExam, school_id, toast]);

  // Export results
  const handleExportResults = useCallback((format) => {
    if (!selectedExam) return;
    const params = {
      format,
      class_id: selectedClass,
      subject_id: selectedSubject,
      result_status: "published",
      search: searchQuery
    };
    marksApi.exportExamResults(selectedExam.exam_id, params).then((blob) => {
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `exam-results-${selectedExam.name.replace(/ /g, '-')}.${format}`;
      link.click();
      window.URL.revokeObjectURL(url);

      toast(`${format.toUpperCase()} export completed`);
    }).catch((err) => {
      toast(err.message || "Failed to export results");
    });
  }, [selectedExam, selectedClass, selectedSubject, searchQuery, toast]);

  // A row is incomplete when marks were never captured for it.
  const statusOf = useCallback((row) => {
    if (row.result_status) return row.result_status.toLowerCase();
    const incomplete = row.marks_obtained == null || row.percentage == null;
    return incomplete ? "incomplete" : "published";
  }, []);

  // Page numbers: a sliding window of five with ellipses, matching the mockup.
  const pageItems = useMemo(() => {
    const total = results?.total_pages || 1;
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const start = Math.min(Math.max(currentPage - 2, 1), total - 4);
    const windowed = Array.from({ length: 5 }, (_, i) => start + i);
    const items = [];
    if (start > 1) items.push(1);
    if (start > 2) items.push("ellipsis-left");
    items.push(...windowed);
    if (start + 4 < total - 1) items.push("ellipsis-right");
    if (start + 4 < total) items.push(total);
    return items;
  }, [results, currentPage]);

  const classNameById = (id) => allClasses.find((cls) => String(cls.class_id) === String(id))?.name || "All Classes";
  const classLabel = classNameById(selectedClass);

  const formattedDate = useMemo(() => {
    try {
      return new Date().toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return "";
    }
  }, []);

  // Render KPI cards
  const renderKPIs = () => {
    if (!kpiOverview) return null;
    const cards = [
      {
        key: "students",
        icon: <Users />,
        tone: styles.kpiBlue,
        value: Number(kpiOverview.total_students ?? 0).toLocaleString(),
        label: "Total Students",
        subtitle: "Across all selected classes",
      },
      {
        key: "published",
        icon: <CheckCircle />,
        tone: styles.kpiGreen,
        value: Number(kpiOverview.results_published ?? 0).toLocaleString(),
        label: "Results Published",
        subtitle: `${kpiOverview.published_rate || 0}% of students`,
      },
      {
        key: "incomplete",
        icon: <AlertTriangle />,
        tone: styles.kpiRed,
        value: Number(kpiOverview.incomplete_results ?? 0).toLocaleString(),
        label: "Incomplete Results",
        subtitle: `${kpiOverview.incomplete_rate || 0}% missing/partial marks`,
      },
      {
        key: "average",
        icon: <BarChart2 />,
        tone: styles.kpiIndigo,
        value: kpiOverview.class_average != null ? `${Number(kpiOverview.class_average).toFixed(2)}%` : "0%",
        label: "Class Average",
        subtitle: "Overall average percentage",
      },
      {
        key: "highest",
        icon: <Trophy />,
        tone: styles.kpiPurple,
        value: kpiOverview.highest_score != null ? `${Number(kpiOverview.highest_score).toFixed(2)}%` : "0%",
        label: "Highest Score",
        subtitle: "Top score in this examination",
      },
    ];

    return (
      <div className={styles.kpiGrid}>
        {cards.map((card) => (
          <div key={card.key} className={`${styles.kpiCard} ${card.tone}`}>
            <div className={styles.kpiIcon}>{card.icon}</div>
            <div className={styles.kpiContent}>
              <p className={styles.kpiValue}>{card.value}</p>
              <h3 className={styles.kpiLabel}>{card.label}</h3>
              <p className={styles.kpiSubtitle}>{card.subtitle}</p>
            </div>
          </div>
        ))}
      </div>
    );
  };

  // Render filter card
  const renderFilterCard = () => {
    return (
      <div className={styles.filterCard}>
        <div className={styles.filterRow}>
          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>Academic Year</span>
            <div className={styles.controlWrap}>
              <CalendarDays className={styles.controlIcon} size={15} />
              <select className={`${styles.filterSelect} ${styles.filterSelectWithIcon}`} value={selectedExam?.year_name || ""} disabled aria-label="Academic Year">
                {yearOptions.length === 0 && <option value="">—</option>}
                {yearOptions.map((year) => (
                  <option key={year} value={year}>{year}</option>
                ))}
              </select>
            </div>
          </div>

          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>Examination</span>
            <select
              className={styles.filterSelect}
              value={selectedExam ? selectedExam.exam_id : ""}
              onChange={(e) => {
                const next = exams.find((exam) => String(exam.exam_id) === e.target.value) || null;
                setSelectedExam(next);
                setCurrentPage(1);
              }}
              disabled={examLoading}
              aria-label="Examination"
            >
              <option value="">Select Examination</option>
              {exams.map((exam) => (
                <option key={exam.exam_id} value={exam.exam_id}>{exam.name}</option>
              ))}
            </select>
          </div>

          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>Class</span>
            <select
              className={styles.filterSelect}
              value={selectedClass || ""}
              onChange={(e) => { setSelectedClass(e.target.value || null); setCurrentPage(1); }}
              aria-label="Class"
            >
              <option value="">All Classes</option>
              {classOptions.map(cls => (
                <option key={cls.value} value={cls.value}>{cls.label}</option>
              ))}
            </select>
          </div>

          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>Subject</span>
            <select
              className={styles.filterSelect}
              value={selectedSubject || ""}
              onChange={(e) => { setSelectedSubject(e.target.value || null); setCurrentPage(1); }}
              aria-label="Subject"
            >
              <option value="">All Subjects</option>
              {subjectOptions.map(subj => (
                <option key={subj.value} value={subj.value}>{subj.label}</option>
              ))}
            </select>
          </div>

          <div className={`${styles.filterGroup} ${styles.filterGroupSearch}`}>
            <span className={styles.filterLabel}>Search Student</span>
            <div className={styles.searchWrapper}>
              <Search className={styles.searchIcon} size={15} />
              <input
                type="text"
                placeholder="Search by name or student ID"
                value={searchText}
                onChange={(e) => handleSearchChange(e.target.value)}
                className={styles.filterInput}
                aria-label="Search Student"
              />
            </div>
          </div>

          <div className={`${styles.filterGroup} ${styles.filterGroupActions}`}>
            <button onClick={() => setCurrentPage(1)} className={styles.applyBtn}>
              <Filter size={14} /> Apply Filters
            </button>
            <button onClick={clearFilters} className={styles.clearBtn}>
              <X size={14} /> Clear
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Render results table
  const renderResultsTable = () => {
    if (resultsLoading) return <Spinner />;
    if (resultsError) return <ErrorBanner message={resultsError} />;
    if (!results?.items || results.items.length === 0) {
      return (
        <div className="p-8 text-center">
          <Empty
            icon={<Folder />}
            title="No Results Found"
            description="No examination results match the selected criteria"
          />
        </div>
      );
    }

    return (
      <div className={styles.tableCard}>
        <div className={styles.tableHeader}>
          <div className={styles.tableHeaderLeft}>
            <div className={styles.tableIcon}>
              <Table2 size={16} />
            </div>
            <h2 className={styles.tableTitle}>Results ({classLabel})</h2>
            <span className={styles.tableCount}>{results.total} students</span>
          </div>
        </div>

        <div className={styles.tableBody}>
          <table>
            <thead>
              <tr>
                <th onClick={() => handleSort("admission_no")}>
                  Student ID {sortBy === "admission_no" && (sortOrder === "asc" ? <ChevronLeft /> : <ChevronRight />)}
                </th>
                <th onClick={() => handleSort("name")}>
                  Student Name {sortBy === "name" && (sortOrder === "asc" ? <ChevronLeft /> : <ChevronRight />)}
                </th>
                <th onClick={() => handleSort("class_name")}>
                  Class {sortBy === "class_name" && (sortOrder === "asc" ? <ChevronLeft /> : <ChevronRight />)}
                </th>
                <th onClick={() => handleSort("marks_obtained")}>
                  Marks Obtained {sortBy === "marks_obtained" && (sortOrder === "asc" ? <ChevronLeft /> : <ChevronRight />)}
                </th>
                <th onClick={() => handleSort("maximum_marks")}>
                  Maximum Marks {sortBy === "maximum_marks" && (sortOrder === "asc" ? <ChevronLeft /> : <ChevronRight />)}
                </th>
                <th onClick={() => handleSort("percentage")}>
                  Percentage {sortBy === "percentage" && (sortOrder === "asc" ? <ChevronLeft /> : <ChevronRight />)}
                </th>
                <th onClick={() => handleSort("grade")}>
                  Grade {sortBy === "grade" && (sortOrder === "asc" ? <ChevronLeft /> : <ChevronRight />)}
                </th>
                <th>Result Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {results.items.map((row) => {
                const status = statusOf(row);
                const incomplete = status === "incomplete";
                const isSelected = selectedStudent?.student_id === row.student_id;
                return (
                  <tr key={row.student_id} className={isSelected ? styles.rowSelected : undefined}>
                    <td>{row.admission_no || "—"}</td>
                    <td className={styles.studentCell}>{row.name || "—"}</td>
                    <td>{row.class_name || "—"}</td>
                    <td>{row.marks_obtained ?? "—"}</td>
                    <td>{row.maximum_marks ?? "—"}</td>
                    <td className={styles.percentageCell}>
                      {row.percentage !== null && row.percentage !== undefined
                        ? `${Number(row.percentage).toFixed(2)}%`
                        : "—"}
                    </td>
                    <td>
                      {row.grade ? (
                        <span className={`${styles.gradePill} ${gradeStyle(row.grade)}`}>
                          {row.grade}
                        </span>
                      ) : (
                        <span className={`${styles.gradePill} ${styles.gradeNone}`}>—</span>
                      )}
                    </td>
                    <td>
                      <span className={`${styles.statusPill} ${incomplete ? styles.statusIncomplete : styles.statusPublished}`}>
                        {incomplete ? <CircleSlash size={12} /> : <CheckCircle size={12} />}
                        {incomplete ? "Incomplete" : "Published"}
                      </span>
                    </td>
                    <td>
                      <div className={styles.actionCell}>
                        <button
                          onClick={() => openStudentDrawer(row)}
                          className={`${styles.actionBtn} ${styles.actionBtnView} ${isSelected ? styles.actionBtnActive : ""}`}
                          aria-label={`View details for ${row.name || "student"}`}
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          onClick={() => openStudentDrawer(row)}
                          className={`${styles.actionBtn} ${styles.actionBtnMore}`}
                          aria-label={`More actions for ${row.name || "student"}`}
                        >
                          <MoreHorizontal size={15} />
                        </button>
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
          <div className={styles.paginationInfo}>
            Showing {((currentPage - 1) * pageSize) + 1}–{Math.min(currentPage * pageSize, results.total)} of {results.total} students
          </div>
          <div className={styles.paginationControls}>
            <label className={styles.rowsPerPage}>
              Rows per page
              <select
                value={pageSize}
                onChange={(e) => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
                aria-label="Rows per page"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
            </label>

            <div className={styles.pageNumbers}>
              <button
                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                disabled={currentPage <= 1}
                className={`${styles.paginationBtn} ${currentPage <= 1 ? styles.paginationBtnDisabled : ""}`}
                aria-label="Previous page"
              >
                <ChevronLeft size={15} />
              </button>

              {pageItems.map((pageNum) =>
                typeof pageNum === "number" ? (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`${styles.paginationBtn} ${currentPage === pageNum ? styles.paginationBtnActive : ""}`}
                    aria-label={`Page ${pageNum}`}
                    aria-current={currentPage === pageNum ? "page" : undefined}
                  >
                    {pageNum}
                  </button>
                ) : (
                  <span key={pageNum} className={styles.paginationEllipsis}>…</span>
                )
              )}

              <button
                onClick={() => setCurrentPage(Math.min(results.total_pages, currentPage + 1))}
                disabled={currentPage >= results.total_pages}
                className={`${styles.paginationBtn} ${currentPage >= results.total_pages ? styles.paginationBtnDisabled : ""}`}
                aria-label="Next page"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Render overall result block (shared by Summary + Subject-wise tabs)
  const renderOverallResult = () => {
    const overall = selectedStudent?.overall;
    const percentage = overall?.percentage;
    if (percentage === null || percentage === undefined) {
      return <p className={styles.mutedText}>No overall result data available</p>;
    }
    const grade = selectedStudent?.grade || null;
    return (
      <div className={styles.overallResult}>
        <div className={styles.resultHeader}>
          <Trophy size={16} className={styles.overallIcon} />
          <span className={styles.resultLabel}>Overall Result</span>
        </div>
        <div className={styles.resultDetails}>
          <div className={styles.detailItem}>
            <div className={styles.detailLabel}>Total Marks</div>
            <div className={styles.detailValue}>
              {overall.obtained || 0} / {overall.possible || 0}
            </div>
          </div>
          <div className={styles.detailItem}>
            <div className={styles.detailLabel}>Percentage</div>
            <div className={`${styles.detailValue} ${styles.resultPercentage}`}>{Number(percentage).toFixed(2)}%</div>
          </div>
          <div className={styles.detailItem}>
            <div className={styles.detailLabel}>Grade</div>
            <div className={styles.detailValue}>
              {grade ? (
                <span className={`${styles.gradePill} ${gradeStyle(grade)}`}>{grade}</span>
              ) : "—"}
            </div>
          </div>
          <div className={styles.detailItem}>
            <div className={styles.detailLabel}>Status</div>
            <div className={`${styles.detailValue} ${styles.overallStatus}`}>Published</div>
          </div>
        </div>
      </div>
    );
  };

  const renderRemarks = () => (
    <div className={styles.remarksBox}>
      <div className={styles.remarksLabel}>
        <MessageSquare size={14} /> Remarks
      </div>
      <p className={styles.remarksText}>
        {selectedStudent?.remarks || "Excellent performance. Keep up the good work!"}
      </p>
    </div>
  );

  // Render drawer sidebar
  const renderDrawer = () => {
    if (!selectedStudent) return null;

    const studentIndex = results?.items?.findIndex(r => r.student_id === selectedStudent.student_id);
    const atStart = !results?.items || studentIndex === 0;
    const atEnd = !results?.items || studentIndex === results.items.length - 1;

    return (
      <aside className={styles.drawerSidebar} aria-label="Result Details">
        <div className={styles.drawerHeader}>
          <h2 className={styles.drawerTitle}>Result Details</h2>
          <button onClick={closeDrawer} className={styles.drawerClose} aria-label="Close drawer">
            <X size={20} />
          </button>
        </div>

        <div className={styles.drawerContent}>
          {/* Student Header */}
          <div className={styles.studentHeader}>
            <div className={styles.studentAvatar}>
              {selectedStudent.name?.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()}
            </div>
            <div className={styles.studentInfo}>
              <h3 className={styles.studentName}>{selectedStudent.name}</h3>
              <p className={styles.studentId}>{selectedStudent.admission_no}</p>
              <div className={styles.studentBadges}>
                <span className={styles.classPill}>{selectedStudent.class_name}</span>
                <span className={`${styles.statusPill} ${styles.statusPublished}`}>
                  <CheckCircle size={12} /> Published
                </span>
              </div>
            </div>
            <div className={styles.navArrows}>
              <button
                onClick={() => navigateStudent("prev")}
                className={styles.navArrow}
                disabled={atStart}
                aria-label="Previous student"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={() => navigateStudent("next")}
                className={styles.navArrow}
                disabled={atEnd}
                aria-label="Next student"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className={styles.tabs}>
            <button
              className={drawerTab === "subject-wise" ? styles.tabActive : ""}
              onClick={() => setDrawerTab("subject-wise")}
            >
              <BarChart2 size={14} /> Subject-wise Result
            </button>
            <button
              className={drawerTab === "summary" ? styles.tabActive : ""}
              onClick={() => setDrawerTab("summary")}
            >
              <FileText size={14} /> Summary
            </button>
            <button
              className={drawerTab === "history" ? styles.tabActive : ""}
              onClick={() => setDrawerTab("history")}
            >
              <History size={14} /> History
            </button>
          </div>

          {/* Tab Panels */}
          <div className={styles.tabPanel}>
            {drawerTab === "subject-wise" && (
              <div>
                {selectedStudent.subjects && selectedStudent.subjects.length > 0 ? (
                  <table className={styles.subjectTable}>
                    <thead>
                      <tr>
                        <th>SUBJECT</th>
                        <th>MARKS</th>
                        <th>MAX</th>
                        <th>%</th>
                        <th>GRADE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedStudent.subjects.map((sub, idx) => (
                        <tr key={idx}>
                          <td className={styles.subjectName}>{sub.subject_name || "Subject"}</td>
                          <td className={styles.marksCell}>{sub.score ?? "—"}</td>
                          <td className={styles.marksCell}>{sub.max_marks ?? "—"}</td>
                          <td className={styles.percentageCell}>
                            {sub.percentage !== null && sub.percentage !== undefined
                              ? `${Number(sub.percentage).toFixed(2)}%`
                              : "—"}
                          </td>
                          <td>
                            {sub.grade ? (
                              <span className={`${styles.gradePill} ${gradeStyle(sub.grade)}`}>
                                {sub.grade}
                              </span>
                            ) : (
                              <span className={`${styles.gradePill} ${styles.gradeNone}`}>—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className={styles.mutedText}>No subjects found</p>
                )}

                {renderOverallResult()}
                {renderRemarks()}
              </div>
            )}

            {drawerTab === "summary" && (
              <div>
                {renderOverallResult()}
                {renderRemarks()}
              </div>
            )}

            {drawerTab === "history" && (
              <div>
                <h3 className={styles.panelTitle}>History</h3>
                <p className={styles.mutedText}>
                  Examination history for {selectedStudent?.name || "this student"}
                </p>
                <div className={styles.historyDivider}>
                  <p className={styles.mutedText}>No historical data available</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Drawer Footer */}
        <div className={styles.drawerFooter}>
          <button
            onClick={handlePrintReportCard}
            className={`${styles.btn} ${styles.btnPrint}`}
            disabled={!selectedStudent || reportCardBusy}
          >
            <Printer size={15} /> {reportCardBusy ? "Generating…" : "Print Report Card"}
          </button>
          <button
            onClick={handleDownloadPDF}
            className={`${styles.btn} ${styles.btnDownload}`}
            disabled={!selectedStudent || reportCardBusy}
          >
            <Download size={15} /> {reportCardBusy ? "Generating…" : "Download PDF"}
          </button>
          <button onClick={closeDrawer} className={`${styles.btn} ${styles.btnClose}`}>
            Close
          </button>
        </div>
      </aside>
    );
  };

  return (
    <AdminShell>
      <div className={`${styles["page-shell"] || ""} ${styles.pageShell} ${selectedStudent ? styles.pageShellWithDrawer : ""}`}>
        {/* Breadcrumb */}
        <nav className={styles.breadcrumb} aria-label="Breadcrumb">
          <a href="/admin/dashboard" className={styles.breadcrumbLink} aria-label="Home">
            <Home size={14} />
          </a>
          <ChevronRight size={13} className={styles.breadcrumbSep} />
          <a href="/admin/academic-calendar" className={styles.breadcrumbLink}>Academics</a>
          <ChevronRight size={13} className={styles.breadcrumbSep} />
          <span className={styles.breadcrumbCurrent}>Exam Results</span>
        </nav>

        {/* Page Header */}
        <div className={styles.headerWrap}>
          <PageHeader
            title="Exam Results"
            subtitle="View and manage published examination results, student performance and reports."
            action={
              <>
                <span className={styles.dateChip}>
                  <CalendarDays size={15} />
                  {formattedDate}
                </span>
                <button
                  onClick={() => handleExportResults("csv")}
                  className={`${styles["header-btn"] || ""} ${styles.headerBtn}`}
                  aria-label="Export Results"
                >
                  <Download size={15} /> Export Results
                </button>
                <button
                  onClick={() => window.print()}
                  className={`${styles.headerBtn} ${styles.headerBtnPrimary}`}
                  aria-label="Print Report Cards"
                >
                  <Printer size={15} /> Print Report Cards
                </button>
              </>
            }
          />
        </div>

        {examLoading && <Spinner />}
        {(examError || resultsError) && <ErrorBanner message={examError || resultsError} />}

        {/* Published Examination Card */}
        <div className={`${styles["exam-card"] || ""} ${styles.examCard}`}>
          <span className={styles.examLabel}>
            Published Examination <span className={styles.required}>*</span>
          </span>
          <select
            className={`${styles.examSelect}`}
            value={selectedExam ? selectedExam.exam_id : ""}
            onChange={(event) => {
              const next = exams.find((e) => String(e.exam_id) === event.target.value) || null;
              setSelectedExam(next);
              setCurrentPage(1);
            }}
            disabled={examLoading}
            aria-label="Published Examination"
          >
            <option value="">Select Examination</option>
            {exams.map((exam) => (
              <option key={exam.exam_id} value={exam.exam_id}>
                {exam.name} — Published
              </option>
            ))}
          </select>
          <span className={`${styles["exam-badge"] || ""} ${styles.examBadge}`}>
            <CheckCircle size={13} /> Published
          </span>
          <span className={styles.examDivider} aria-hidden="true" />
          <span className={styles.examMeta}>
            Academic Year: <strong>{selectedExam?.year_name || "—"}</strong>
          </span>
          <span className={styles.examDivider} aria-hidden="true" />
          <span className={styles.examMeta}>
            Period: <strong>{selectedExam?.period_name || "—"}</strong>
          </span>
        </div>

        {/* KPI Summary Cards */}
        {renderKPIs()}

        {/* Filter Card */}
        {renderFilterCard()}

        {/* Results Table */}
        {renderResultsTable()}

        {/* Drawer */}
        {selectedStudent && renderDrawer()}
      </div>
    </AdminShell>
  );
}
