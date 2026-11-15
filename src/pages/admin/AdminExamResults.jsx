import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import {
  Home,
  Users,
  Award,
  BarChart2,
  Search,
  Download,
  Printer,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Folder,
  FileText,
  Moon,
  Sun,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import styles from "./AdminExamResults.module.css";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import * as marksApi from "../../api/marks";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import Input from "../../components/ui/Input";
import { apiErrorMessage, friendlyApiMessage } from "../../api/client";
import SummaryCard from "../../components/reports/SummaryCard";
import { Spinner, ErrorBanner, Empty, Pill, Modal, Drawer, DrawerOverlay, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription, DrawerFooter, DrawerClose, useDrawer } from "../../components/ui/Primitives";
import Table from "../../components/ui/Table";
import Badge from "../../components/ui/Badge";
import Tabs from "../../components/ui/Tabs";
import Tab from "../../components/ui/Tab";
import Tooltip from "../../components/ui/Tooltip";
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
  });

  // State: Drawer
  const [drawerRef, setDrawerRef] = useState(null);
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

    // Calculate class average and highest score from present assessments
    const presentMarks = examResults.flatMap((r) =>
      r.subjects.filter((s) => s.assessment_status === "present" && s.score !== null)
    );
    const scores = presentMarks.map((m) => m.score || 0);
    const classAverage = scores.length > 0
      ? roundToTwo(scores.reduce((a, b) => a + b, 0) / scores.length)
      : 0;
    const highestScore = scores.length > 0 ? Math.max(...scores) : 0;

    setKpis({
      totalStudents,
      resultsPublished: publishedCount,
      incompleteResults: incompleteCount,
      classAverage,
      highestScore,
    });
  }, [selectedExam, isLoading, results]);

  // Load results when exam changes
  useEffect(() => {
    setIsLoading(true);
    setResultsError(null);
    setResults([]);
    setSelectedStudentId(null);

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
  }, [selectedExam, isLoading, school_id]);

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

      {/* Published Examination Selector */}
      <div className="mb-6">
        <div className="flex items-center gap-4">
          <span className="text-sm text-muted-foreground">
            Published Examination:
          </span>
          <Select
            placeholder="Select Examination"
            value={selectedExam ? selectedExam : ""}
            onValueChange={setSelectedExam}
            loading={examLoading}
            disabled={examLoading}
            className="w-64"
          >
            {exams.map((exam) => (
              <Select.Item
                key={exam.exam_id}
                value={exam.exam_id}
                className="flex items-center gap-2"
              >
                <span>{exam.name}</span>
                <span className="ml-auto text-xs opacity-60">
                  {exam.status === "published" ? "Published" : "Draft"}
                </span>
              </Select.Item>
            ))}
          </Select>

          {/* Academic Year Filter */}
          <Select
            placeholder="Academic Year"
            value={academicYear || ""}
            onValueChange={(val) => setAcademicYear(val || null)}
            className="w-48"
          >
            <Select.Item value="">All Years</Select.Item>
            {Array.from(new Set(exams.map((e) => e.year_id).filter(Boolean))).map((yearId) => {
              const exam = exams.find((e) => e.year_id === yearId);
              return (
                <Select.Item key={yearId} value={yearId}>
                  {exam?.year_name || `Year ${yearId}`}
                </Select.Item>
              );
            })}
          </Select>

          {/* Class Filter */}
          <Select
            placeholder="Class"
            value={selectedClass || ""}
            onValueChange={(val) => setSelectedClass(val || null)}
            className="w-48"
          >
            <Select.Item value="">All Classes</Select.Item>
            {Array.from(new Set(results.map((r) => r.class_name).filter(Boolean))).map((cls) => (
              <Select.Item key={cls} value={cls}>{cls}</Select.Item>
            ))}
          </Select>

          {/* Subject Filter */}
          <Select
            placeholder="Subject"
            value={selectedSubject || ""}
            onValueChange={(val) => setSelectedSubject(val || null)}
            className="w-48"
          >
            <Select.Item value="">All Subjects</Select.Item>
            {Array.from(
              new Set(
                results.flatMap((r) =>
                  r.subjects?.map((s) => s.subject_name).filter(Boolean) || []
                )
              )
            ).map((subj) => (
              <Select.Item key={subj} value={subj}>{subj}</Select.Item>
            ))}
          </Select>

          {/* Search */}
          <Input
            placeholder="Search student by name or ID..."
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-64"
            rightIcon={Search}
          />
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <SummaryCard
          iconKey="students"
          label="Total Students"
          value={kpis.totalStudents}
          subtitle="Active students in selected examination"
        />
        <SummaryCard
          iconKey="award"
          label="Results Published"
          value={kpis.resultsPublished}
          subtitle="Students with published results"
        />
        <SummaryCard
          iconKey="alert-triangle"
          label="Incomplete Results"
          value={kpis.incompleteResults}
          subtitle="Students with incomplete marks"
        />
        <SummaryCard
          iconKey="bar-chart-2"
          label="Class Average"
          value={kpis.classAverage}
          subtitle="Average percentage across all students"
        />
        <SummaryCard
          iconKey="trophy"
          label="Highest Score"
          value={kpis.highestScore}
          subtitle="Maximum marks obtained"
        />
      </div>

      {/* Results Table */}
      <div className="overflow-x-auto">
        <Table
          columns={columns}
          data={filteredResults}
          loading={isLoading}
          emptyState={
            <Empty
              icon={Folder}
              title="No Results Found"
              description="No examination results match the selected filters."
            />
          }
          onRowSelect={handleStudentSelect}
          onAction={handleAction}
          selectable={true}
          multiSelectable={false}
        />
        <div className="mt-4 flex justify-between items-center">
          <span className="text-sm text-muted-foreground">
            Showing {filteredResults.length} of {results?.length || 0} results
          </span>
          <div>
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
          </div>
        </div>
      </div>

      {/* Result Details Drawer */}
      {selectedStudentId && hasOpened && isOpen && (
        <Drawer
          ref={setDrawerRef}
          open={isOpen}
          onOpenChange={(open) => { if (!open) handleDrawerClose(); }}
          className="w-full max-w-lg"
        >
          <DrawerOverlay className="bg-black/50" />

          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Student Result Details</DrawerTitle>
              <DrawerDescription>
                {selectedStudent ? selectedStudent.name : "Student"} -
                {selectedStudent ? selectedStudent.class_name : ""}
              </DrawerDescription>
              <DrawerClose onClick={handleDrawerClose} />
            </DrawerHeader>

            <Tabs
              hidePanel
              variant="pills"
              value={activeTab}
              onChange={setActiveTab}
              className="w-full"
              tabs={[
                { id: "subject-wise", label: "Subject-wise Result" },
                { id: "summary", label: "Summary" },
                { id: "history", label: "History" },
              ]}
            >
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
                    {/* History entries would be populated from exam data */}
                    <p className="text-sm text-muted-foreground">No historical data available</p>
                  </div>
                </div>
              )}
            </Tabs>

            <DrawerFooter className="justify-end pt-3">
              <button
                onClick={handlePrintReportCard}
                className="btn-print mr-3"
                disabled={!selectedStudent}
              >
                <Printer className="mr-2" /> Print Report Card
              </button>
              <button
                onClick={handleDownloadPDF}
                className="btn-download"
                disabled={!selectedStudent}
              >
                <Download className="mr-2" /> Download PDF
              </button>
              <button
                onClick={handleDrawerClose}
                className="btn-secondary"
              >
                Close
              </button>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      )}

      {/* No student selected state */}
      {selectedStudentId === null && (
        <Empty
          icon={Folder}
          title="Select a Student"
          description="Choose an examination and student to view detailed results."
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