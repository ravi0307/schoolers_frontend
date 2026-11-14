import { useState, useMemo } from "react";
import { Download, Filter, Users, Award, AlertTriangle, BarChart2 } from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import * as marksApi from "../../api/marks";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty, Pill } from "../../components/ui/Primitives";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import { apiErrorMessage } from "../../api/client";
import SummaryCard from "../../components/reports/SummaryCard";
import styles from "./AdminExamResults.module.css";

/**
 * Published results: per-examination student rows with the missing list,
 * plus per-student lookup across examinations and legacy terms. Drafts,
 * unpublished, and withheld rows never appear here.
 */

export default function AdminExamResults() {
  const exams = useApi(() => academicsApi.listExaminations(), []);
  const classes = useApi(() => academicsApi.listClasses(), []);
  const [examId, setExamId] = useState("");
  const [classId, setClassId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [studentView, setStudentView] = useState(null);
  const [studentDrawerOpen, setStudentDrawerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const examResults = useApi(
    () => (examId ? marksApi.examinationResults(examId) : Promise.resolve(null)),
    [examId]
  );

  // Compute summary stats from exam results
  const summary = useMemo(() => {
    const results = examResults.data?.results || [];
    const total = results.length;
    if (!total) return { total: 0, graded: 0, incomplete: 0, avgPercentage: 0, passRate: 0 };
    
    const graded = results.filter((r) => r.possible > 0 && r.percentage != null).length;
    const incomplete = results.filter((r) => r.incomplete).length;
    const withScores = results.filter((r) => r.possible > 0 && r.percentage != null);
    const avgPercentage = withScores.length
      ? Math.round(withScores.reduce((sum, r) => sum + (r.percentage || 0), 0) / withScores.length)
      : 0;
    const passRate = withScores.length
      ? Math.round((withScores.filter((r) => (r.percentage || 0) >= 50).length / withScores.length) * 100)
      : 0;
    
    return { total, graded, incomplete, avgPercentage, passRate };
  }, [examResults.data]);

  async function lookupStudent() {
    if (!studentId.trim()) {
      toast("Enter a student ID");
      return;
    }
    setBusy(true);
    try {
      const out = await marksApi.studentResults(studentId.trim());
      setStudentView(out);
      setStudentDrawerOpen(true);
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function openStudentDetail(studentIdToOpen) {
    setBusy(true);
    try {
      const out = await marksApi.studentResults(String(studentIdToOpen));
      setStudentView(out);
      setStudentDrawerOpen(true);
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminShell>
      <PageHeader title="Results" subtitle="Published results only" />
      {exams.loading && <Spinner />}
      <ErrorBanner message={exams.error} />
      {!exams.loading && !exams.error && (
        <>
          {/* Summary Cards */}
          {examId && (
            <div className={styles.summaryGrid}>
              <SummaryCard
                icon={Users}
                title="Total Students"
                value={summary.total}
                subtitle="In this examination"
              />
              <SummaryCard
                icon={Award}
                title="Graded"
                value={summary.graded}
                subtitle={`${summary.total > 0 ? Math.round((summary.graded / summary.total) * 100) : 0}% of total`}
              />
              <SummaryCard
                icon={AlertTriangle}
                title="Incomplete"
                value={summary.incomplete}
                tone="warning"
                subtitle="Pending marks"
              />
              <SummaryCard
                icon={BarChart2}
                title="Average Score"
                value={`${summary.avgPercentage}%`}
                subtitle={`Pass rate: ${summary.passRate}%`}
              />
            </div>
          )}

          {/* Filters & Examination Selector */}
          <div className={styles.card}>
            <div className={styles.sectionLabel}>Examination & Filters</div>
            <div className={styles.filterBar}>
              <div className={styles.field}>
                <label>Examination</label>
                <Select value={examId} onChange={(e) => setExamId(e.target.value)} aria-label="Examination">
                  <option value="">Select examination</option>
                  {(exams.data || []).map((e) => (
                    <option key={e.exam_id} value={e.exam_id}>{e.name} · {e.status}</option>
                  ))}
                </Select>
              </div>
              <div className={styles.field}>
                <label>Class (filter)</label>
                <Select value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Class filter">
                  <option value="">All classes</option>
                  {(classes.data || []).map((c) => (
                    <option key={c.class_id} value={c.class_id}>{c.name}</option>
                  ))}
                </Select>
              </div>
            </div>
          </div>

          {/* Results */}
          {examId && (
            <div className={styles.card}>
              <div className={styles.sectionLabel}>Results</div>
              {examResults.loading && <Spinner />}
              <ErrorBanner message={examResults.error} />
              {!examResults.loading && examResults.data && (
                <>
                  {(examResults.data.results || []).map((r) => (
                    <div key={r.student_id} className={`${styles.listitemClickable} clickable`} onClick={() => openStudentDetail(r.student_id)}>
                      <div className={styles.meta}>
                        <b>Student #{r.student_id}</b>
                        <span>
                          {r.possible > 0
                            ? `${r.obtained}/{r.possible} ({r.percentage}%)`
                            : "grade-based"}
                          {r.incomplete ? " · Incomplete" : ""}
                          {r.subjects?.some((s) => s.grade_level_id) ? " · graded" : ""}
                        </span>
                      </div>
                      <div className={styles.actions}>
                        <span className={styles.muted}>Click for details</span>
                      </div>
                    </div>
                  ))}
                  {!(examResults.data.results || []).length && <Empty>No published results yet.</Empty>}
                  {(examResults.data.missing_student_ids || []).length > 0 && (
                    <div className={styles.meta}>
                      <span>Missing: student #{examResults.data.missing_student_ids.join(", student #")} have no published marks here</span>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* By student lookup */}
          <div className={styles.card}>
            <div className={styles.sectionLabel}>Student Lookup</div>
            <div className={styles.grid2}>
              <div className={styles.field}>
                <label>Student ID</label>
                <input value={studentId} onChange={(e) => setStudentId(e.target.value)} placeholder="e.g. 12" />
              </div>
              <div className={styles.field}><label>&nbsp;</label><button className="btn primary" disabled={busy} onClick={lookupStudent}>Look up</button></div>
            </div>
          </div>

          {/* Student Detail Drawer */}
          {studentDrawerOpen && studentView && (
            <div className={styles.drawerOverlay} onClick={() => setStudentDrawerOpen(false)}>
              <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
                <div className={styles.drawerHeader}>
                  <h3>Student #{studentView.student_id} Results</h3>
                  <button className={styles.btnIcon} onClick={() => setStudentDrawerOpen(false)}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M18 6L6 18M6 6l12 12" />
                    </svg>
                  </button>
                </div>
                <div className={styles.drawerContent}>
                  {(studentView.examinations || []).map((exam) => (
                    <div key={exam.exam_id} className={styles.drawerSection}>
                      <h4>{exam.name}</h4>
                      {exam.subjects && exam.subjects.length > 0 ? (
                        <div className={styles.subjectTable}>
                          <table>
                            <thead>
                              <tr>
                                <th>Subject</th>
                                <th>Obtained</th>
                                <th>Max</th>
                                <th>%</th>
                                <th>Grade</th>
                                <th>Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {exam.subjects.map((s) => (
                                <tr key={s.subject_id}>
                                  <td>{s.subject_name || s.subject}</td>
                                  <td>{s.obtained != null ? s.obtained : "—"}</td>
                                  <td>{s.max_marks || s.possible || "—"}</td>
                                  <td>{s.percentage != null ? `${s.percentage}%` : "—"}</td>
                                  <td>{s.grade ? s.grade.label : "—"}</td>
                                  <td>{s.assessment_status || "present"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className={styles.meta}>
                          {exam.possible > 0 ? `${exam.obtained}/{exam.possible} ({exam.percentage}%)` : "grade-based"}
                          {exam.grade ? ` · Grade {exam.grade.label}` : ""}
                          {exam.incomplete ? " · Incomplete" : ""}
                        </div>
                      )}
                    </div>
                  ))}
                  {(studentView.legacy_terms || []).map((t) => (
                    <div key={t.term} className={styles.drawerSection}>
                      <h4>Earlier terms · {t.term}</h4>
                      <div className={styles.meta}>
                        {t.obtained}/{t.possible} ({t.percentage}%) <Pill tone="mute">legacy</Pill>
                      </div>
                    </div>
                  ))}
                  {studentView.aggregate && studentView.aggregate.scope !== "grade-only" && studentView.aggregate.possible > 0 && (
                    <div className={`${styles.drawerSection} aggregate`}>
                      <h4>Overall Aggregate</h4>
                      <div className={styles.meta}>
                        <b>Overall: {studentView.aggregate.obtained}/{studentView.aggregate.possible} ({studentView.aggregate.percentage}%)</b>
                        {studentView.aggregate.incomplete && <span> · Incomplete</span>}
                      </div>
                    </div>
                  )}
                  {!studentView.examinations?.length && !studentView.legacy_terms?.length && (
                    <Empty>No published results for this student.</Empty>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </AdminShell>
  );
}
