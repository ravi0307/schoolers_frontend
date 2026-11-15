import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import {
  Search,
  Download,
  Printer,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  Filter,
  X,
  LayoutList,
  Folder,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import styles from "./AdminExamResults.module.css";
import * as academicsApi from "../../api/academics";
import * as marksApi from "../../api/marks";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import Input from "../../components/ui/Input";
import { apiErrorMessage } from "../../api/client";
import SummaryCard from "../../components/reports/SummaryCard";
import { Spinner, ErrorBanner, Empty, useDrawer } from "../../components/ui/Primitives";
import Table from "../../components/ui/Table";
import Badge from "../../components/ui/Badge";
import Tabs from "../../components/ui/Tabs";
import { useNavigate } from "react-router-dom";

export default function AdminExamResults() {
  const { user } = useAuth();
  const school_id = user?.schoolId;
  const user_role = user?.role;
  const navigate = useNavigate();
  const { toast } = useToast();

  // State: Published Examination Selector
  const [selectedExam, setSelectedExam] = useState(null);
  const [exams, setExams] = useState([]);
  const [examLoading, setExamLoading] = useState(true);
  const [examError, setExamError] = useState(null);

  // State: Filters
  const [academicYear, setAcademicYear] = useState(null);
  const [selectedClass, setSelectedClass] = useState(null);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [applyFilters, setApplyFilters] = useState(false);
  const [clearFilters, setClearFilters] = useState(false);

  // State: Results table
  const [results, setResults] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [resultsError, setResultsError] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortBy, setSortBy] = useState("student_id");
  const [sortDir, setSortDir] = useState("asc");
  const [selectedStudentId, setSelectedStudentId] = useState(null);

  // State: KPI cards
  const [kpis, setKpis] = useState({
    totalStudents: 0,
    resultsPublished: 0,
    incompleteResults: 0,
    classAverage: 0,
    highestScore: 0,
    publishedRate: 0,
    incompleteRate: 0,
  });

  // State: Drawer
  const drawerRef = useRef(null);
  const { open: drawerOpen, close: drawerClose, hasOpened, isOpen } = useDrawer();

  // State: Active tab for drawer
  const [activeTab, setActiveTab] = useState("subject-wise");

  // Load exams
  useEffect(() => {
    setExamLoading(true);
    setExamError(null);
    academicsApi.listExaminations().then((data) => {
      const published = data.filter((e) => e.status === "published");
      setExams(published);
      if (published.length > 0 && !selectedExam) {
        setSelectedExam(published[0].exam_id);
      }
      setExamLoading(false);
    }).catch((err) => {
      setExamError(apiErrorMessage(err));
      setExamLoading(false);
    });
  }, [school_id]);

  // Compute KPIs and filtered results
  useMemo(() => {
    if (!selectedExam || isLoading) return;

    const examResults = results.length > 0 ? results : [];

    // Total unique students in the examination
    const totalStudents = new Set(
      examResults.map((r) => r.student_id).filter(Boolean)
    ).size;

    // Students with published, non-withheld results
    const publishedCount = new Set(
      examResults
        .filter((r) => r.workflow_status === "published" && r.is_withheld === false)
        .map((r) => r.student_id)
    ).size;

    // Students with incomplete results (not published or withheld)
    const incompleteCount = examResults.filter(
      (r) => !(r.workflow_status === "published" && r.is_withheld === false)
    ).length;

    // Calculate class average and highest score, normalized by max_marks so
    // assessments marked out of e.g. 50 render as a true percentage (40/50 -> 80%).
    const normalizedScores = examResults.flatMap((r) =>
      r.subjects
        .filter((s) => s.assessment_status === "present" && s.score !== null && s.max_marks)
        .map((s) => (s.score / s.max_marks) * 100)
    );
    const classAverage = normalizedScores.length > 0
      ? roundToTwo(normalizedScores.reduce((a, b) => a + b, 0) / normalizedScores.length)
      : 0;
    const highestScore = normalizedScores.length > 0 ? Math.max(...normalizedScores) : 0;

    // Actual publication rate computed from this examination's results.
    const publishedRate = totalStudents > 0
      ? roundToTwo((publishedCount / totalStudents) * 100)
      : 0;
    const incompleteRate = totalStudents > 0
      ? roundToTwo((incompleteCount / totalStudents) * 100)
      : 0;

    setKpis({
      totalStudents,
      resultsPublished: publishedCount,
      incompleteResults: incompleteCount,
      classAverage,
      highestScore,
      publishedRate,
      incompleteRate,
    });
  }, [selectedExam, isLoading, results]);

  // Load results when exam changes
  useEffect(() => {
    setIsLoading(true);
    setResultsError(null);
    setResults([]);
    // Close any open student detail drawer when the examination changes.
    // selectedStudent becomes null while results clear, so the Summary
    // panel must not dereference _summary without a guard.
    setSelectedStudentId(null);
    drawerClose();
    setActiveTab("subject-wise");

    if (!selectedExam) {
      setIsLoading(false);
      return;
    }

    marksApi.examinationResults(selectedExam, school_id, "published").then((data) => {
      setResults(data.results);
      setIsLoading(false);
    }).catch((err) => {
      setResultsError(apiErrorMessage(err));
      setIsLoading(false);
    });
  }, [selectedExam, isLoading, school_id, drawerClose]);

  // Search timeout ref for debouncing
  const searchTimeoutRef = useRef(null);

  const handleSearchChange = useCallback((value) => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    searchTimeoutRef.current = setTimeout(() => {
      setSearchQuery(value);
    }, 300);
  }, []);

  // Filter and sort results
  const filteredResults = useMemo(() => {
    if (!selectedExam || isLoading) return [];

    let filtered = [...results];

    // Filter by academic year
    if (academicYear) {
      filtered = filtered.filter((r) => r.year_id == academicYear);
    }

    // Filter by class
    if (selectedClass) {
      filtered = filtered.filter((r) => r.class_name === selectedClass);
    }

    // Filter by subject
    if (selectedSubject) {
      filtered = filtered.filter((r) =>
        r.subjects.some((s) => s.subject_name === selectedSubject)
      );
    }

    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((r) =>
        (r.admission_no && r.admission_no.toLowerCase().includes(query)) ||
        (r.name && r.name.toLowerCase().includes(query))
      );
    }

    // Sort
    filtered.sort((a, b) => {
      const aVal = a[sortBy] || a.name || a.admission_no;
      const bVal = b[sortBy] || b.name || b.admission_no;
      const comparison = String(aVal).localeCompare(String(bVal));
      return sortDir === "asc" ? comparison : -comparison;
    });

    return filtered;
  }, [selectedExam, isLoading, academicYear, selectedClass, selectedSubject, searchQuery, sortBy, sortDir]);

  // Table columns definition
  const columns = useMemo(
    () => [
      { key: "admission_no", label: "Student ID" },
      { key: "name", label: "Student Name" },
      { key: "class_name", label: "Class" },
      { key: "obtained", label: "Marks Obtained" },
      { key: "max_marks", label: "Maximum Marks" },
      { key: "percentage", label: "Percentage" },
      { key: "grade", label: "Grade" },
      { key: "workflow_status", label: "Result Status" },
      { key: "action", label: "Action", width: "120px" },
    ],
    [selectedExam]
  );

  // Look up student from results
  const selectedStudent = useMemo(() => {
    if (!selectedExam || !results) return null;
    return results.find((r) => r.student_id === selectedStudentId) || null;
  }, [selectedExam, selectedStudentId, results]);

  // Handle student selection
  const handleStudentSelect = useCallback((studentId) => {
    setSelectedStudentId(studentId);
    drawerOpen();
  }, [drawerOpen, results]);

  // Handle table action (View details)
  const handleAction = useCallback((row, actionKey) => {
    if (actionKey === "view" && row.student_id) {
      handleStudentSelect(row.student_id);
    }
  }, [handleStudentSelect]);

  // Handle drawer close
  const handleDrawerClose = useCallback(() => {
    setSelectedStudentId(null);
    drawerClose();
  }, [drawerClose]);

  // Print report card
  const handlePrintReportCard = useCallback((studentId, examId) => {
    // Trigger print functionality
    window.print();
    toast({ title: "Print initiated", description: "Report card printing started", variant: "default" });
  }, [toast]);

  // Download PDF
  const handleDownloadPDF = useCallback((studentId, examId) => {
    // Trigger PDF download
    window.open(`/api/marks/results/${examId}/student/${studentId}/report.pdf`, "_blank");
    toast({ title: "Download started", description: "Report card PDF downloading...", variant: "default" });
  }, [toast]);

  return (
    <AdminShell>
      <div className={styles["page-shell"]}>
        {/* Page Header */}
        <PageHeader
          title="Exam Results"
          subtitle="View and manage published examination results, student performance and reports"
          badge={
            <Badge variant="secondary" className="mr-2">
              {selectedExam ? exams.find((e) => e.exam_id === selectedExam)?.name : ""}
            </Badge>
          }
          action={
            <>
              <div className="flex items-center gap-2 text-sm text-muted-foreground mr-4">
                <div className="flex items-center gap-1">
                  <div className="w-4 h-4">📅</div>
                  <span>Sun, 8 Nov 2026</span>
                </div>
              </div>
              <button
                onClick={() => {
                  // Export functionality
                  toast({ title: "Export initiated", description: "Exporting results...", variant: "default" });
                }}
                className="btn-export"
                aria-label="Export Results"
              >
                <Download className="mr-2" /> Export Results
              </button>
              <button
                onClick={() => window.print()}
                className="btn-print"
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
                value={selectedExam ? selectedExam : ""}
                onChange={(e) => setSelectedExam(e.target.value)}
                disabled={examLoading}
                className="w-64"
              >
                <option value="">Select Examination</option>
                {exams.map((exam) => (
                  <option key={exam.exam_id} value={exam.exam_id}>
                    {exam.name} — {exam.status === "published" ? "Published" : "Draft"}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="success">
                <CheckCircle className="mr-1" size={14} />
                Published
              </Badge>
            </div>
            <div className="h-8 w-px bg-neutral-200 dark:bg-neutral-700 mx-2 hidden sm:block" />
            <div className="text-sm text-muted-foreground">
              Academic Year: {exams.find((e) => e.exam_id === selectedExam)?.year_name || "—"}
            </div>
            <div className="h-8 w-px bg-neutral-200 dark:bg-neutral-700 mx-2 hidden sm:block" />
            <div className="text-sm text-muted-foreground">
              Period: {exams.find((e) => e.exam_id === selectedExam)?.period_name || "—"}
            </div>
          </div>
        </div>

        {/* KPI Summary Cards */}
        <div className={styles["kpi-grid"]}>
          <SummaryCard
            iconKey="students"
            label="Total Students"
            value={kpis.totalStudents}
            subtitle="Across all selected classes"
          />
          <SummaryCard
            iconKey="award"
            label="Results Published"
            value={kpis.resultsPublished}
            subtitle={`${kpis.publishedRate > 0 ? kpis.publishedRate : 0}% of students`}
          />
          <SummaryCard
            iconKey="alert-triangle"
            label="Incomplete Results"
            value={kpis.incompleteResults}
            subtitle={`${kpis.incompleteRate > 0 ? kpis.incompleteRate : 0}% missing/partial marks`}
          />
          <SummaryCard
            iconKey="bar-chart-2"
            label="Class Average"
            value={kpis.classAverage > 0 ? `${kpis.classAverage}%` : "0%"}
            subtitle="Overall average percentage"
          />
          <SummaryCard
            iconKey="trophy"
            label="Highest Score"
            value={kpis.highestScore > 0 ? `${kpis.highestScore}%` : "0%"}
            subtitle="Top score in this examination"
          />
        </div>

        {/* Filter Card */}
        <div className={styles["filter-card"]}>
          <div className="flex items-end gap-4 flex-wrap">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">Academic Year</span>
              <Select
                value={academicYear || ""}
                onChange={(e) => setAcademicYear(e.target.value || null)}
                className="w-40"
              >
                <option value="">2026–27</option>
                {Array.from(new Set(exams.map((e) => e.year_id).filter(Boolean))).map((yearId) => {
                  const exam = exams.find((e) => e.year_id === yearId);
                  return (
                    <option key={yearId} value={yearId}>
                      {exam?.year_name || `Year ${yearId}`}
                    </option>
                  );
                })}
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">Examination</span>
              <Select
                value={selectedExam ? selectedExam : ""}
                onChange={(e) => setSelectedExam(e.target.value)}
                disabled={examLoading}
                className="w-48"
              >
                <option value="">Mid-Term Examination</option>
                {exams.map((exam) => (
                  <option key={exam.exam_id} value={exam.exam_id}>
                    {exam.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">Class</span>
              <Select
                value={selectedClass || ""}
                onChange={(e) => setSelectedClass(e.target.value || null)}
                className="w-40"
              >
                <option value="">All Classes</option>
                {Array.from(new Set(results.map((r) => r.class_name).filter(Boolean))).map((cls) => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">Subject</span>
              <Select
                value={selectedSubject || ""}
                onChange={(e) => setSelectedSubject(e.target.value || null)}
                className="w-40"
              >
                <option value="">All Subjects</option>
                {Array.from(
                  new Set(
                    results.flatMap((r) =>
                      r.subjects?.map((s) => s.subject_name).filter(Boolean) || []
                    )
                  )
                ).map((subj) => (
                  <option key={subj} value={subj}>{subj}</option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">Search Student</span>
              <Input
                placeholder="Search by name or student ID"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-64"
                rightIcon={<Search />}
              />
            </div>
            <button
              onClick={() => setApplyFilters(true)}
              className="btn-primary flex items-center gap-2"
            >
              <Filter size={14} />
              Apply Filters
            </button>
            <button
              onClick={() => {
                setAcademicYear(null);
                setSelectedClass(null);
                setSelectedSubject(null);
                setSearchQuery("");
                setClearFilters(true);
              }}
              className="btn-secondary flex items-center gap-2"
            >
              <X size={14} />
              Clear
            </button>
          </div>
        </div>

        {/* Results Table */}
        <div className={styles["table-card"]}>
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 flex items-center justify-center rounded bg-neutral-100 dark:bg-neutral-800">
                <LayoutList className="w-4 h-4 text-neutral-500" />
              </div>
              <h2 className="text-lg font-semibold">Results ({selectedClass || "All Classes"})</h2>
              <Badge variant="secondary" className="ml-2">
                {filteredResults.length} students
              </Badge>
            </div>
          </div>
          <div className="overflow-x-auto">
            <Table
              columns={columns}
              data={filteredResults}
              loading={isLoading}
              emptyState={
                <Empty
                  icon={<Folder />}
                  title="No Results Found"
                  description="No examination results match the selected filters."
                />
              }
              onRowSelect={handleStudentSelect}
              onAction={handleAction}
              selectable={true}
              multiSelectable={false}
            />
          </div>
          <div className="mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-700 flex justify-between items-center flex-wrap gap-2">
            <span className="text-sm text-muted-foreground">
              Showing 1–{Math.min(pageSize, filteredResults.length)} of {filteredResults.length} students
            </span>
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted-foreground">Rows per page</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(parseInt(e.target.value))}
                className="select-sm"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
              <div className="flex items-center gap-1">
                <button className="pagination-btn" disabled={page <= 1}>
                  <ChevronLeft size={16} />
                </button>
                <button className="pagination-btn active">1</button>
                <button className="pagination-btn">2</button>
                <button className="pagination-btn">3</button>
                <span className="text-muted-foreground px-1">…</span>
                <button className="pagination-btn">14</button>
                <button className="pagination-btn">
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Result Details Sidebar */}
        {selectedStudentId && hasOpened && isOpen && (
          <div className={styles["drawer-sidebar"]}>
            <div className="p-6 border-b border-neutral-700">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold">Result Details</h2>
                <button onClick={handleDrawerClose} className="text-muted-foreground hover:text-white">
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center text-white font-bold text-lg">
                  {(selectedStudent?.name || "S").split(" ").map(n => n[0]).join("").slice(0,2)}
                </div>
                <div>
                  <h3 className="font-semibold text-lg">{selectedStudent?.name || "Student"}</h3>
                  <p className="text-sm text-muted-foreground">{selectedStudent?.admission_no || "STU0000"}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant="secondary">{selectedStudent?.class_name || "Grade 6"}</Badge>
                    <Badge variant="success">
                      <CheckCircle size={12} className="mr-1" />
                      Published
                    </Badge>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 pb-6">
              <Tabs
                hidePanel
                variant="underline"
                value={activeTab}
                onChange={setActiveTab}
                className="w-full"
                tabs={[
                  { id: "subject-wise", label: "Subject-wise Result" },
                  { id: "summary", label: "Summary" },
                  { id: "history", label: "History" },
                ]}
              />

              {activeTab === "subject-wise" && (
                <div className="p-4">
                  <h3 className="font-medium mb-3">Subject-wise Result</h3>
                  {selectedStudent && selectedStudent.subjects && selectedStudent.subjects.length > 0
                    ? selectedStudent.subjects.map((sub, idx) => (
                        <div key={idx} className="border-b pb-3 mb-3 last:border-0">
                          <div className="flex justify-between text-sm mb-1">
                            <span>{sub.subject_name || "Subject"}</span>
                            <span>{sub.score !== null ? `${sub.score}/${sub.max_marks}` : "N/A"}</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {sub.grade || "Ungraded"} • {sub.percentage !== null ? `${sub.percentage}%` : "N/A"}%
                          </p>
                        </div>
                      ))
                    : <p className="text-muted-foreground text-sm">No subjects found</p>}
                </div>
              )}

              {activeTab === "summary" && (
                <div className="p-4">
                  <h3 className="font-medium mb-3">Overall Result</h3>
                  {selectedStudent && selectedStudent._summary && selectedStudent._summary.percentage !== null && selectedStudent._summary.percentage !== undefined
                    ? <div className="grid grid-cols-2 gap-2 mb-4">
                        <div>
                          <p className="text-muted-foreground">Total Marks Obtained</p>
                          <p className="font-medium">{selectedStudent._summary.obtained || 0}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Maximum Marks</p>
                          <p className="font-medium">{selectedStudent._summary.possible || 0}</p>
                        </div>
                      </div>
                    : <p className="text-muted-foreground">No overall result data available</p>}

                  <div>
                    <p className="text-muted-foreground">Overall Percentage</p>
                    <p className="font-medium text-lg">
                      {selectedStudent._summary && selectedStudent._summary.percentage !== null
                        ? `${selectedStudent._summary.percentage}%`
                        : "N/A"}
                    </p>
                  </div>

                  {selectedStudent && selectedStudent.grade
                    ? <div>
                        <p className="text-muted-foreground">Final Grade</p>
                        <p className="font-medium text-2xl">
                          <Badge variant={selectedStudent.grade.toLowerCase() === "a" ? "default" : "secondary"}>
                            {selectedStudent.grade}
                          </Badge>
                        </p>
                      </div>
                    : null}

                  <p className="text-muted-foreground mt-2">
                    Publication Status:{" "}
                    {selectedStudent && selectedStudent.workflow_status === "published"
                      ? <span className="text-green-600 font-medium">Published</span>
                      : <span className="text-red-600 font-medium">Incomplete</span>}
                  </p>
                </div>
              )}

              {activeTab === "history" && (
                <div className="p-4">
                  <h3 className="font-medium mb-3">History</h3>
                  <p className="text-muted-foreground text-sm">
                    Examination history for {selectedStudent && selectedStudent.name || "this student"}
                  </p>
                  <div className="mt-3 pt-3 border-t">
                    <p className="text-sm text-muted-foreground">No historical data available</p>
                  </div>
                </div>
              )}

              <div className="p-4 border-t border-neutral-700">
                <h3 className="font-medium mb-3">Remarks</h3>
                <div className="bg-neutral-800 rounded p-3">
                  <p className="text-sm text-muted-foreground">
                    Excellent performance. Keep up the good work!
                  </p>
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-neutral-700 flex justify-end gap-2 sticky bottom-0 bg-[#1e2331] z-10">
              <button
                onClick={handlePrintReportCard}
                className="btn-print flex items-center gap-2"
                disabled={!selectedStudent}
              >
                <Printer size={14} /> Print Report Card
              </button>
              <button
                onClick={handleDownloadPDF}
                className="btn-download flex items-center gap-2"
                disabled={!selectedStudent}
              >
                <Download size={14} /> Download PDF
              </button>
              <button
                onClick={handleDrawerClose}
                className="btn-secondary flex items-center gap-2"
              >
                <X size={14} /> Close
              </button>
            </div>
          </div>
        )}

        {/* No student selected state - only show when drawer is closed */}
        {!isOpen && selectedStudentId === null && filteredResults.length === 0 && (
          <Empty
            icon={<Folder />}
            title="No Results to Display"
            description="Select an examination to view detailed results."
          />
        )}
      </div>
    </AdminShell>
  );
}

// Helper function
function roundToTwo(num) {
  return Math.round(num * 100) / 100;
}

// Helper to get student by ID
function getStudentById(students, studentId) {
  return students.find((s) => s.student_id === studentId);
}