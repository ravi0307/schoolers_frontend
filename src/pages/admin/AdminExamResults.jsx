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
  Award,
  AlertTriangle,
  BarChart2,
  Folder,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import Input from "../../components/ui/Input";
import { Spinner, ErrorBanner, Empty } from "../../components/ui/Primitives";
import Badge from "../../components/ui/Badge";
import * as academicsApi from "../../api/academics";
import * as marksApi from "../../api/marks";
import styles from "./AdminExamResults.module.css";

export default function AdminExamResults() {
  const { user } = useAuth();
  const school_id = user?.schoolId;
  const { toast } = useToast();

  // Exam selector state
  const [exams, setExams] = useState([]);
  const [selectedExam, setSelectedExam] = useState(null);
  const [examLoading, setExamLoading] = useState(true);
  const [examError, setExamError] = useState(null);

  // Filter state
  const [selectedClass, setSelectedClass] = useState(null);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");

  // KPI state
  const [kpiOverview, setKpiOverview] = useState(null);

  // Results listing state
  const [results, setResults] = useState(null);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [resultsError, setResultsError] = useState(null);

  // Pagination and sorting
  const [currentPage, setCurrentPage] = useState(1);
  const [sortBy, setSortBy] = useState("admission_no");
  const [sortOrder, setSortOrder] = useState("asc");

  // Student drawer state
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [drawerTab, setDrawerTab] = useState("subject-wise");

  // Computed filter options (moved from renderFilterCard to use useMemo properly)
  const classOptions = useMemo(() => {
    if (!results?.items) return [];
    const classesSet = new Set(results.items.map(r => r.class_name).filter(Boolean));
    return Array.from(classesSet).map(cls => ({ value: cls, label: cls }));
  }, [results]);

  const subjectOptions = useMemo(() => {
    if (!results?.items) return [];
    const subjectsSet = new Set();
    results.items.forEach(r => {
      r.subjects?.forEach(s => subjectsSet.add(s.subject_name));
    });
    return Array.from(subjectsSet).map(subj => ({ value: subj, label: subj }));
  }, [results]);

  // Load published examinations
  useEffect(() => {
    setExamLoading(true);
    setExamError(null);
    academicsApi.listExaminations().then((data) => {
      const published = data.filter((e) => e.status === "published");
      setExams(published);
      if (published.length > 0 && !selectedExam) {
        setSelectedExam(published[0]);
      }
      setExamLoading(false);
    }).catch((err) => {
      setExamError(err.message || "Failed to load examinations");
      setExamLoading(false);
    });
  }, [school_id, selectedExam]);

  // Load KPI overview when exam changes
  useEffect(() => {
    if (!selectedExam) return;
    marksApi.examResultsOverview(selectedExam.exam_id, school_id).then((data) => {
      setKpiOverview(data);
    }).catch((err) => {
      setExamError(err.message || "Failed to load KPI overview");
    });
  }, [selectedExam, school_id]);

  // Load results when exam changes or filters change
  useEffect(() => {
    if (!selectedExam) return;
    setResultsLoading(true);
    setResultsError(null);
    
    const params = {
      page: currentPage,
      page_size: 20,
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
  }, [selectedExam, school_id, selectedClass, selectedSubject, searchQuery, currentPage, sortBy, sortOrder]);

  // Handle search with debounce
  const searchTimeoutRef = useRef(null);
  const handleSearchChange = useCallback((value) => {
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
    setCurrentPage(1);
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
      setSelectedStudent({ ...student, ...data });
    }).catch((err) => {
      toast({
        title: "Error",
        description: err.message || "Failed to load student details",
        variant: "destructive"
      });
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

  // Handle print report card
  const handlePrintReportCard = useCallback(() => {
    if (!selectedStudent) return;
    toast({
      title: "Print Report Card",
      description: `Preparing report card for ${selectedStudent.name}...`,
      variant: "default"
    });
  }, [selectedStudent, toast]);

  // Handle download PDF
  const handleDownloadPDF = useCallback(() => {
    if (!selectedStudent) return;
    marksApi.examResultsReportCard(selectedExam.exam_id, selectedStudent.student_id, school_id).then(() => {
      toast({
        title: "Download PDF",
        description: `Generating PDF report card for ${selectedStudent.name}...`,
        variant: "default"
      });
    }).catch((err) => {
      toast({
        title: "Download Failed",
        description: err.message || "Failed to generate PDF report card",
        variant: "destructive"
      });
    });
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
      
      toast({
        title: "Export Successful",
        description: `${format.toUpperCase()} export completed`,
        variant: "default"
      });
    }).catch((err) => {
      toast({
        title: "Export Failed",
        description: err.message || "Failed to export results",
        variant: "destructive"
      });
    });
  }, [selectedExam, selectedClass, selectedSubject, searchQuery, toast]);

  // Render KPI cards
  const renderKPIs = () => {
    if (!kpiOverview) return null;
    return (
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiIcon}><Users /></div>
          <div className={styles.kpiContent}>
            <h3 className={styles.kpiLabel}>Total Students</h3>
            <p className={styles.kpiValue}>{kpiOverview.total_students}</p>
            <p className={styles.kpiSubtitle}>Students in examination</p>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiIcon}><Award /></div>
          <div className={styles.kpiContent}>
            <h3 className={styles.kpiLabel}>Results Published</h3>
            <p className={styles.kpiValue}>{kpiOverview.results_published}</p>
            <p className={styles.kpiSubtitle}>{kpiOverview.published_rate || 0}% of students</p>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiIcon}><AlertTriangle /></div>
          <div className={styles.kpiContent}>
            <h3 className={styles.kpiLabel}>Incomplete Results</h3>
            <p className={styles.kpiValue}>{kpiOverview.incomplete_results}</p>
            <p className={styles.kpiSubtitle}>{kpiOverview.incomplete_rate || 0}% missing</p>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiIcon}><BarChart2 /></div>
          <div className={styles.kpiContent}>
            <h3 className={styles.kpiLabel}>Class Average</h3>
            <p className={styles.kpiValue}>{kpiOverview.class_average ? `${kpiOverview.class_average}%` : "0%"}</p>
            <p className={styles.kpiSubtitle}>Overall average percentage</p>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiIcon}><Trophy /></div>
          <div className={styles.kpiContent}>
            <h3 className={styles.kpiLabel}>Highest Score</h3>
            <p className={styles.kpiValue}>{kpiOverview.highest_score ? `${kpiOverview.highest_score}%` : "0%"}</p>
            <p className={styles.kpiSubtitle}>Top score in this examination</p>
          </div>
        </div>
      </div>
    );
  };

  // Render filter card
  const renderFilterCard = () => {
    return (
      <div className={styles.filterCard}>
        <div className={styles.filterRow}>
          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>Class</span>
            <Select
              value={selectedClass || ""}
              onChange={(e) => setSelectedClass(e.target.value || null)}
              className={styles.filterSelect}
            >
              <option value="">All Classes</option>
              {classOptions.map(cls => (
                <option key={cls.value} value={cls.value}>{cls.label}</option>
              ))}
            </Select>
          </div>

          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>Subject</span>
            <Select
              value={selectedSubject || ""}
              onChange={(e) => setSelectedSubject(e.target.value || null)}
              className={styles.filterSelect}
            >
              <option value="">All Subjects</option>
              {subjectOptions.map(subj => (
                <option key={subj.value} value={subj.value}>{subj.label}</option>
              ))}
            </Select>
          </div>

          <div className={`${styles.filterGroup} ${styles.filterGroupSearch}`}>
            <span className={styles.filterLabel}>Search Student</span>
            <div className={styles.searchWrapper}>
              <Input
                placeholder="Search by name or student ID"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className={styles.filterInput}
              />
              <Search className="search-icon w-5 h-5" />
            </div>
          </div>

          <div className={`${styles.filterGroup} ${styles.filterGroupActions}`}>
            <button onClick={() => setCurrentPage(1)} className={styles.applyBtn}>
              <Search size={14} /> Apply Filters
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
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 flex items-center justify-center rounded bg-neutral-100">
              <Users className="w-5 h-5 text-neutral-500" />
            </div>
            <h2 className={styles.tableTitle}>Results ({selectedClass || "All Classes"})</h2>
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
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {results.items.map((row) => (
                <tr key={row.student_id}>
                  <td>{row.admission_no || "—"}</td>
                  <td className="font-medium">{row.name || "—"}</td>
                  <td>{row.class_name || "—"}</td>
                  <td>{row.marks_obtained || "—"}</td>
                  <td>{row.maximum_marks || "—"}</td>
                  <td className="font-medium">
                    {row.percentage !== null && row.percentage !== undefined
                      ? `${row.percentage}%`
                      : "—"}
                  </td>
                  <td>
                    {row.grade ? (
                      <span className={`${styles.gradePill} ${styles[`grade-${row.grade.toLowerCase()}`]}`}>
                        {row.grade}
                      </span>
                    ) : (
                      <span className={`${styles.gradePill} ${styles.gradeNone}`}>—</span>
                    )}
                  </td>
                  <td>
                    <button
                      onClick={() => openStudentDrawer(row)}
                      className={`${styles.actionBtn} ${styles.actionBtnView}`}
                      aria-label="View details"
                    >
                      <FileText size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className={styles.pagination}>
          <div className={styles.paginationInfo}>
            Showing {((currentPage - 1) * 20) + 1}–{Math.min(currentPage * 20, results.total)} of {results.total} students
          </div>
          <div className={styles.paginationControls}>
            <button
              onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
              disabled={currentPage <= 1}
              className={`${styles.paginationBtn} ${currentPage <= 1 ? styles.paginationBtnDisabled : ""}`}
              aria-label="Previous page"
            >
              <ChevronLeft size={16} />
            </button>
            
            {Array.from({ length: Math.min(results.total_pages, 5) }, (_, i) => {
              let pageNum;
              if (results.total_pages <= 5) {
                pageNum = i + 1;
              } else if (currentPage <= 3) {
                pageNum = i + 1;
              } else if (currentPage >= results.total_pages - 2) {
                pageNum = results.total_pages - 4 + i;
              } else {
                pageNum = currentPage - 2 + i;
              }
              
              return (
                <button
                  key={pageNum}
                  onClick={() => setCurrentPage(pageNum)}
                  className={`${styles.paginationBtn} ${currentPage === pageNum ? styles.paginationBtnActive : ""}`}
                >
                  {pageNum}
                </button>
              );
            })}
            
            <button
              onClick={() => setCurrentPage(Math.min(results.total_pages, currentPage + 1))}
              disabled={currentPage >= results.total_pages}
              className={`${styles.paginationBtn} ${currentPage >= results.total_pages ? styles.paginationBtnDisabled : ""}`}
              aria-label="Next page"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Render drawer sidebar
  const renderDrawer = () => {
    if (!selectedStudent) return null;
    
    return (
      <div className={styles.drawerSidebar}>
        <div className={styles.drawerHeader}>
          <h2 className={styles.drawerTitle}>Result Details</h2>
          <button onClick={closeDrawer} className={styles.drawerClose} aria-label="Close drawer">
            <X size={24} />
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
                <Badge variant="secondary">{selectedStudent.class_name}</Badge>
                <span className={`${styles.statusPill} ${styles.statusPublished}`}>Published</span>
              </div>
            </div>
            <div className={styles.navArrows}>
              <button
                onClick={() => navigateStudent("prev")}
                className={styles.navArrow}
                disabled={!results?.items || results.items.findIndex(r => r.student_id === selectedStudent.student_id) === 0}
                aria-label="Previous student"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                onClick={() => navigateStudent("next")}
                className={styles.navArrow}
                disabled={!results?.items || results.items.findIndex(r => r.student_id === selectedStudent.student_id) === results.items.length - 1}
                aria-label="Next student"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className={styles.tabs}>
            <button
              className={drawerTab === "subject-wise" ? styles.tabActive : ""}
              onClick={() => setDrawerTab("subject-wise")}
            >
              Subject-wise Result
            </button>
            <button
              className={drawerTab === "summary" ? styles.tabActive : ""}
              onClick={() => setDrawerTab("summary")}
            >
              Summary
            </button>
            <button
              className={drawerTab === "history" ? styles.tabActive : ""}
              onClick={() => setDrawerTab("history")}
            >
              History
            </button>
          </div>

          {/* Tab Panels */}
          <div className={styles.tabPanel}>
            {drawerTab === "subject-wise" && (
              <div>
                <h3 className="font-medium mb-3">Subject-wise Result</h3>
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
                          <td className={styles.marksCell}>{sub.score !== null && sub.max_marks !== null ? `${sub.score}/${sub.max_marks}` : "—"}</td>
                          <td className={styles.marksCell}>{sub.max_marks || "—"}</td>
                          <td className={styles.percentageCell}>{sub.percentage !== null && sub.percentage !== undefined ? `${sub.percentage}%` : "—"}</td>
                          <td>
                            {sub.grade ? (
                              <span className={`${styles.gradePill} ${styles[`grade-${sub.grade.toLowerCase()}`]}`}>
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
                  <p className="text-muted-foreground text-sm">No subjects found</p>
                )}
              </div>
            )}

            {drawerTab === "summary" && (
              <div>
                <h3 className="font-medium mb-3">Overall Result</h3>
                {selectedStudent.overall?.percentage !== null && selectedStudent.overall?.percentage !== undefined ? (
                  <div className={styles.overallResult}>
                    <div className={styles.resultHeader}>
                      <span className={styles.resultLabel}>Overall Result</span>
                      <span className={styles.resultPercentage}>{selectedStudent.overall.percentage}%</span>
                    </div>
                    <div className={styles.resultDetails}>
                      <div className={styles.detailItem}>
                        <div className={styles.detailLabel}>Obtained</div>
                        <div className={styles.detailValue}>{selectedStudent.overall.obtained || 0}</div>
                      </div>
                      <div className={styles.detailItem}>
                        <div className={styles.detailLabel}>Maximum</div>
                        <div className={styles.detailValue}>{selectedStudent.overall.possible || 0}</div>
                      </div>
                      <div className={styles.detailItem}>
                        <div className={styles.detailLabel}>Percentage</div>
                        <div className={styles.detailValue}>{selectedStudent.overall.percentage}%</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted-foreground">No overall result data available</p>
                )}

                <div className={styles.remarksBox}>
                  <div className={styles.remarksLabel}>Remarks</div>
                  <p className={styles.remarksText}>Excellent performance. Keep up the good work!</p>
                </div>
              </div>
            )}

            {drawerTab === "history" && (
              <div>
                <h3 className="font-medium mb-3">History</h3>
                <p className="text-muted-foreground text-sm">
                  Examination history for {selectedStudent && selectedStudent.name || "this student"}
                </p>
                <div className="mt-3 pt-3 border-t">
                  <p className="text-sm text-muted-foreground">No historical data available</p>
                </div>
              </div>
            )}
          </div>

          {/* Drawer Footer */}
          <div className={styles.drawerFooter}>
            <button
              onClick={handlePrintReportCard}
              className={`${styles.btn} ${styles.btnPrint}`}
              disabled={!selectedStudent}
            >
              <Printer size={16} /> Print Report Card
            </button>
            <button
              onClick={handleDownloadPDF}
              className={`${styles.btn} ${styles.btnDownload}`}
              disabled={!selectedStudent}
            >
              <Download size={16} /> Download PDF
            </button>
            <button onClick={closeDrawer} className={`${styles.btn} ${styles.btnClose}`}>
              <X size={16} /> Close
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <AdminShell>
      <div className={styles["page-shell"]}>
        {/* Page Header */}
        <PageHeader
          title="Exam Results"
          subtitle="View and manage published examination results, student performance and reports"
          badge={
            <Badge variant="secondary" className="mr-2">
              {selectedExam ? selectedExam.name : ""}
            </Badge>
          }
          action={
            <>
              <div className="flex items-center gap-2 text-sm text-muted-foreground mr-4">
                <div className="flex items-center gap-1">
                  <div className="w-4 h-4">📅</div>
                  <span>{new Date().toLocaleDateString()}</span>
                </div>
              </div>
              <button
                onClick={() => handleExportResults("csv")}
                className={styles["header-btn"]}
                aria-label="Export Results"
              >
                <Download className="mr-2" /> Export Results
              </button>
              <button
                onClick={() => window.print()}
                className={styles["header-btn"]}
                aria-label="Print Report Cards"
              >
                <Printer className="mr-2" /> Print Report Cards
              </button>
            </>
          }
        />

        {examLoading && <Spinner />}
        {(examError || resultsError) && <ErrorBanner message={examError || resultsError} />}

        {/* Published Examination Card */}
        <div className={styles["exam-card"]}>
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium">
                Published Examination <span className="text-red-500">*</span>
              </span>
              <Select
                value={selectedExam ? selectedExam.exam_id : ""}
                onChange={(event) => setSelectedExam(exams.find(e => e.exam_id === parseInt(event.target.value)))}
                disabled={examLoading}
                className="w-64"
              >
                <option value="">Select Examination</option>
                {exams.map((exam) => (
                  <option key={exam.exam_id} value={exam.exam_id}>
                    {exam.name} — Published
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="success" className={styles["exam-badge"]}>
                <CheckCircle className="mr-1" size={14} />
                Published
              </Badge>
            </div>
            <div className="h-8 w-px bg-neutral-200 mx-2 hidden sm:block" />
            <div className="text-sm text-muted-foreground">
              Academic Year: {selectedExam?.year_name || "—"}
            </div>
            <div className="h-8 w-px bg-neutral-200 mx-2 hidden sm:block" />
            <div className="text-sm text-muted-foreground">
              Period: {selectedExam?.period_name || "—"}
            </div>
          </div>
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