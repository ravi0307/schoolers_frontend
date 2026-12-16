import { useEffect, useMemo, useState } from "react";
import {
  CalendarCheck2,
  Check,
  CheckCircle2,
  ClipboardList,
  History,
  Info,
  RefreshCw,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import PageHeader from "../../components/ui/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import * as attendanceApi from "../../api/attendance";
import { apiErrorMessage, resolveMediaUrl } from "../../api/client";
import { Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import {
  asArray,
  attendancePercentage,
  classLabel,
  formatDate,
  formatDateTime,
  monthBounds,
  monthTitle,
  previousMonths,
  todayIso,
} from "../../utils/teacherPortal";
import styles from "./AdminAttendance.module.css";

const STATUS_FILTERS = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "", label: "All requests" },
];

export default function AdminAttendance() {
  const { user } = useAuth();
  const toast = useToast();
  const canDecide = ["admin", "subadmin"].includes(user?.role);

  const [classId, setClassId] = useState("");
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [correctionStatus, setCorrectionStatus] = useState("pending");
  const [decisionNotes, setDecisionNotes] = useState({});
  const [decidingId, setDecidingId] = useState(null);
  const [failedPhotos, setFailedPhotos] = useState(() => new Set());

  const monthOptions = useMemo(
    () => previousMonths(todayIso().slice(0, 7), 6).reverse(),
    []
  );

  const {
    data: classes,
    error: classesError,
    refetch: refetchClasses,
  } = useApi(() => academicsApi.listClasses(), []);
  const {
    data: range,
    loading: rangeLoading,
    error: rangeError,
    refetch: refetchRange,
  } = useApi(
    () => {
      // Recompute on every run so a refresh after midnight includes today's
      // attendance instead of reusing a stale memoized cutoff.
      const { dateFrom, dateTo } = monthBounds(month);
      return classId
        ? attendanceApi.classAttendanceRange(classId, dateFrom, dateTo)
        : Promise.resolve(null);
    },
    [classId, month],
    { clearOnChange: true, clearOnError: true }
  );
  const {
    data: corrections,
    loading: correctionsLoading,
    error: correctionsError,
    refetch: refetchCorrections,
  } = useApi(
    () => attendanceApi.attendanceCorrections(correctionStatus || undefined),
    [correctionStatus],
    { clearOnChange: true, clearOnError: true }
  );

  useEffect(() => {
    if (!classId && asArray(classes).length) {
      setClassId(String(asArray(classes)[0].class_id ?? asArray(classes)[0].id));
    }
  }, [classes, classId]);

  const rangeStudents = useMemo(() => asArray(range?.students), [range?.students]);

  useEffect(() => {
    setFailedPhotos(new Set());
  }, [rangeStudents]);

  function markPhotoFailed(studentId) {
    setFailedPhotos((prev) => {
      if (prev.has(studentId)) return prev;
      const next = new Set(prev);
      next.add(studentId);
      return next;
    });
  }

  const summary = useMemo(() => ({
    students: rangeStudents.length,
    present: Number(range?.present) || 0,
    absent: Number(range?.absent) || 0,
    marked: Number(range?.marked_days) || 0,
    unmarked: rangeStudents.reduce((total, row) => total + (Number(row.unmarked_days) || 0), 0),
    percentage: attendancePercentage(range),
  }), [range, rangeStudents]);

  const correctionPager = usePagination(asArray(corrections), 10);

  async function decide(request, approve) {
    if (!canDecide) {
      toast("You do not have approval permission for attendance corrections");
      return;
    }
    setDecidingId(request.request_id);
    try {
      const note = (decisionNotes[request.request_id] || "").trim();
      await attendanceApi.decideAttendanceCorrection(request.request_id, {
        approve,
        decisionNote: note || null,
      });
      toast(`Correction request ${approve ? "approved" : "rejected"}`);
      setDecisionNotes((prev) => ({ ...prev, [request.request_id]: "" }));
      refetchCorrections();
      refetchRange();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setDecidingId(null);
    }
  }

  function refresh() {
    refetchClasses();
    refetchRange();
    refetchCorrections();
  }

  return (
    <div className={styles.scope}>
      <AdminShell>
        <div className={styles.page}>
          <PageHeader
            className={styles.pageHeader}
            icon={<CalendarCheck2 size={26} aria-hidden="true" />}
            title="Attendance & Corrections"
            subtitle="School-wide attendance overview and the correction approval queue."
            badge={canDecide ? "Admin · can approve" : "Read-only"}
            action={
              <button className={styles.headerButton} type="button" onClick={refresh}>
                <RefreshCw size={15} aria-hidden="true" /> Refresh
              </button>
            }
          />

          <ErrorBanner message={classesError} />
          {classesError && (
            <button className={styles.textButton} type="button" onClick={refetchClasses}>
              Retry classes
            </button>
          )}

          <section className={`card white ${styles.filterPanel}`}>
            <div className={styles.filterGrid}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Class</span>
                <select
                  className={styles.control}
                  value={classId}
                  onChange={(event) => setClassId(event.target.value)}
                >
                  {asArray(classes).map((item) => (
                    <option key={item.class_id ?? item.id} value={String(item.class_id ?? item.id)}>
                      {classLabel(item.class_id ?? item.id, classes)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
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
              <div className={styles.notice} role="note">
                <Info size={16} aria-hidden="true" />
                <span>
                  Attendance is read-only here. Class Teachers mark and submit sheets;
                  this screen only reviews and decides correction requests.
                </span>
              </div>
            </div>
          </section>

          {!asArray(classes).length && !classesError ? (
            <Empty title="No classes yet" description="Create a class before reviewing attendance." />
          ) : (
            <>
              <div className={styles.summaryGrid} aria-label="School attendance summary">
                <div className={`${styles.summaryCard} ${styles.toneBlue}`}>
                  <span className={styles.summaryIcon}><ClipboardList size={20} aria-hidden="true" /></span>
                  <span className={styles.summaryCopy}>
                    <span className={styles.summaryValue}>{summary.students}</span>
                    <span className={styles.summaryLabel}>Students</span>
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

              <section className={`card white ${styles.panel}`}>
                <div className={styles.panelHead}>
                  <div>
                    <h3 className={styles.panelTitle}>
                      Monthly Attendance – {classLabel(classId, classes)}
                    </h3>
                    <p className={styles.panelSub}>{monthTitle(month)} · {summary.marked} marked days</p>
                  </div>
                  <Pill tone="mute">Read-only</Pill>
                </div>
                <ErrorBanner message={rangeError} />
                {rangeLoading ? (
                  <Spinner label="Loading attendance..." />
                ) : rangeStudents.length ? (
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
                        </tr>
                      </thead>
                      <tbody>
                        {rangeStudents.map((row, index) => (
                          <tr key={row.student_id}>
                            <td>{index + 1}</td>
                            <td>
                              <span className={styles.studentCell}>
                                <span className={styles.face} aria-hidden="true">
                                  {row.photo_url && !failedPhotos.has(row.student_id) ? (
                                    <img
                                      src={resolveMediaUrl(row.photo_url)}
                                      alt=""
                                      loading="lazy"
                                      decoding="async"
                                      className={styles.faceImg}
                                      onError={() => markPhotoFailed(row.student_id)}
                                    />
                                  ) : (
                                    (row.student_name || "?")[0]
                                  )}
                                </span>
                                <span>
                                  <b>{row.student_name}</b>
                                  <small className={styles.subText}>
                                    {row.roll_number ? `Roll ${row.roll_number}` : "No roll number"}
                                  </small>
                                </span>
                              </span>
                            </td>
                            <td>{row.admission_no || "—"}</td>
                            <td>{row.present}</td>
                            <td>{row.absent}</td>
                            <td>{row.unmarked_days}</td>
                            <td><span className={styles.rate}>{row.percentage}%</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty
                    title="No attendance records yet"
                    description="No attendance has been recorded for this class and month."
                  />
                )}
              </section>

              <section className={`card white ${styles.panel}`}>
                <div className={styles.panelHead}>
                  <div>
                    <h3 className={styles.panelTitle}>
                      <History size={16} aria-hidden="true" /> Correction requests
                    </h3>
                    <p className={styles.panelSub}>
                      {canDecide
                        ? "Approvals update the locked mark and notify the requester."
                        : "Your school role can review requests but not decide them."}
                    </p>
                  </div>
                  <label className={styles.statusFilter}>
                    <span className={styles.fieldLabel}>Status</span>
                    <select
                      className={styles.control}
                      value={correctionStatus}
                      onChange={(event) => setCorrectionStatus(event.target.value)}
                    >
                      {STATUS_FILTERS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <ErrorBanner message={correctionsError} />
                {correctionsLoading ? (
                  <Spinner label="Loading correction requests..." />
                ) : correctionPager.total ? (
                  <>
                    <div className={styles.queue}>
                      {correctionPager.pageItems.map((request) => (
                        <div key={request.request_id} className={styles.queueRow}>
                          <div className={styles.queueMeta}>
                            <b>Request #{request.request_id}</b>
                            <span>
                              Attendance {formatDate(request.date)} · Student #{request.student_id} · {request.requested_status} · {formatDateTime(request.created_at)}
                            </span>
                            <span className={styles.reason}>{request.reason}</span>
                          </div>
                          <Pill
                            tone={
                              request.status === "approved"
                                ? "ok"
                                : request.status === "rejected"
                                  ? "warn"
                                  : "mute"
                            }
                          >
                            {request.status}
                          </Pill>
                          {canDecide && request.status === "pending" ? (
                            <div className={styles.queueActions}>
                              <input
                                className={styles.noteInput}
                                aria-label={`Decision note for request ${request.request_id}`}
                                placeholder="Optional decision note"
                                value={decisionNotes[request.request_id] || ""}
                                onChange={(event) => setDecisionNotes((prev) => ({
                                  ...prev,
                                  [request.request_id]: event.target.value,
                                }))}
                              />
                              <button
                                className={`${styles.decisionButton} ${styles.approve}`}
                                type="button"
                                disabled={decidingId != null}
                                onClick={() => decide(request, true)}
                              >
                                <Check size={14} aria-hidden="true" /> Approve
                              </button>
                              <button
                                className={`${styles.decisionButton} ${styles.reject}`}
                                type="button"
                                disabled={decidingId != null}
                                onClick={() => decide(request, false)}
                              >
                                <X size={14} aria-hidden="true" /> Reject
                              </button>
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                    <Pagination {...correctionPager} label="requests" />
                  </>
                ) : (
                  <Empty description="No correction requests match this status." />
                )}
              </section>
            </>
          )}
        </div>
      </AdminShell>
    </div>
  );
}
