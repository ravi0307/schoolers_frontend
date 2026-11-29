import { useEffect, useMemo, useState } from "react";
import {
  CalendarCheck2,
  CheckCircle2,
  ClipboardList,
  History,
  Info,
  LockKeyhole,
  RefreshCw,
  Search,
  TrendingUp,
  XCircle,
} from "lucide-react";
import TeacherShell from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { useTeacherContext } from "../../context/TeacherContext";
import { useToast } from "../../context/ToastContext";
import { useApi } from "../../hooks/useApi";
import * as peopleApi from "../../api/people";
import * as academicsApi from "../../api/academics";
import * as attendanceApi from "../../api/attendance";
import { apiErrorMessage } from "../../api/client";
import { Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import {
  asArray,
  attendanceClassOptions,
  attendancePercentage,
  classLabel,
  monthBounds,
  monthTitle,
  previousMonths,
  sameId,
  todayIso,
} from "../../utils/teacherPortal";
import styles from "./TeacherPortal.module.css";

const DAY_STATUSES = ["Present", "Absent", "Unmarked"];
const CORRECTION_STATUSES = ["Present", "Absent"];
const EDITABLE_WORKFLOWS = new Set(["draft", "unmarked"]);
const LOCKED_WORKFLOWS = new Set(["submitted", "locked"]);
const PAGE_SIZES = [10, 20, 25];

export default function TeacherAttendanceWorkspace() {
  const { user } = useAuth();
  const {
    load,
    responsibilities,
    canMarkAttendance,
    loading: scopeLoading,
    responsibilitiesError,
    retryResponsibilities,
  } = useTeacherContext();
  const toast = useToast();

  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [selectedClass, setSelectedClass] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [pageSize, setPageSize] = useState(10);
  const [dailyDate, setDailyDate] = useState(todayIso);
  const [statuses, setStatuses] = useState({});
  const [saving, setSaving] = useState(false);
  const [correctionFor, setCorrectionFor] = useState(null);
  const [correctionStatus, setCorrectionStatus] = useState("Present");
  const [correctionReason, setCorrectionReason] = useState("");
  const [historyStudent, setHistoryStudent] = useState(null);

  const bounds = useMemo(() => monthBounds(month), [month]);
  const options = useMemo(
    () => attendanceClassOptions({
      load,
      responsibilities,
      classTeacherClassIds: responsibilities.class_teacher_classes.map((row) => row.class_id),
    }),
    [load, responsibilities]
  );
  const monthOptions = useMemo(
    () => previousMonths(todayIso().slice(0, 7), 6).reverse(),
    []
  );
  const trendMonths = useMemo(() => previousMonths(month, 6), [month]);

  useEffect(() => {
    if (!options.length) {
      if (selectedClass !== "") setSelectedClass("");
      return;
    }
    if (!options.some((row) => String(row.class_id) === String(selectedClass))) {
      setSelectedClass(String(options[0].class_id));
    }
  }, [options, selectedClass]);

  const selected = options.find((row) => String(row.class_id) === String(selectedClass)) || null;
  const classId = selected?.class_id ?? null;
  const owns = canMarkAttendance(classId);

  useEffect(() => {
    setSearch("");
    setStatusFilter("all");
    setCorrectionFor(null);
    setCorrectionReason("");
    setHistoryStudent(null);
  }, [classId, month]);

  const { data: classes, error: classesError, refetch: refetchClasses } = useApi(
    () => academicsApi.listClasses(),
    []
  );
  const {
    data: range,
    loading: rangeLoading,
    error: rangeError,
    refetch: refetchRange,
  } = useApi(
    () => (classId != null
      ? attendanceApi.classAttendanceRange(classId, bounds.dateFrom, bounds.dateTo)
      : Promise.resolve(null)),
    [classId, bounds.dateFrom, bounds.dateTo],
    { clearOnChange: true, clearOnError: true }
  );
  const {
    data: trend,
    loading: trendLoading,
    error: trendError,
    refetch: refetchTrend,
  } = useApi(
    () => (classId != null
      ? Promise.all(trendMonths.map(async (entry) => {
          const summary = await attendanceApi.classAttendanceRange(
            classId, entry.dateFrom, entry.dateTo
          );
          return { ...entry, percentage: attendancePercentage(summary) };
        }))
      : Promise.resolve([])),
    [classId, trendMonths],
    { clearOnChange: true, clearOnError: true }
  );

  // Daily marking is only requested for classes the authenticated teacher
  // coordinates. A Subject Teacher never receives a write-capable sheet here.
  const {
    data: students,
    loading: studentsLoading,
    error: studentsError,
  } = useApi(
    () => (owns && classId != null
      ? peopleApi.listStudents({ class_id: classId })
      : Promise.resolve([])),
    [classId, owns],
    { clearOnChange: true, clearOnError: true }
  );
  const {
    data: sheet,
    loading: sheetLoading,
    error: sheetError,
    refetch: refetchSheet,
  } = useApi(
    () => (owns && classId != null
      ? attendanceApi.classAttendanceSheet(classId, dailyDate)
      : Promise.resolve([])),
    [classId, owns, dailyDate],
    { clearOnChange: true, clearOnError: true }
  );
  const {
    data: corrections,
    error: correctionsError,
    refetch: refetchCorrections,
  } = useApi(() => attendanceApi.attendanceCorrections(), []);
  const {
    data: history,
    loading: historyLoading,
    error: historyError,
    refetch: refetchHistory,
  } = useApi(
    () => (historyStudent && classId != null
      ? attendanceApi.attendanceHistory({
          studentId: historyStudent,
          classId,
          dateFrom: bounds.dateFrom,
          dateTo: bounds.dateTo,
        })
      : Promise.resolve([])),
    [historyStudent, classId, bounds.dateFrom, bounds.dateTo],
    { clearOnChange: true, clearOnError: true }
  );

  const rangeStudents = asArray(range?.students);
  const filteredStudents = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rangeStudents.filter((row) => {
      if (query && !`${row.student_name || ""} ${row.admission_no || ""} ${row.roll_number || ""}`
        .toLowerCase().includes(query)) return false;
      if (statusFilter === "Present") return Number(row.present) > 0;
      if (statusFilter === "Absent") return Number(row.absent) > 0;
      return true;
    });
  }, [rangeStudents, search, statusFilter]);
  const monthPager = usePagination(filteredStudents, pageSize);

  const rows = useMemo(() => asArray(sheet), [sheet]);
  const savedStatuses = useMemo(() => {
    const next = {};
    for (const row of rows) next[row.student_id] = row.status || "Unmarked";
    return next;
  }, [rows]);
  const ownerIds = [...new Set(rows.map((row) => row.marked_by).filter((id) => id != null))];
  const ownedByMe = ownerIds.length === 0 || ownerIds.every((id) => sameId(id, user?.linkedPersonId));
  const workflow = rows[0]?.workflow_status || "draft";
  const sessionId = rows.find((row) => row.session_id)?.session_id || null;
  const sheetReady = !sheetLoading && !sheetError && sheet != null;
  const rosterReady = !studentsLoading && !studentsError && students != null;
  const futureDate = dailyDate > todayIso();
  const canEdit = owns && ownedByMe && EDITABLE_WORKFLOWS.has(workflow)
    && sheetReady && rosterReady && !futureDate;
  const hasUnsavedStatuses = asArray(students).some(
    (student) => (statuses[student.student_id] || "Unmarked")
      !== (savedStatuses[student.student_id] || "Unmarked")
  );
  const dailyPager = usePagination(asArray(students), 10);

  useEffect(() => {
    const next = {};
    for (const row of rows) next[row.student_id] = row.status || "Unmarked";
    setStatuses(next);
    setCorrectionFor(null);
  }, [classId, dailyDate, rows]);

  const summary = useMemo(() => {
    const present = Number(range?.present) || 0;
    const absent = Number(range?.absent) || 0;
    return {
      students: rangeStudents.length,
      present,
      absent,
      marked: Number(range?.marked_days) || 0,
      unmarked: rangeStudents.reduce((total, row) => total + (Number(row.unmarked_days) || 0), 0),
      percentage: attendancePercentage(range),
    };
  }, [range, rangeStudents]);

  async function persistDraft() {
    const entries = asArray(students).map((student) => ({
      student_id: student.student_id,
      status: statuses[student.student_id] || "Unmarked",
    }));
    await attendanceApi.saveAttendanceSession({ classId, date: dailyDate, entries });
  }

  async function saveDraft() {
    if (!canEdit) {
      toast("Only the Class Teacher can edit a draft sheet");
      return;
    }
    setSaving(true);
    try {
      await persistDraft();
      toast("Draft saved");
      refetchSheet();
      refetchRange();
      refetchTrend();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitSheet() {
    if (!sessionId) {
      toast("Save a draft before submitting");
      return;
    }
    if (!canEdit) {
      toast("Only the Class Teacher can submit a draft sheet");
      return;
    }
    setSaving(true);
    try {
      if (hasUnsavedStatuses) await persistDraft();
      await attendanceApi.submitAttendanceSession(sessionId);
      toast("Attendance submitted for approval");
      refetchSheet();
      refetchRange();
      refetchTrend();
      refetchHistory();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitCorrection(event) {
    event.preventDefault();
    if (!correctionFor || correctionReason.trim().length < 3) {
      toast("Give a reason for the correction");
      return;
    }
    setSaving(true);
    try {
      await attendanceApi.requestAttendanceCorrection({
        attendanceId: correctionFor.attendance_id,
        requestedStatus: correctionStatus,
        reason: correctionReason.trim(),
      });
      toast("Correction request sent for approval");
      setCorrectionFor(null);
      setCorrectionReason("");
      refetchCorrections();
      refetchHistory();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function refresh() {
    refetchClasses();
    refetchRange();
    refetchTrend();
    refetchCorrections();
    if (owns) refetchSheet();
    if (historyStudent) refetchHistory();
  }

  const trendPoints = asArray(trend).map((entry, index) => {
    const width = 360;
    const step = asArray(trend).length > 1 ? width / (asArray(trend).length - 1) : 0;
    return {
      ...entry,
      x: 24 + index * step,
      y: 160 - (Math.max(0, Math.min(100, entry.percentage || 0)) / 100) * 120,
    };
  });
  const trendPath = trendPoints.map((point, index) => `${index ? "L" : "M"}${point.x} ${point.y}`).join(" ");
  const historyStudentName = rangeStudents.find(
    (row) => sameId(row.student_id, historyStudent)
  )?.student_name || `Student #${historyStudent}`;

  return (
    <div className={styles.scope}>
      <TeacherShell>
        <div className={styles.page}>
          <PageHeader
            className={styles.pageHeader}
            icon={<CalendarCheck2 size={26} aria-hidden="true" />}
            title="Student Attendance"
            subtitle="Monthly attendance records for your assigned classes."
            badge={owns ? "Class Teacher · can mark" : "Subject Teacher · read-only"}
            action={
              <button
                className={styles.headerButton}
                type="button"
                onClick={refresh}
                aria-label="Refresh attendance"
              >
                <RefreshCw size={15} aria-hidden="true" /> Refresh
              </button>
            }
          />

          <ErrorBanner message={responsibilitiesError || classesError} />
          {(responsibilitiesError || classesError) && (
            <button
              className={styles.textButton}
              type="button"
              onClick={() => {
                if (responsibilitiesError) retryResponsibilities();
                if (classesError) refetchClasses();
              }}
            >
              Retry loading attendance scope
            </button>
          )}

          <section className={`card white ${styles.filterPanel}`}>
            <div className={styles.filterGrid}>
              <label className={styles.filterField}>
                <span className={styles.fieldLabel}>Class</span>
                <select
                  className={styles.control}
                  value={selectedClass}
                  onChange={(event) => setSelectedClass(event.target.value)}
                >
                  {options.map((row) => (
                    <option key={row.class_id} value={String(row.class_id)}>
                      {classLabel(row.class_id, classes)}{row.owns ? " · Class Teacher" : " · Subject Teacher"}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.filterField}>
                <span className={styles.fieldLabel}>Month</span>
                <select
                  className={styles.control}
                  value={month}
                  onChange={(event) => setMonth(event.target.value)}
                >
                  {monthOptions.map((entry) => (
                    <option key={entry.key} value={entry.key}>{monthTitle(entry.key)}</option>
                  ))}
                </select>
              </label>
              <div className={styles.attendanceNotice} role="note">
                <Info size={16} aria-hidden="true" />
                <span>
                  {owns
                    ? "You coordinate this class. Use the daily sheet below to mark and submit attendance."
                    : "You can view attendance for this class. Only the Class Teacher can mark or edit attendance."}
                </span>
              </div>
            </div>
          </section>

          {scopeLoading && !options.length ? (
            <Spinner label="Loading your assigned classes..." />
          ) : !options.length ? (
            <Empty
              title="No attendance classes assigned"
              description="Classes you teach or coordinate will appear here once your assignments load."
            />
          ) : (
            <>
              <div className={styles.summaryGrid} aria-label="Attendance summary">
                <div className={`${styles.summaryCard} ${styles.toneBlue}`}>
                  <span className={styles.summaryIcon}><ClipboardList size={20} aria-hidden="true" /></span>
                  <span className={styles.summaryCopy}>
                    <span className={styles.summaryValue}>{summary.students}</span>
                    <span className={styles.summaryLabel}>Total Students</span>
                  </span>
                </div>
                <div className={`${styles.summaryCard} ${styles.toneGreen}`}>
                  <span className={styles.summaryIcon}><CheckCircle2 size={20} aria-hidden="true" /></span>
                  <span className={styles.summaryCopy}>
                    <span className={styles.summaryValue}>{summary.present}</span>
                    <span className={styles.summaryLabel}>Present days</span>
                  </span>
                </div>
                <div className={`${styles.summaryCard} ${styles.toneRed}`}>
                  <span className={styles.summaryIcon}><XCircle size={20} aria-hidden="true" /></span>
                  <span className={styles.summaryCopy}>
                    <span className={styles.summaryValue}>{summary.absent}</span>
                    <span className={styles.summaryLabel}>Absent days</span>
                  </span>
                </div>
                <div className={`${styles.summaryCard} ${styles.toneCyan}`}>
                  <span className={styles.summaryIcon}><TrendingUp size={20} aria-hidden="true" /></span>
                  <span className={styles.summaryCopy}>
                    <span className={styles.summaryValue}>{summary.percentage}%</span>
                    <span className={styles.summaryLabel}>Attendance</span>
                  </span>
                </div>
              </div>

              <div className={styles.attendanceGrid}>
                <section className={`card white ${styles.tablePanel}`}>
                  <div className={styles.panelHead}>
                    <div>
                      <h3 className={styles.panelTitle}>
                        Student Attendance – {classLabel(classId, classes)}
                      </h3>
                      <p className={styles.panelSub}>{monthTitle(month)} · read-only roll-up</p>
                    </div>
                    {!owns && <Pill tone="mute">Read-only</Pill>}
                  </div>
                  <div className={styles.toolsRow}>
                    <label className={styles.searchBox}>
                      <Search size={15} aria-hidden="true" />
                      <input
                        className={styles.searchInput}
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search by student name or admission no..."
                        aria-label="Search students"
                      />
                    </label>
                    <select
                      className={styles.control}
                      value={statusFilter}
                      onChange={(event) => setStatusFilter(event.target.value)}
                      aria-label="Attendance status filter"
                    >
                      <option value="all">Status: All</option>
                      <option value="Present">Has present days</option>
                      <option value="Absent">Has absent days</option>
                    </select>
                  </div>
                  <ErrorBanner message={rangeError} />
                  {rangeLoading ? (
                    <Spinner label="Loading attendance..." />
                  ) : filteredStudents.length ? (
                    <>
                      <div className={styles.tableScroll}>
                        <table className={styles.table}>
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Student</th>
                              <th>Admission No.</th>
                              <th>Present</th>
                              <th>Absent</th>
                              <th>Unmarked</th>
                              <th>Attendance %</th>
                              <th>Status</th>
                              <th>History</th>
                            </tr>
                          </thead>
                          <tbody>
                            {monthPager.pageItems.map((row, index) => (
                              <tr key={row.student_id}>
                                <td>{monthPager.start + index + 1}</td>
                                <td>
                                  <div className={styles.studentCell}>
                                    <span className={styles.face} aria-hidden="true">
                                      {(row.student_name || "?")[0]}
                                    </span>
                                    <span>
                                      <b>{row.student_name}</b>
                                      <small className={styles.subText}>
                                        {row.roll_number ? `Roll ${row.roll_number}` : "No roll number"}
                                      </small>
                                    </span>
                                  </div>
                                </td>
                                <td>{row.admission_no || "—"}</td>
                                <td>{row.present}</td>
                                <td>{row.absent}</td>
                                <td>{row.unmarked_days}</td>
                                <td>
                                  <span className={styles.rate}>{row.percentage}%</span>
                                </td>
                                <td>
                                  <Pill tone={row.percentage >= 75 ? "ok" : "warn"}>
                                    {row.percentage >= 75 ? "On track" : "Needs attention"}
                                  </Pill>
                                </td>
                                <td>
                                  <button
                                    className={styles.viewButton}
                                    type="button"
                                    onClick={() => setHistoryStudent(row.student_id)}
                                  >
                                    <History size={13} aria-hidden="true" /> History
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <Pagination
                        {...monthPager}
                        pageSize={pageSize}
                        pageSizeOptions={PAGE_SIZES}
                        onPageSizeChange={setPageSize}
                        label="students"
                      />
                    </>
                  ) : (
                    <Empty
                      title="No attendance records yet"
                      description="No enrolled students or marked days match this class and month."
                    />
                  )}
                </section>

                <aside className={styles.attendanceAside}>
                  <section className={`card white ${styles.attendancePanel}`}>
                    <h3 className={styles.panelTitle}>Monthly Attendance – {monthTitle(month)}</h3>
                    <div className={styles.donutRow}>
                      <div
                        className={styles.donut}
                        style={{ "--attendance-percentage": `${summary.percentage}%` }}
                        role="img"
                        aria-label={`${summary.percentage}% attendance`}
                      >
                        <div>
                          <b>{summary.percentage}%</b>
                          <small>Attendance</small>
                        </div>
                      </div>
                      <div className={styles.legend}>
                        <p><span>Present days</span><b>{summary.present}</b></p>
                        <p><span>Absent days</span><b>{summary.absent}</b></p>
                        <p><span>Unmarked days</span><b>{summary.unmarked}</b></p>
                        <p><span>Marked days</span><b>{summary.marked}</b></p>
                      </div>
                    </div>
                  </section>

                  {historyStudent != null ? (
                    <section className={`card white ${styles.attendancePanel}`}>
                      <div className={styles.panelHead}>
                        <h3 className={styles.panelTitle}>{historyStudentName}</h3>
                        <button
                          className={styles.textButton}
                          type="button"
                          onClick={() => setHistoryStudent(null)}
                        >
                          Back to trend
                        </button>
                      </div>
                      <ErrorBanner message={historyError} />
                      {historyLoading ? (
                        <Spinner label="Loading history..." />
                      ) : asArray(history).length ? (
                        <div className={styles.historyList}>
                          {asArray(history).map((entry) => (
                            <div key={entry.history_id} className={styles.historyItem}>
                              <span className={styles.historyDate}>{String(entry.date).slice(0, 10)}</span>
                              <span>
                                {entry.old_status || "Unmarked"} → {entry.new_status}
                                {entry.reason ? ` · ${entry.reason}` : ""}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <Empty description="No status changes for this student in the selected month." />
                      )}
                    </section>
                  ) : (
                    <section className={`card white ${styles.attendancePanel}`}>
                      <h3 className={styles.panelTitle}>Attendance Trend</h3>
                      <ErrorBanner message={trendError} />
                      {trendLoading ? (
                        <Spinner label="Loading trend..." />
                      ) : trendPoints.length ? (
                        <div className={styles.chart}>
                          <svg viewBox="0 0 400 190" role="img" aria-label="Monthly attendance trend">
                            <path d={`${trendPath} L${trendPoints.at(-1).x} 170 L${trendPoints[0].x} 170 Z`} className={styles.chartFill} />
                            <path d={trendPath} className={styles.chartLine} />
                            {trendPoints.map((point) => (
                              <g key={point.key}>
                                <circle cx={point.x} cy={point.y} r="4" className={styles.chartDot} />
                                <text x={point.x} y={point.y - 10} className={styles.chartValue}>{point.percentage}%</text>
                                <text x={point.x} y="186" className={styles.chartMonth}>{point.label}</text>
                              </g>
                            ))}
                          </svg>
                        </div>
                      ) : (
                        <Empty description="Not enough history to draw a trend yet." />
                      )}
                    </section>
                  )}
                </aside>
              </div>

              {owns && (
                <section className={`card white ${styles.dailyPanel}`}>
                  <div className={styles.panelHead}>
                    <div>
                      <h3 className={styles.panelTitle}>Mark daily attendance · {classLabel(classId, classes)}</h3>
                      <p className={styles.panelSub}>Draft edits are saved before the sheet is submitted.</p>
                    </div>
                    {workflow !== "draft" && (
                      <Pill tone={LOCKED_WORKFLOWS.has(workflow) ? "ok" : "warn"}>
                        {LOCKED_WORKFLOWS.has(workflow) && <LockKeyhole size={12} aria-hidden="true" />}
                        {workflow}
                      </Pill>
                    )}
                  </div>

                  <div className={styles.dailyControls}>
                    <label className={styles.filterField}>
                      <span className={styles.fieldLabel}>Date</span>
                      <input
                        className={styles.control}
                        type="date"
                        value={dailyDate}
                        max={todayIso()}
                        onChange={(event) => setDailyDate(event.target.value)}
                      />
                    </label>
                    <div className={styles.filterActions}>
                      <button
                        className={styles.applyButton}
                        type="button"
                        onClick={saveDraft}
                        disabled={!canEdit || saving}
                      >
                        Save draft
                      </button>
                      <button
                        className={styles.clearButton}
                        type="button"
                        onClick={submitSheet}
                        disabled={!canEdit || !sessionId || saving}
                      >
                        Submit sheet
                      </button>
                    </div>
                    {futureDate && <Pill tone="warn">Future dates cannot be marked</Pill>}
                  </div>

                  <ErrorBanner message={studentsError || sheetError} />
                  {studentsLoading || sheetLoading ? (
                    <Spinner label="Loading the daily sheet..." />
                  ) : dailyPager.total ? (
                    <>
                      <div className={styles.dailyRoster}>
                        {dailyPager.pageItems.map((student) => {
                          const row = rows.find((item) => sameId(item.student_id, student.student_id)) || {};
                          const status = statuses[student.student_id] || "Unmarked";
                          return (
                            <div key={student.student_id} className={styles.sheetRow}>
                              <span className={styles.studentCell}>
                                <span className={styles.face} aria-hidden="true">{(student.name || "?")[0]}</span>
                                <span>
                                  <b>{student.name}</b>
                                  <small className={styles.subText}>
                                    {student.roll_number || student.admission_no || "No roll number"}
                                  </small>
                                </span>
                              </span>
                              <select
                                className={styles.control}
                                aria-label={`Attendance for ${student.name}`}
                                value={status}
                                disabled={!canEdit || saving}
                                onChange={(event) => setStatuses((prev) => ({
                                  ...prev,
                                  [student.student_id]: event.target.value,
                                }))}
                              >
                                {DAY_STATUSES.map((option) => (
                                  <option key={option} value={option}>{option}</option>
                                ))}
                              </select>
                              {row.attendance_id && LOCKED_WORKFLOWS.has(workflow) && (
                                <button
                                  className={styles.viewButton}
                                  type="button"
                                  disabled={saving}
                                  onClick={() => {
                                    setCorrectionFor(row);
                                    setCorrectionStatus(row.status === "Absent" ? "Present" : "Absent");
                                  }}
                                >
                                  Request correction
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      <Pagination {...dailyPager} label="students" />
                    </>
                  ) : (
                    <Empty title="No students yet" description="Students enrolled in this class will appear here." />
                  )}
                </section>
              )}

              {correctionFor && owns && (
                <form className={`card white ${styles.dailyPanel}`} onSubmit={submitCorrection}>
                  <h3 className={styles.panelTitle}>Attendance correction request</h3>
                  <div className={styles.filterGrid}>
                    <label className={styles.filterField}>
                      <span className={styles.fieldLabel}>Correct status</span>
                      <select
                        className={styles.control}
                        value={correctionStatus}
                        onChange={(event) => setCorrectionStatus(event.target.value)}
                      >
                        {CORRECTION_STATUSES.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </label>
                    <label className={styles.filterField}>
                      <span className={styles.fieldLabel}>Reason</span>
                      <input
                        className={styles.control}
                        value={correctionReason}
                        onChange={(event) => setCorrectionReason(event.target.value)}
                        placeholder="Why should this row change?"
                      />
                    </label>
                    <div className={styles.filterActions}>
                      <button
                        className={styles.clearButton}
                        type="button"
                        onClick={() => setCorrectionFor(null)}
                      >
                        Cancel
                      </button>
                      <button className={styles.applyButton} type="submit" disabled={saving}>
                        Send for approval
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {owns && (
                <section className={`card white ${styles.dailyPanel}`}>
                  <h3 className={styles.panelTitle}>My attendance corrections</h3>
                  <ErrorBanner message={correctionsError} />
                  {asArray(corrections).length ? (
                    <div className={styles.historyList}>
                      {asArray(corrections).map((request) => (
                        <div key={request.request_id} className={styles.historyItem}>
                          <span>Request #{request.request_id} · {request.reason}</span>
                          <Pill tone={request.status === "approved" ? "ok" : request.status === "rejected" ? "warn" : "mute"}>
                            {request.status}
                          </Pill>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty description="No attendance correction requests yet." />
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </TeacherShell>
    </div>
  );
}
