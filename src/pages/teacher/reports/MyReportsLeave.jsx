import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Eye,
  Filter,
  Hourglass,
  Printer,
  RotateCcw,
  UserRound,
  XCircle,
} from "lucide-react";
import TeacherShell from "../../../components/layout/TeacherShell";
import { useApi } from "../../../hooks/useApi";
import { useAuth } from "../../../context/AuthContext";
import * as reportsApi from "../../../api/reports";
import { useToast } from "../../../context/ToastContext";
import {
  EmptyReport,
  ErrorState,
  ExportMenu,
  Kpi,
  Pagination,
  ReportPage,
  ReportSkeleton,
  StatusBadge,
} from "./MyReportUI";
import { dateShort, exportCsv, exportPdf, printPdf } from "./reportUtils";
import ReportDrawer from "./ReportDrawer";
import styles from "./MyReports.module.css";

const STATUS_OPTIONS = ["Pending", "Approved", "Rejected"];
const PAGE_SIZE = 8;

function currentYear() {
  return new Date().getFullYear();
}

export default function MyReportsLeave() {
  const showToast = useToast();
  const { schoolName } = useAuth();
  const initialFilters = { leave_type: "", status: "", year: String(currentYear()) };
  const [draft, setDraft] = useState(initialFilters);
  const [applied, setApplied] = useState(initialFilters);
  const [query, setQuery] = useState(() => ({ year: String(currentYear()) }));
  const [knownTypes, setKnownTypes] = useState([]);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);

  const { data, loading, error } = useApi(
    () => reportsApi.myReportLeave(query),
    [query],
    { clearOnError: true },
  );

  const view = data && typeof data === "object" ? data : {};
  const history = useMemo(
    () => (Array.isArray(view.history) ? view.history : []),
    [view.history],
  );
  const identity = {
    name: view.name,
    employee_id: view.employee_id,
    designation: view.designation,
    department: view.department,
  };

  useEffect(() => {
    const types = history.map((item) => item.leave_type).filter(Boolean);
    if (!types.length) return;
    setKnownTypes((prev) => {
      const merged = new Set([...prev, ...types]);
      return Array.from(merged).sort();
    });
  }, [history]);

  useEffect(() => {
    setPage(1);
  }, [query]);

  const pageCount = Math.max(1, Math.ceil(history.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = history.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const record = selected || {};
  const closeDrawer = () => setSelected(null);
  const openRecord = (row) => setSelected(row);

  const activeYear = applied.year || "all";
  const activeType = applied.leave_type || "All Leave Types";
  const activeStatus = applied.status || "All Statuses";

  const exportRows = history.map((item) => ({
    type: item.leave_type || "—",
    from: dateShort(item.from_date),
    to: dateShort(item.to_date),
    days: item.days,
    applied: dateShort(item.applied_on),
    status: item.status,
  }));

  const meta = [
    { label: "Teacher", value: identity.name || "—" },
    { label: "Employee ID", value: identity.employee_id || "—" },
    { label: "Year", value: activeYear },
    { label: "Leave type", value: activeType },
    { label: "Status", value: activeStatus },
  ];
  const sections = [
    {
      heading: "Leave history",
      columns: [
        { key: "type", label: "Leave type" },
        { key: "from", label: "From" },
        { key: "to", label: "To" },
        { key: "days", label: "Days" },
        { key: "applied", label: "Applied on" },
        { key: "status", label: "Status" },
      ],
      rows: exportRows,
    },
  ];

  const handlePdf = async () => {
    if (!exportRows.length) {
      showToast("No leave records to export for the selected filters.");
      return;
    }
    try {
      await exportPdf({
        filename: `leave-report-${activeYear}.pdf`,
        title: "My Leave Report",
        subtitle: `Year ${activeYear}`,
        schoolName,
        meta,
        sections,
      });
      showToast("Leave report PDF downloaded.");
    } catch {
      showToast("Could not export the PDF. Please try again.");
    }
  };

  const handleExcel = () => {
    if (!exportRows.length) {
      showToast("No leave records to export for the selected filters.");
      return;
    }
    exportCsv(
      `leave-report-${activeYear}.csv`,
      [
        { key: "type", label: "Leave Type" },
        { key: "from", label: "From Date" },
        { key: "to", label: "To Date" },
        { key: "days", label: "Days" },
        { key: "applied", label: "Applied Date" },
        { key: "status", label: "Status" },
      ],
      exportRows,
    );
    showToast("Leave report Excel (CSV) downloaded.");
  };

  const handlePrint = async () => {
    if (!exportRows.length) {
      showToast("No leave records to print for the selected filters.");
      return;
    }
    try {
      await printPdf({ title: "My Leave Report", subtitle: `Year ${activeYear}`, schoolName, meta, sections });
    } catch {
      showToast("Could not open the print window.");
    }
  };

  const exportBlocked = Boolean(loading || error);

  const applyFilters = () => {
    const next = {};
    if (draft.year) next.year = draft.year;
    if (draft.leave_type) next.leave_type = draft.leave_type;
    if (draft.status) next.status = draft.status;
    setApplied(draft);
    setQuery(next);
  };

  const resetFilters = () => {
    const fresh = { leave_type: "", status: "", year: String(currentYear()) };
    setDraft(fresh);
    setApplied(fresh);
    setQuery({ year: fresh.year });
  };

  return (
    <TeacherShell>
      <ReportPage
        title="My Leave Report"
        subtitle="View your leave allocation, usage and leave history."
        icon={ClipboardList}
        actions={<ExportMenu onPdf={handlePdf} onExcel={handleExcel} onPrint={handlePrint} disabled={exportBlocked} />}
      >
        {loading && <ReportSkeleton kpis={6} />}

        {!loading && error && <ErrorState message={error} />}

        <div className={styles.toolbar}>
              <Kpi
                icon={CalendarDays}
                label="Total Leave Allocation"
                value={view.total_allocation != null ? `${view.total_allocation} Days` : "—"}
                meta={view.total_allocation != null ? "Allocated" : "Not configured by the school"}
                tone="blue"
                accent="blue"
              />
              <Kpi
                icon={CalendarDays}
                label="Used Leave"
                value={`${view.used_leave_days ?? 0} Days`}
                tone="red"
                accent="red"
              />
              <Kpi
                icon={CalendarDays}
                label="Remaining Leave"
                value={view.remaining_leave != null ? `${view.remaining_leave} Days` : "—"}
                meta={view.remaining_leave != null ? "Available" : "Not tracked"}
                tone="green"
                accent="green"
              />
              <Kpi icon={Hourglass} label="Pending Requests" value={view.pending_requests ?? 0} tone="amber" accent="amber" />
              <Kpi icon={CheckCircle2} label="Approved Requests" value={view.approved_requests ?? 0} tone="green" accent="teal" />
              <Kpi icon={XCircle} label="Rejected Requests" value={view.rejected_requests ?? 0} tone="red" accent="red" />
            </div>

            <div className={styles.toolbar}>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="lv-type">Leave Type</label>
                <div className={styles.selectWrap}>
                  <ClipboardList className={styles.selectIcon} size={15} />
                  <select
                    id="lv-type"
                    className={styles.select}
                    value={draft.leave_type}
                    onChange={(event) => setDraft((prev) => ({ ...prev, leave_type: event.target.value }))}
                  >
                    <option value="">All Leave Types</option>
                    {knownTypes.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                  <ChevronDown className={styles.selectChevron} size={15} />
                </div>
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="lv-status">Status</label>
                <div className={styles.selectWrap}>
                  <Filter className={styles.selectIcon} size={15} />
                  <select
                    id="lv-status"
                    className={styles.select}
                    value={draft.status}
                    onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
                  >
                    <option value="">All Statuses</option>
                    {STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                  <ChevronDown className={styles.selectChevron} size={15} />
                </div>
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="lv-year">Year</label>
                <div className={styles.selectWrap}>
                  <CalendarDays className={styles.selectIcon} size={15} />
                  <select
                    id="lv-year"
                    className={styles.select}
                    value={draft.year}
                    onChange={(event) => setDraft((prev) => ({ ...prev, year: event.target.value }))}
                  >
                    <option value="">All Years</option>
                    {[0, 1, 2, 3, 4].map((offset) => {
                      const year = currentYear() - offset;
                      return <option key={year} value={String(year)}>{year}</option>;
                    })}
                  </select>
                  <ChevronDown className={styles.selectChevron} size={15} />
                </div>
              </div>

              <div className={styles.toolbarActions}>
                <button type="button" className={styles.btn} onClick={resetFilters}>
                  <RotateCcw size={15} /> Reset Filters
                </button>
                <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={applyFilters}>
                  <Filter size={15} /> Apply Filters
                </button>
              </div>
            </div>

            {!loading && !error && (
              <>
                <div className={`${styles.kpiGrid} ${styles.kpiGrid6}`}>
                  <Kpi
                    icon={CalendarDays}
                    label="Total Leave Allocation"
                    value={view.total_allocation != null ? `${view.total_allocation} Days` : "—"}
                    meta={view.total_allocation != null ? "Allocated" : "Not configured by the school"}
                    tone="blue"
                    accent="blue"
                  />
                  <Kpi
                    icon={CalendarDays}
                    label="Used Leave"
                    value={`${view.used_leave_days ?? 0} Days`}
                    tone="red"
                    accent="red"
                  />
                  <Kpi
                    icon={CalendarDays}
                    label="Remaining Leave"
                    value={view.remaining_leave != null ? `${view.remaining_leave} Days` : "—"}
                    meta={view.remaining_leave != null ? "Available" : "Not tracked"}
                    tone="green"
                    accent="green"
                  />
                  <Kpi icon={Hourglass} label="Pending Requests" value={view.pending_requests ?? 0} tone="amber" accent="amber" />
                  <Kpi icon={CheckCircle2} label="Approved Requests" value={view.approved_requests ?? 0} tone="green" accent="teal" />
                  <Kpi icon={XCircle} label="Rejected Requests" value={view.rejected_requests ?? 0} tone="red" accent="red" />
                </div>

                <section className={styles.tableCard}>
                  <header className={styles.tableHead}>
                    <div className={styles.tableHeadMain}>
                      <span className={styles.panelIcon}>
                        <ClipboardList size={16} />
                      </span>
                      <div>
                        <h2 className={styles.tableTitle}>Leave History</h2>
                        <p className={styles.tableSub}>A record of your leave applications and their current status.</p>
                      </div>
                    </div>
                  </header>

                  {history.length === 0 ? (
                    <EmptyReport
                      icon={ClipboardList}
                      title="No leave records"
                      description="There are no leave applications for the selected filters."
                    />
                  ) : (
                    <>
                      <div className={styles.tableScroll}>
                        <table className={styles.table}>
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Leave Type</th>
                              <th>From Date</th>
                              <th>To Date</th>
                              <th>Days</th>
                              <th>Applied Date</th>
                              <th>Status</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pageRows.map((item, index) => (
                              <tr
                                key={item.leave_id}
                                className={styles.rowClick}
                                onClick={() => openRecord(item)}
                              >
                                <td className={styles.cellMuted}>{(currentPage - 1) * PAGE_SIZE + index + 1}</td>
                                <td className={styles.cellStrong}>{item.leave_type || "—"}</td>
                                <td>{dateShort(item.from_date)}</td>
                                <td>{dateShort(item.to_date)}</td>
                                <td>{item.days}</td>
                                <td className={styles.cellMuted}>{dateShort(item.applied_on)}</td>
                                <td><StatusBadge status={item.status} /></td>
                                <td>
                                  <button
                                    type="button"
                                    className={styles.btnIcon}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      openRecord(item);
                                    }}
                                    aria-label="View leave details"
                                  >
                                    <Eye size={14} />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <Pagination
                        page={currentPage}
                        pageCount={pageCount}
                        total={history.length}
                        pageSize={PAGE_SIZE}
                        onPage={setPage}
                      />
                    </>
                  )}
                </section>
              </>
            )}
      </ReportPage>

      <ReportDrawer
        open={Boolean(selected)}
        onClose={closeDrawer}
        title="Leave Request Details"
        subtitle="Your personal leave application and its review status."
        icon={ClipboardList}
        actions={
          <button
            type="button"
            className={styles.btn}
            onClick={() =>
              printPdf({
                title: "Leave Request Details",
                subtitle: record.leave_type || "Leave",
                schoolName,
                meta: [
                  { label: "Teacher", value: identity.name || "—" },
                  { label: "Employee ID", value: identity.employee_id || "—" },
                  { label: "Status", value: record.status },
                ],
                sections: [
                  {
                    heading: "Leave details",
                    columns: [
                      { key: "field", label: "Field" },
                      { key: "value", label: "Value" },
                    ],
                    rows: [
                      { field: "Leave type", value: record.leave_type || "—" },
                      { field: "From", value: dateShort(record.from_date) },
                      { field: "To", value: dateShort(record.to_date) },
                      { field: "Days", value: record.days },
                      { field: "Applied on", value: dateShort(record.applied_on) },
                      { field: "Status", value: record.status },
                      { field: "Reason", value: record.reason || "—" },
                      { field: "Review remark", value: record.review_remark || "—" },
                    ],
                  },
                ],
              }).catch(() => showToast("Could not open the print window."))
            }
          >
            <Printer size={15} /> Print Report
          </button>
        }
      >
        <div className={styles.drawerIdentity}>
          <span className={styles.drawerIdentityIcon}>
            <UserRound size={18} />
          </span>
          <div>
            <div className={styles.drawerIdentityName}>{identity.name || "—"}</div>
            <div className={styles.drawerIdentityMeta}>
              Employee ID: {identity.employee_id || "—"}
              {identity.designation ? `  ·  ${identity.designation}` : ""}
              {identity.department ? `  ·  ${identity.department}` : ""}
            </div>
          </div>
        </div>

        <div className={styles.drawerMetaGrid}>
          <div className={styles.drawerMetaItem}>
            <ClipboardList size={16} style={{ color: "#3b82c4" }} />
            <div>
              <div className={styles.drawerMetaLabel}>Leave Type</div>
              <div className={styles.drawerMetaValue}>{record.leave_type || "—"}</div>
            </div>
          </div>
          <div className={styles.drawerMetaItem}>
            <CalendarDays size={16} style={{ color: "#3b82c4" }} />
            <div>
              <div className={styles.drawerMetaLabel}>Period</div>
              <div className={styles.drawerMetaValue}>
                {dateShort(record.from_date)} – {dateShort(record.to_date)}
              </div>
            </div>
          </div>
          <div className={styles.drawerMetaItem}>
            <Clock size={16} style={{ color: "#3b82c4" }} />
            <div>
              <div className={styles.drawerMetaLabel}>Days</div>
              <div className={styles.drawerMetaValue}>{record.days ?? "—"}</div>
            </div>
          </div>
        </div>

        <div className={styles.payslipList}>
          <div className={styles.payslipRow}>
            <span className={styles.payslipRowLabel}>Applied On</span>
            <span className={styles.payslipRowValue}>{dateShort(record.applied_on)}</span>
          </div>
          <div className={styles.payslipRow}>
            <span className={styles.payslipRowLabel}>Status</span>
            <span className={styles.payslipRowValue}><StatusBadge status={record.status} /></span>
          </div>
          <div className={styles.payslipRow}>
            <span className={styles.payslipRowLabel}>Reason</span>
            <span className={styles.payslipRowValue}>{record.reason || "—"}</span>
          </div>
          <div className={styles.payslipRow}>
            <span className={styles.payslipRowLabel}>Review Remark</span>
            <span className={styles.payslipRowValue}>{record.review_remark || "—"}</span>
          </div>
        </div>

        <p className={styles.notice}>
          Leave balances are managed by the school&apos;s leave policy. This report shows your application history
          and its authoritative review status.
        </p>
      </ReportDrawer>
    </TeacherShell>
  );
}
