import { useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner } from "../ui/Primitives";
import DatePicker from "../ui/DatePicker";
import PageHeader from "../ui/PageHeader";
import Tabs from "../ui/Tabs";
import Pagination, { usePagination } from "../ui/Pagination";
import * as reportsApi from "../../api/reports";
import * as academicsApi from "../../api/academics";
import * as leaveApi from "../../api/leave";
import { downloadStaffReport } from "../../utils/staffReportPdf";
import { downloadSalarySlip } from "../../utils/salarySlipPdf";
import {
  DAY_STATUS,
  WEEKDAYS,
  attendanceLabel,
  attendanceRangeLabel,
  currentMonth,
  formatAmount,
  formatDay,
  formatTime,
  hasAttendance,
  isFutureMonth,
  leaveForDate,
  legendCounts,
  monthBounds,
  monthCells,
  monthLabel,
  reportForDownload,
  salaryHistoryRows,
  salaryMonthOptions,
  salaryNote,
  salaryRecordForMonth,
  salaryStatus,
  shiftMonth,
} from "../../utils/myReport";
import styles from "./StaffSelfSummary.module.css";

/**
 * The signed-in employee's own attendance and pay.
 *
 * This is the page a teacher, staff member or pilot opens when they want to
 * know whether they were marked present and what they were paid. It reads the
 * session-scoped /reports/staff/me endpoint, so there is no id to change and
 * no way to see a colleague's figures.
 *
 * The honesty rules are the point of the screen:
 *
 *  - the percentage counts only days somebody marked, never holidays, weekly
 *    offs or blank days;
 *  - a blank day is "Not marked", not an absence;
 *  - a salary with no record is "No record", not zero;
 *  - basic/allowances/deductions are not stored separately, so the table and
 *    the slip show the net amount and say so.
 *
 * The calendar's Sunday weekly off is a stated convention, not backend data:
 * the system has dated holidays but no configurable weekly-off calendar.
 */

const SALARY_MONTHS = 12;
const HISTORY_PAGE_SIZE = 6;
const LEAVE_ROLES = new Set(["teacher", "staff", "pilot"]);

function StatusPill({ status, className = "" }) {
  return (
    <span className={`${styles.pill} ${styles[`pill_${status.tone}`] || ""} ${className}`.trim()}>
      {status.label}
    </span>
  );
}

function Stat({ value, label, tone }) {
  return (
    <div className={styles.stat}>
      <span className={`${styles.statValue} ${tone ? styles[`tone_${tone}`] : ""}`.trim()}>
        {value}
      </span>
      <span className={styles.statLabel}>{label}</span>
    </div>
  );
}

function AttendanceCard({ attendance, scopeLabel, month }) {
  const recorded = hasAttendance(attendance);

  return (
    <section className={styles.card} aria-labelledby="report-attendance-title">
      <div className={styles.cardHead}>
        <div>
          <h2 id="report-attendance-title" className={styles.cardTitle}>
            Attendance
          </h2>
          <p className={styles.cardHint}>{scopeLabel}</p>
        </div>
      </div>

      {!recorded ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>
            {month ? `No days were marked in ${monthLabel(month)}.` : "No attendance has been recorded for you yet."}
          </p>
          <p className={styles.note}>
            That is an absence of records, not a percentage of zero. Holidays, weekly offs and
            days nobody marked are never counted as absences.
          </p>
        </div>
      ) : (
        <>
          <div className={styles.attendanceBody}>
            <div className={styles.metricHero}>
              <span className={styles.metricValue}>{attendanceLabel(attendance)}</span>
              <span className={styles.metricLabel}>Attendance</span>
            </div>
            <div className={styles.statGrid}>
              <Stat value={attendance.present} label="Present" />
              <Stat value={attendance.absent} label="Absent" />
              <Stat value={attendance.on_leave || 0} label="Leave" />
              <Stat value={attendance.half_day || 0} label="Half day" />
              <Stat value={attendance.marked_days} label="Marked" />
            </div>
          </div>
          <p className={styles.note}>
            {attendanceRangeLabel(attendance)} — {scopeLabel}. Only days somebody marked are
            counted, so a day left blank is not an absence.
          </p>
        </>
      )}
    </section>
  );
}

function MonthSalary({ record, month }) {
  const status = salaryStatus(record);
  return (
    <>
      <div className={styles.salaryTop}>
        <div>
          <span className={styles.salaryAmount}>{formatAmount(record.amount)}</span>
          <span className={styles.salaryPeriod}>{monthLabel(month)}</span>
        </div>
        <StatusPill status={status} />
      </div>
      <dl className={styles.detailGrid}>
        <div>
          <dt>Monthly Salary</dt>
          <dd>{formatAmount(record.amount)}</dd>
        </div>
        <div>
          <dt>Paid On</dt>
          <dd>{record.paid_on ? formatDay(record.paid_on) : "Not paid yet"}</dd>
        </div>
        <div className={styles.detailWide}>
          <dt>Remark</dt>
          <dd>{salaryNote(record) || "No remark"}</dd>
        </div>
      </dl>
      <p className={styles.note}>
        Net amount recorded for this month. Basic salary, allowances and deductions are not
        stored separately, so they are not shown.
      </p>
    </>
  );
}

function SalaryCard({ salary, scope, month }) {
  if (scope === "all") {
    const records = salary?.records || [];
    const latest = records.length ? records[records.length - 1] : null;
    return (
      <section className={styles.card} aria-labelledby="report-salary-title">
        <div className={styles.cardHead}>
          <div>
            <h2 id="report-salary-title" className={styles.cardTitle}>
              Salary
            </h2>
            <p className={styles.cardHint}>All time</p>
          </div>
        </div>

        {!latest ? (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>No salary is on record for you.</p>
            <p className={styles.note}>
              That means payroll has no payment row yet. It is not a payment of zero.
            </p>
          </div>
        ) : (
          <>
            <div className={styles.salaryTop}>
              <div>
                <span className={styles.salaryAmount}>{formatAmount(salary.total_paid)}</span>
                <span className={styles.salaryPeriod}>Total paid</span>
              </div>
              <StatusPill status={salaryStatus(latest)} />
            </div>
            <dl className={styles.detailGrid}>
              <div>
                <dt>Months Paid</dt>
                <dd>{salary.months_paid || 0}</dd>
              </div>
              <div>
                <dt>Latest Payment</dt>
                <dd>{monthLabel(latest.month)}</dd>
              </div>
              <div>
                <dt>Paid On</dt>
                <dd>{latest.paid_on ? formatDay(latest.paid_on) : "Not paid yet"}</dd>
              </div>
              <div>
                <dt>Remark</dt>
                <dd>{salaryNote(latest) || "No remark"}</dd>
              </div>
            </dl>
            <p className={styles.note}>
              Every payment on record, oldest to newest, is listed under Salary History. An
              unpaid month within the chosen window is a dash, never a payment of zero.
            </p>
          </>
        )}
      </section>
    );
  }

  const record = salaryRecordForMonth(salary, month);
  const status = salaryStatus(record);

  return (
    <section className={styles.card} aria-labelledby="report-salary-title">
      <div className={styles.cardHead}>
        <div>
          <h2 id="report-salary-title" className={styles.cardTitle}>
            Salary
          </h2>
          <p className={styles.cardHint}>{monthLabel(month)}</p>
        </div>
        <StatusPill status={status} />
      </div>

      {!record ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>No salary is on record for {monthLabel(month)}.</p>
          <p className={styles.note}>
            A missing record is not a payment of zero. Ask your administrator if a payment is
            expected for this month.
          </p>
        </div>
      ) : (
        <MonthSalary record={record} month={month} />
      )}
    </section>
  );
}

function DayDetail({ cell, leaves, onClose }) {
  if (!cell) {
    return (
      <div className={styles.dayDetail} aria-live="polite">
        <p className={styles.note}>Select a date to see its attendance details.</p>
      </div>
    );
  }

  const status = DAY_STATUS[cell.key];
  const record = cell.record;
  const leave = leaveForDate(leaves, cell.date);

  return (
    <div className={styles.dayDetail} aria-live="polite">
      <div className={styles.dayDetailHead}>
        <div>
          <span className={styles.dayDetailDate}>{formatDay(cell.date)}</span>
          <span className={styles.dayDetailWeekday}>{WEEKDAYS[cell.weekday]}</span>
        </div>
        <div className={styles.dayDetailActions}>
          <StatusPill status={{ label: status.label, tone: cell.key }} />
          <button
            type="button"
            className={styles.closeDay}
            onClick={onClose}
            aria-label="Close day details"
          >
            ×
          </button>
        </div>
      </div>

      {record ? (
        <dl className={styles.detailGrid}>
          <div>
            <dt>Check in</dt>
            <dd>{formatTime(record.check_in) || "—"}</dd>
          </div>
          <div>
            <dt>Check out</dt>
            <dd>{formatTime(record.check_out) || "—"}</dd>
          </div>
          <div className={styles.detailWide}>
            <dt>Remarks</dt>
            <dd>{record.remarks ? record.remarks : "No remark"}</dd>
          </div>
        </dl>
      ) : null}

      {cell.key === "holiday" && cell.holiday ? (
        <p className={styles.callout}>
          <strong>Holiday:</strong> {cell.holiday.occasion}
          {cell.holiday.description ? ` — ${cell.holiday.description}` : ""}
        </p>
      ) : null}

      {cell.key === "weeklyOff" ? (
        <p className={styles.callout}>
          <strong>Weekly off:</strong> Sundays are shown as weekly off. The school has no
          configurable weekly-off calendar, so this is the convention used here. It is not an
          absence.
        </p>
      ) : null}

      {cell.key === "unmarked" ? (
        <p className={styles.callout}>
          <strong>Not marked:</strong> no attendance was recorded for this day. That is an
          absence of records, not an absence from duty.
        </p>
      ) : null}

      {leave ? (
        <div className={styles.leaveBox}>
          <strong>{leave.leave_type || "Leave"}</strong> · {leave.status}
          <span className={styles.leaveDates}>
            {formatDay(leave.from_date)} – {formatDay(leave.to_date)}
          </span>
          {leave.reason ? <p className={styles.leaveReason}>{leave.reason}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function CalendarPanel({
  cells,
  calendarMonth,
  selectedDate,
  onSelect,
  onMove,
  leaves,
  holidayError,
}) {
  const selectedCell = cells.find((cell) => cell?.date === selectedDate) || null;
  const legend = legendCounts(cells);

  return (
    <div className={styles.calendarLayout}>
      <section
        className={styles.card}
        role="tabpanel"
        id="panel-calendar"
        aria-labelledby="tab-calendar"
      >
        <div className={styles.calendarHead}>
          <div>
            <h2 className={styles.cardTitle}>Attendance Calendar</h2>
            <p className={styles.cardHint}>{monthLabel(calendarMonth)}</p>
          </div>
          <div className={styles.calendarNav}>
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => onMove(-1)}
              aria-label="Previous month"
            >
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => onMove(1)}
              disabled={isFutureMonth(shiftMonth(calendarMonth, 1))}
              aria-label="Next month"
            >
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className={styles.weekdays} aria-hidden="true">
          {WEEKDAYS.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>

        <div className={styles.calendarGrid} role="grid" aria-label={`${monthLabel(calendarMonth)} attendance calendar`}>
          {cells.map((cell, index) =>
            cell ? (
              <button
                key={cell.date}
                type="button"
                role="gridcell"
                className={`${styles.day} ${styles[`day_${cell.key}`]} ${
                  selectedDate === cell.date ? styles.daySelected : ""
                }`.trim()}
                onClick={() => onSelect(cell.date)}
                aria-pressed={selectedDate === cell.date}
                aria-label={`${formatDay(cell.date)}: ${DAY_STATUS[cell.key].label}`}
              >
                <span className={styles.dayNumber}>{cell.day}</span>
                <span className={styles.dayDot} aria-hidden="true" />
              </button>
            ) : (
              <span key={`blank-${index}`} className={styles.dayBlank} aria-hidden="true" />
            )
          )}
        </div>

        {holidayError ? (
          <p className={styles.note}>
            Holidays could not be loaded, so this calendar may show a holiday as not marked.
          </p>
        ) : null}

        <DayDetail cell={selectedCell} leaves={leaves} onClose={() => onSelect(null)} />
      </section>

      <aside className={styles.legend} aria-labelledby="report-legend-title">
        <h3 id="report-legend-title" className={styles.legendTitle}>
          Legend
        </h3>
        <p className={styles.cardHint}>{monthLabel(calendarMonth)} totals</p>
        <ul className={styles.legendList}>
          {legend.map((item) => (
            <li key={item.key} className={styles.legendItem}>
              <span className={`${styles.legendDot} ${styles[`dot_${item.tone}`]}`.trim()} aria-hidden="true" />
              <span className={styles.legendLabel}>{item.label}</span>
              <span className={styles.legendCount}>{item.count}</span>
            </li>
          ))}
        </ul>
        <p className={styles.note}>
          Marked days are the only ones counted toward attendance. Holiday, Weekly Off and Not
          Marked are calendar states, never absences.
        </p>
      </aside>
    </div>
  );
}

function SalaryHistoryPanel({ salary, scope, onDownload }) {
  const rows = useMemo(() => salaryHistoryRows(salary), [salary]);
  const monthOptions = useMemo(() => salaryMonthOptions(salary), [salary]);
  const [monthFilter, setMonthFilter] = useState("all");

  // A filter chosen for a previous scope may not exist in the new one (for
  // example, a month that is no longer in the rolling window). Fall back to
  // All months rather than showing a select whose value has no option.
  const activeFilter = monthOptions.some((option) => option.value === monthFilter)
    ? monthFilter
    : "all";

  const filtered = useMemo(
    () => (activeFilter === "all" ? rows : rows.filter((row) => row.month === activeFilter)),
    [rows, activeFilter]
  );
  const pager = usePagination(filtered, HISTORY_PAGE_SIZE);

  return (
    <section
      className={styles.card}
      role="tabpanel"
      id="panel-salary"
      aria-labelledby="tab-salary"
    >
      <div className={styles.historyHead}>
        <div>
          <h2 className={styles.cardTitle}>Salary History</h2>
          <p className={styles.cardHint}>
            {scope === "all"
              ? "Every payment on record"
              : `The ${SALARY_MONTHS} months ending ${
                  salary?.window?.length
                    ? monthLabel(salary.window[salary.window.length - 1])
                    : "—"
                }`}
          </p>
        </div>

        <label className={styles.monthFilter}>
          <span>Filter month</span>
          <select value={activeFilter} onChange={(event) => setMonthFilter(event.target.value)}>
            <option value="all">All months</option>
            {monthOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {rows.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>No salary history is on record for you.</p>
          <p className={styles.note}>
            A dash would be a month with no payment row, never a payment of zero. There are no
            rows to show yet.
          </p>
        </div>
      ) : (
        <>
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col" className={styles.num}>Basic</th>
                  <th scope="col" className={styles.num}>Allowances</th>
                  <th scope="col" className={styles.num}>Deductions</th>
                  <th scope="col" className={styles.num}>Net Salary</th>
                  <th scope="col">Status</th>
                  <th scope="col">Paid On</th>
                  <th scope="col">Remarks</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {pager.pageItems.map((row) => (
                  <tr key={row.month}>
                    <th scope="row">{monthLabel(row.month)}</th>
                    <td className={styles.num} title="Not recorded separately">
                      <span className={styles.dash}>—</span>
                    </td>
                    <td className={styles.num} title="Not recorded separately">
                      <span className={styles.dash}>—</span>
                    </td>
                    <td className={styles.num} title="Not recorded separately">
                      <span className={styles.dash}>—</span>
                    </td>
                    <td className={styles.num}>
                      {row.record ? formatAmount(row.record.amount) : <span className={styles.dash}>—</span>}
                    </td>
                    <td>
                      <StatusPill status={row.status} />
                    </td>
                    <td>
                      {row.record?.paid_on ? formatDay(row.record.paid_on) : <span className={styles.dash}>—</span>}
                    </td>
                    <td className={styles.remarks}>
                      {row.record ? salaryNote(row.record) || <span className={styles.dash}>—</span> : ""}
                    </td>
                    <td>
                      {row.record ? (
                        <button
                          type="button"
                          className={styles.slipButton}
                          onClick={() => onDownload(row)}
                          aria-label={`Download salary slip for ${monthLabel(row.month)}`}
                        >
                          <Download size={14} aria-hidden="true" />
                          Slip
                        </button>
                      ) : (
                        <span className={styles.dash}>—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination
            page={pager.page}
            setPage={pager.setPage}
            pageCount={pager.pageCount}
            total={pager.total}
            start={pager.start}
            end={pager.end}
            pageSize={HISTORY_PAGE_SIZE}
            label="payments"
          />

          <p className={styles.note}>
            Only the net amount is stored for each payment. Basic salary, allowances and
            deductions are not recorded separately, so they remain dashes rather than invented
            splits. A month with no payment is a dash, never a payment of zero.
          </p>
        </>
      )}
    </section>
  );
}

export default function StaffSelfSummary() {
  const { user } = useAuth();
  const toast = useToast();
  const role = user?.role || "";

  // "month" is the default because the reference screen opens on the current
  // month. "all" is the explicit cumulative view, not the absence of a choice.
  const [scope, setScope] = useState("month");
  const [month, setMonth] = useState(currentMonth());
  const [calendarMonth, setCalendarMonth] = useState(currentMonth());
  const [tab, setTab] = useState("calendar");
  const [selectedDate, setSelectedDate] = useState(null);

  const { data, loading, error, refetch } = useApi(
    () =>
      reportsApi.myStaffSummary({
        attendanceMonth: scope === "month" ? month : "",
        salaryEnd: scope === "month" ? month : null,
        months: SALARY_MONTHS,
        salaryAll: scope === "all",
      }),
    [scope, month]
  );

  const { data: holidays, error: holidayError } = useApi(() => {
    const bounds = monthBounds(calendarMonth);
    if (!bounds) return Promise.resolve([]);
    return academicsApi.listHolidays({ start_date: bounds.start, end_date: bounds.end });
  }, [calendarMonth]);

  const canReadLeave = LEAVE_ROLES.has(role);
  const { data: leaves } = useApi(
    () => (canReadLeave ? leaveApi.listMine() : Promise.resolve([])),
    [canReadLeave]
  );

  const cells = useMemo(
    () =>
      monthCells(calendarMonth, {
        days: data?.attendance?.days || [],
        holidays: holidays || [],
      }),
    [calendarMonth, data, holidays]
  );

  // A staff-linked role the server cannot match to a staff row answers 403 with
  // this detail. That is an absence of a register, not a failed load, so it is
  // shown as nothing rather than as an error. The page already skips the mount
  // when the account has no linked person; this guards a stale cached session.
  const notLinked = /isn't linked to a staff record/.test(error || "");
  if (notLinked) return null;

  function chooseMonth(value) {
    if (!value) return;
    setMonth(value);
    setScope("month");
    setCalendarMonth(value);
    setSelectedDate(null);
  }

  function chooseAllTime() {
    setScope("all");
    setSelectedDate(null);
  }

  function moveCalendar(delta) {
    const next = shiftMonth(calendarMonth, delta);
    if (!next || isFutureMonth(next)) return;
    setCalendarMonth(next);
    // In the monthly view the calendar *is* the filter, so moving it is the
    // same action as choosing a month. All time keeps its cumulative stats.
    if (scope === "month") setMonth(next);
    setSelectedDate(null);
  }

  function downloadReport() {
    if (!data) return;
    try {
      downloadStaffReport(reportForDownload(data, { scope, month }), undefined, {
        schoolName: user?.schoolName,
        schoolLogoUrl: user?.schoolLogoUrl,
      });
      toast(
        scope === "all"
          ? "All-time report downloaded"
          : `Report downloaded for ${monthLabel(month)}`
      );
    } catch {
      toast("Could not generate the report. Please try again.");
    }
  }

  function downloadSlip(row) {
    if (!row?.record) return;
    try {
      downloadSalarySlip(row.record, data?.staff, undefined, {
        schoolName: user?.schoolName,
      });
      toast(`Salary slip downloaded for ${monthLabel(row.month)}`);
    } catch {
      toast("Could not generate the salary slip. Please try again.");
    }
  }

  const ready = Boolean(data) && !loading;
  const scopeLabel = scope === "all" ? "All time" : monthLabel(month);

  return (
    <main className={styles.page}>
      <PageHeader
        title="My Report"
        subtitle="Your attendance and salary details."
        action={
          <button
            type="button"
            className={styles.downloadButton}
            onClick={downloadReport}
            disabled={!data || loading}
          >
            <Download size={16} aria-hidden="true" />
            Download Report
          </button>
        }
      />

      <section className={styles.filters} aria-label="Report filters">
        <div className={styles.filterField}>
          <label htmlFor="report-month">Month</label>
          <DatePicker
            id="report-month"
            type="month"
            className={styles.monthInput}
            value={month}
            max={currentMonth()}
            onChange={(event) => chooseMonth(event.target.value)}
          />
        </div>

        <div className={styles.scopeGroup} role="group" aria-label="Report period">
          <button
            type="button"
            className={styles.scopeButton}
            aria-pressed={scope === "month"}
            onClick={() => chooseMonth(month || currentMonth())}
          >
            Selected month
          </button>
          <button
            type="button"
            className={styles.scopeButton}
            aria-pressed={scope === "all"}
            onClick={chooseAllTime}
          >
            All time
          </button>
        </div>

        <span className={styles.scopeHint} aria-live="polite">
          Showing {scopeLabel}
        </span>

        <button
          type="button"
          className={styles.refreshButton}
          onClick={refetch}
          disabled={loading}
          aria-label="Refresh report"
        >
          <RefreshCw size={15} aria-hidden="true" />
          Refresh
        </button>
      </section>

      <ErrorBanner message={error} />

      {!ready ? (
        loading ? (
          <div className={styles.loading}>
            <Spinner label="Loading your report..." />
          </div>
        ) : null
      ) : (
        <>
          <div className={styles.summaryGrid}>
            <AttendanceCard
              attendance={data.attendance}
              scopeLabel={scopeLabel}
              month={scope === "month" ? month : null}
            />
            <SalaryCard salary={data.salary} scope={scope} month={month} />
          </div>

          <div className={styles.tabsWrap}>
            <Tabs
              hidePanel
              variant="pills"
              value={tab}
              onChange={setTab}
              className={styles.tabs}
              tabs={[
                { id: "calendar", label: "Attendance Calendar", icon: CalendarDays },
                { id: "salary", label: "Salary History", icon: Wallet },
              ]}
            />

            {tab === "calendar" ? (
              <CalendarPanel
                cells={cells}
                calendarMonth={calendarMonth}
                selectedDate={selectedDate}
                onSelect={setSelectedDate}
                onMove={moveCalendar}
                leaves={leaves || []}
                holidayError={holidayError}
              />
            ) : (
              <SalaryHistoryPanel
                salary={data.salary}
                scope={scope}
                onDownload={downloadSlip}
              />
            )}
          </div>
        </>
      )}

      {ready ? (
        <p className={styles.footNote}>
          <FileText size={13} aria-hidden="true" />
          Every figure comes from your own attendance register and payroll records. Download
          Report exports exactly the period selected above.
        </p>
      ) : null}
    </main>
  );
}
