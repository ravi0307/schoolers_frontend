import { useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Coins,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Landmark,
  Printer,
  Receipt,
  RotateCcw,
  UserRound,
  Wallet,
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
import {
  dateShort,
  exportCsv,
  exportPdf,
  exportSalaryPayslip,
  inr,
  monthLabel,
  printPdf,
} from "./reportUtils";
import ReportDrawer from "./ReportDrawer";
import styles from "./MyReports.module.css";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const PAGE_SIZE = 8;

function currentYear() {
  return new Date().getFullYear();
}

function valueOrDash(value, formatter) {
  if (value === null || value === undefined) return "—";
  return formatter ? formatter(value) : value;
}

function buildSalaryQuery(monthValue, yearValue) {
  const params = {};
  if (yearValue) params.year = yearValue;
  if (monthValue) params.month = `${yearValue}-${String(Number(monthValue)).padStart(2, "0")}`;
  return params;
}

export default function MyReportsSalary() {
  const showToast = useToast();
  const { schoolName } = useAuth().user || {};
  const [month, setMonth] = useState("");
  const [year, setYear] = useState(String(currentYear()));
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState("breakdown");

  const query = useMemo(() => buildSalaryQuery(month, year), [month, year]);

  const { data, loading, error, refetch } = useApi(
    () => reportsApi.myReportSalaryHistory(query),
    [query],
    { clearOnError: true },
  );

  const view = data && typeof data === "object" ? data : {};
  const history = Array.isArray(view.salary_history) ? view.salary_history : [];
  const latest = view.latest_salary && typeof view.latest_salary === "object" ? view.latest_salary : {};
  const identity = {
    name: view.name,
    employee_id: view.employee_id,
    designation: view.designation,
    department: view.department,
    email: view.email,
  };

  const exportBlocked = Boolean(loading || error);

  const pageCount = Math.max(1, Math.ceil(history.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = history.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const record = selected || {};

  const openRecord = (row) => {
    setSelected(row);
    setTab("breakdown");
  };

  const closeDrawer = () => setSelected(null);

  const downloadSlip = async (row) => {
    try {
      await exportSalaryPayslip({
        record: row,
        staff: identity,
        filename: `payslip-${row.month || "salary"}.pdf`,
        schoolName,
      });
      showToast("Payslip downloaded.");
    } catch {
      showToast("Could not download the payslip. Please try again.");
    }
  };

  const exportRows = history.map((row) => ({
    period: monthLabel(row.month),
    gross: row.gross_salary != null ? inr(row.gross_salary, { decimals: 2 }) : "Not recorded",
    deductions: row.deductions != null ? inr(row.deductions, { decimals: 2 }) : "Not recorded",
    net: inr(row.net_salary ?? row.amount, { decimals: 2 }),
    status: row.status,
  }));

  const filterLabel = month ? `${MONTHS[Number(month) - 1]} ${year}` : `Year ${year}`;
  const meta = [
    { label: "Teacher", value: identity.name || "—" },
    { label: "Employee ID", value: identity.employee_id || "—" },
    { label: "Reporting period", value: filterLabel },
    { label: "Latest net salary", value: inr(latest.net_salary ?? latest.amount, { decimals: 2 }) },
  ];
  const sections = [
    {
      heading: "Salary history",
      columns: [
        { key: "period", label: "Salary period" },
        { key: "gross", label: "Gross salary" },
        { key: "deductions", label: "Deductions" },
        { key: "net", label: "Net salary" },
        { key: "status", label: "Payment status" },
      ],
      rows: exportRows,
    },
  ];

  const exportPdfHistory = async () => {
    if (!exportRows.length) {
      showToast("No salary records to export for the selected period.");
      return;
    }
    try {
      await exportPdf({
        filename: `salary-report-${year}${month ? `-${month}` : ""}.pdf`,
        title: "Salary & Payslip Report",
        subtitle: filterLabel,
        schoolName,
        meta,
        sections,
      });
      showToast("Salary report PDF downloaded.");
    } catch {
      showToast("Could not export the PDF. Please try again.");
    }
  };

  const exportExcelHistory = () => {
    if (!exportRows.length) {
      showToast("No salary records to export for the selected period.");
      return;
    }
    exportCsv(
      `salary-report-${year}${month ? `-${month}` : ""}.csv`,
      [
        { key: "period", label: "Salary Period" },
        { key: "gross", label: "Gross Salary" },
        { key: "deductions", label: "Deductions" },
        { key: "net", label: "Net Salary" },
        { key: "status", label: "Payment Status" },
      ],
      exportRows,
    );
    showToast("Salary report Excel (CSV) downloaded.");
  };

  const printHistory = async () => {
    if (!exportRows.length) {
      showToast("No salary records to print for the selected period.");
      return;
    }
    try {
      await printPdf({ title: "Salary & Payslip Report", subtitle: filterLabel, schoolName, meta, sections });
    } catch {
      showToast("Could not open the print window.");
    }
  };

  const drawerSections = () => {
    const breakdownRows = [];
    const hasBreakdown =
      record.basic_salary != null ||
      record.allowances != null ||
      record.deductions != null ||
      record.gross_salary != null;

    if (hasBreakdown) {
      breakdownRows.push({ group: "Earnings" });
      if (record.basic_salary != null) {
        breakdownRows.push({ component: "Basic Salary", amount: inr(record.basic_salary, { decimals: 2 }) });
      }
      if (record.allowances != null) {
        breakdownRows.push({ component: "Allowances", amount: inr(record.allowances, { decimals: 2 }) });
      }
      if (record.gross_salary != null) {
        breakdownRows.push({ component: "Gross Salary", amount: inr(record.gross_salary, { decimals: 2 }), subtotal: true });
      }
      if (record.deductions != null) {
        breakdownRows.push({ group: "Deductions" });
        breakdownRows.push({ component: "Total Deductions", amount: inr(record.deductions, { decimals: 2 }), subtotal: true });
      }
    }
    breakdownRows.push({
      component: "Net Salary (Payable)",
      amount: inr(record.net_salary ?? record.amount, { decimals: 2 }),
      net: true,
    });

    return (
      <table className={styles.breakdownTable}>
        <thead>
          <tr>
            <th>Component</th>
            <th>Amount (₹)</th>
          </tr>
        </thead>
        <tbody>
          {breakdownRows.map((row, index) => {
            if (row.group === "Earnings") {
              return (
                <tr key={`earnings-${index}`} className={styles.groupEarnings}>
                  <td colSpan={2}>Earnings</td>
                </tr>
              );
            }
            if (row.group === "Deductions") {
              return (
                <tr key={`deductions-${index}`} className={styles.groupDeductions}>
                  <td colSpan={2}>Deductions</td>
                </tr>
              );
            }
            const cls = [row.subtotal ? styles.subtotal : "", row.net ? styles.groupNet : ""]
              .filter(Boolean)
              .join(" ");
            return (
              <tr key={row.component} className={cls}>
                <td>{row.component}</td>
                <td>{row.amount}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  };

  return (
    <TeacherShell>
      <ReportPage
        title="Salary & Payslip Report"
        subtitle="View your salary details, payment history and download payslips."
        icon={Coins}
      >
        {loading && <ReportSkeleton kpis={6} />}

        {!loading && error && <ErrorState message={error} />}

        <div className={styles.toolbar}>
          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="sal-month">Month</label>
            <div className={styles.selectWrap}>
              <CalendarDays className={styles.selectIcon} size={15} />
              <select
                id="sal-month"
                className={styles.select}
                value={month}
                onChange={(event) => {
                  setMonth(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Months</option>
                {MONTHS.map((label, index) => (
                  <option key={label} value={String(index + 1)}>{label}</option>
                ))}
              </select>
              <ChevronDown className={styles.selectChevron} size={15} />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="sal-year">Year</label>
            <div className={styles.selectWrap}>
              <CalendarDays className={styles.selectIcon} size={15} />
              <select
                id="sal-year"
                className={styles.select}
                value={year}
                onChange={(event) => {
                  setYear(event.target.value);
                  setPage(1);
                }}
              >
                {[0, 1, 2, 3, 4].map((offset) => {
                  const value = currentYear() - offset;
                  return <option key={value} value={String(value)}>{value}</option>;
                })}
              </select>
              <ChevronDown className={styles.selectChevron} size={15} />
            </div>
          </div>

          <div className={styles.toolbarActions}>
            <button
              type="button"
              className={styles.btn}
              onClick={() => {
                const defaultYear = String(currentYear());
                const queryUnchanged =
                  JSON.stringify(buildSalaryQuery("", defaultYear)) === JSON.stringify(query);
                setMonth("");
                setYear(defaultYear);
                setPage(1);
                // When the filters were already at their defaults the query
                // does not change and no effect refires — retry the (possibly
                // failed) request explicitly.
                if (queryUnchanged) refetch().catch(() => {});
              }}
            >
              <RotateCcw size={15} /> Reset Filters
            </button>
          </div>
        </div>

        {!loading && !error && (
          <>
            <div className={`${styles.kpiGrid} ${styles.kpiGrid6}`}>
              <Kpi
                icon={Wallet}
                label="Latest Salary"
                value={inr(latest.net_salary ?? latest.amount, { decimals: 2 })}
                meta={latest.month ? monthLabel(latest.month) : "No salary recorded"}
                tone="green"
              />
              <Kpi
                icon={Landmark}
                label="Gross Salary"
                value={latest.gross_salary != null ? inr(latest.gross_salary, { decimals: 2 }) : "—"}
                meta={latest.gross_salary != null ? monthLabel(latest.month) : "Not recorded"}
                tone="blue"
              />
              <Kpi
                icon={Receipt}
                label="Total Deductions"
                value={latest.deductions != null ? inr(latest.deductions, { decimals: 2 }) : "—"}
                meta={latest.deductions != null ? monthLabel(latest.month) : "Not recorded"}
                tone="red"
              />
              <Kpi
                icon={Coins}
                label="Net Salary"
                value={inr(latest.net_salary ?? latest.amount, { decimals: 2 })}
                meta={latest.month ? monthLabel(latest.month) : "—"}
                tone="green"
              />
              <Kpi
                icon={CheckCircle2}
                label="Payment Status"
                value={latest.status ? <StatusBadge status={latest.status} /> : "—"}
                meta={latest.month ? monthLabel(latest.month) : "—"}
                tone="blue"
              />
              <Kpi
                icon={CalendarDays}
                label="Last Payment Date"
                value={valueOrDash(view.last_payment_date, dateShort)}
                tone="purple"
              />
            </div>

            <section className={styles.tableCard}>
              <header className={styles.tableHead}>
                <div className={styles.tableHeadMain}>
                  <span className={styles.panelIcon}>
                    <Receipt size={16} />
                  </span>
                  <div>
                    <h2 className={styles.tableTitle}>Salary History</h2>
                    <p className={styles.tableSub}>Select a row to view the full payslip breakdown.</p>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
                  <span className={`${styles.badge} ${styles.badgeBlue}`}>
                    <FileText size={12} /> Showing {history.length} records for {year}
                  </span>
                  <ExportMenu onPdf={exportPdfHistory} onExcel={exportExcelHistory} onPrint={printHistory} disabled={exportBlocked} />
                </div>
              </header>

              {history.length === 0 ? (
                <EmptyReport
                  icon={Wallet}
                  title="No salary records"
                  description="There are no salary payments recorded for the selected period."
                />
              ) : (
                <>
                  <div className={styles.tableScroll}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Salary Period</th>
                          <th>Gross Salary</th>
                          <th>Deductions</th>
                          <th>Net Salary</th>
                          <th>Payment Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pageRows.map((row) => (
                          <tr
                            key={row.salary_id || row.month}
                            className={styles.rowClick}
                            onClick={() => openRecord(row)}
                          >
                            <td className={styles.cellStrong}>{monthLabel(row.month)}</td>
                            <td>{row.gross_salary != null ? inr(row.gross_salary, { decimals: 2 }) : <span className={styles.cellMuted}>Not recorded</span>}</td>
                            <td>{row.deductions != null ? inr(row.deductions, { decimals: 2 }) : <span className={styles.cellMuted}>Not recorded</span>}</td>
                            <td className={styles.cellStrong}>{inr(row.net_salary ?? row.amount, { decimals: 2 })}</td>
                            <td><StatusBadge status={row.status} /></td>
                            <td>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnSm}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openRecord(row);
                                }}
                              >
                                <Eye size={13} /> View details
                              </button>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnSm}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  downloadSlip(row);
                                }}
                              >
                                <Download size={13} /> Download Payslip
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
        title="Salary & Payslip Report – Report Details"
        subtitle="Your personal salary details and payslip for the selected period."
        icon={Receipt}
        actions={
          <>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              onClick={() =>
                exportPdf({
                  filename: `salary-details-${record.month || "salary"}.pdf`,
                  title: "Salary & Payslip Report",
                  subtitle: monthLabel(record.month),
                  schoolName,
                  meta: [
                    { label: "Teacher", value: identity.name || "—" },
                    { label: "Employee ID", value: identity.employee_id || "—" },
                    { label: "Reporting period", value: monthLabel(record.month) },
                  ],
                  sections: [
                    {
                      heading: "Salary breakdown",
                      columns: [
                        { key: "component", label: "Component" },
                        { key: "amount", label: "Amount (₹)" },
                      ],
                      rows: [
                        ...(record.basic_salary != null ? [{ component: "Basic Salary", amount: record.basic_salary }] : []),
                        ...(record.allowances != null ? [{ component: "Allowances", amount: record.allowances }] : []),
                        ...(record.gross_salary != null ? [{ component: "Gross Salary", amount: record.gross_salary }] : []),
                        ...(record.deductions != null ? [{ component: "Total Deductions", amount: record.deductions }] : []),
                        { component: "Net Salary (Payable)", amount: record.net_salary ?? record.amount },
                      ],
                    },
                  ],
                }).catch(() => showToast("Could not export the PDF."))
              }
            >
              <FileText size={15} /> Export PDF
            </button>
            <button
              type="button"
              className={styles.btn}
              onClick={() =>
                exportCsv(
                  `salary-details-${record.month || "salary"}.csv`,
                  [
                    { key: "component", label: "Component" },
                    { key: "amount", label: "Amount" },
                  ],
                  [
                    { component: "Month", amount: monthLabel(record.month) },
                    { component: "Basic Salary", amount: record.basic_salary ?? "Not recorded" },
                    { component: "Allowances", amount: record.allowances ?? "Not recorded" },
                    { component: "Gross Salary", amount: record.gross_salary ?? "Not recorded" },
                    { component: "Deductions", amount: record.deductions ?? "Not recorded" },
                    { component: "Net Salary", amount: record.net_salary ?? record.amount },
                  ],
                )
              }
            >
              <FileSpreadsheet size={15} /> Export Excel
            </button>
            <button
              type="button"
              className={styles.btn}
              onClick={() =>
                printPdf({
                  title: "Salary & Payslip Report",
                  subtitle: monthLabel(record.month),
                  schoolName,
                  meta: [
                    { label: "Teacher", value: identity.name || "—" },
                    { label: "Employee ID", value: identity.employee_id || "—" },
                    { label: "Reporting period", value: monthLabel(record.month) },
                  ],
                  sections: [
                    {
                      heading: "Salary breakdown",
                      columns: [
                        { key: "component", label: "Component" },
                        { key: "amount", label: "Amount (₹)" },
                      ],
                      rows: [
                        ...(record.basic_salary != null ? [{ component: "Basic Salary", amount: record.basic_salary }] : []),
                        ...(record.allowances != null ? [{ component: "Allowances", amount: record.allowances }] : []),
                        { component: "Gross Salary", amount: record.gross_salary ?? "Not recorded" },
                        { component: "Total Deductions", amount: record.deductions ?? "Not recorded" },
                        { component: "Net Salary", amount: record.net_salary ?? record.amount },
                      ],
                    },
                  ],
                }).catch(() => showToast("Could not open the print window."))
              }
            >
              <Printer size={15} /> Print Report
            </button>
            <button type="button" className={styles.btn} onClick={() => downloadSlip(record)}>
              <Download size={15} /> Download Payslip
            </button>
          </>
        }
      >
        <div className={styles.drawerIdentity}>
          <span className={styles.drawerIdentityIcon}>
            <UserRound size={18} />
          </span>
          <div>
            <div className={styles.drawerIdentityName}>Teacher: {identity.name || "—"}</div>
            <div className={styles.drawerIdentityMeta}>
              Employee ID: {identity.employee_id || "—"}
              {identity.designation ? `  ·  Designation: ${identity.designation}` : ""}
              {identity.department ? `  ·  Department: ${identity.department}` : ""}
            </div>
          </div>
        </div>

        <div className={styles.drawerMetaGrid}>
          <div className={styles.drawerMetaItem}>
            <CalendarDays size={16} style={{ color: "#3b82c4" }} />
            <div>
              <div className={styles.drawerMetaLabel}>Reporting Period</div>
              <div className={styles.drawerMetaValue}>{monthLabel(record.month)}</div>
            </div>
          </div>
          <div className={styles.drawerMetaItem}>
            <CalendarDays size={16} style={{ color: "#3b82c4" }} />
            <div>
              <div className={styles.drawerMetaLabel}>Generated Date</div>
              <div className={styles.drawerMetaValue}>{dateShort(view.generated_on)}</div>
            </div>
          </div>
          <div className={styles.drawerMetaItem}>
            <FileText size={16} style={{ color: "#3b82c4" }} />
            <div>
              <div className={styles.drawerMetaLabel}>Applied Filters</div>
              <div className={styles.drawerMetaValue}>Period: {filterLabel}</div>
            </div>
          </div>
        </div>

        <div className={styles.drawerKpis}>
          <div className={styles.drawerKpi}>
            <Coins size={16} style={{ color: "#0e8c8c" }} />
            <div>
              <div className={styles.drawerKpiLabel}>Gross Salary</div>
              <div className={styles.drawerKpiValue}>{record.gross_salary != null ? inr(record.gross_salary, { decimals: 2 }) : "—"}</div>
            </div>
          </div>
          <div className={styles.drawerKpi}>
            <Receipt size={16} style={{ color: "#e05252" }} />
            <div>
              <div className={styles.drawerKpiLabel}>Total Deductions</div>
              <div className={styles.drawerKpiValue}>{record.deductions != null ? inr(record.deductions, { decimals: 2 }) : "—"}</div>
            </div>
          </div>
          <div className={styles.drawerKpi}>
            <Wallet size={16} style={{ color: "#1f9d63" }} />
            <div>
              <div className={styles.drawerKpiLabel}>Net Salary</div>
              <div className={styles.drawerKpiValue}>{inr(record.net_salary ?? record.amount, { decimals: 2 })}</div>
            </div>
          </div>
          <div className={styles.drawerKpi}>
            <CheckCircle2 size={16} style={{ color: "#1f9d63" }} />
            <div>
              <div className={styles.drawerKpiLabel}>Payment Status</div>
              <div className={styles.drawerKpiValue}><StatusBadge status={record.status} /></div>
            </div>
          </div>
        </div>

        <div className={styles.tabs}>
          <button
            type="button"
            className={`${styles.tab} ${tab === "breakdown" ? styles.tabActive : ""}`.trim()}
            onClick={() => setTab("breakdown")}
          >
            Salary Breakdown
          </button>
          <button
            type="button"
            className={`${styles.tab} ${tab === "summary" ? styles.tabActive : ""}`.trim()}
            onClick={() => setTab("summary")}
          >
            Payslip Summary
          </button>
        </div>

        {tab === "breakdown" ? (
          <div>
            <h3 className={styles.breakdownTitle}>Salary Breakdown – {monthLabel(record.month)}</h3>
            {record.basic_salary == null && record.allowances == null && record.deductions == null && record.gross_salary == null && (
              <p className={styles.notice}>
                Detailed salary components are not recorded for this period. The ledger stores the net
                amount only, so only the net salary is shown below.
              </p>
            )}
            {drawerSections()}
          </div>
        ) : (
          <div className={styles.payslipList}>
            <div className={styles.payslipRow}>
              <span className={styles.payslipRowLabel}>Employee</span>
              <span className={styles.payslipRowValue}>{identity.name || "—"}</span>
            </div>
            <div className={styles.payslipRow}>
              <span className={styles.payslipRowLabel}>Employee ID</span>
              <span className={styles.payslipRowValue}>{identity.employee_id || "—"}</span>
            </div>
            <div className={styles.payslipRow}>
              <span className={styles.payslipRowLabel}>Designation</span>
              <span className={styles.payslipRowValue}>{identity.designation || "—"}</span>
            </div>
            <div className={styles.payslipRow}>
              <span className={styles.payslipRowLabel}>Department</span>
              <span className={styles.payslipRowValue}>{identity.department || "—"}</span>
            </div>
            <div className={styles.payslipRow}>
              <span className={styles.payslipRowLabel}>Salary Period</span>
              <span className={styles.payslipRowValue}>{monthLabel(record.month)}</span>
            </div>
            <div className={styles.payslipRow}>
              <span className={styles.payslipRowLabel}>Paid On</span>
              <span className={styles.payslipRowValue}>{record.paid_on ? dateShort(record.paid_on) : "Not paid yet"}</span>
            </div>
            <div className={styles.payslipRow}>
              <span className={styles.payslipRowLabel}>Gross Salary</span>
              <span className={styles.payslipRowValue}>{record.gross_salary != null ? inr(record.gross_salary, { decimals: 2 }) : "Not recorded"}</span>
            </div>
            <div className={styles.payslipRow}>
              <span className={styles.payslipRowLabel}>Total Deductions</span>
              <span className={styles.payslipRowValue}>{record.deductions != null ? inr(record.deductions, { decimals: 2 }) : "Not recorded"}</span>
            </div>
            <div className={styles.payslipRow}>
              <span className={styles.payslipRowLabel}>Net Salary</span>
              <span className={styles.payslipRowValue}>{inr(record.net_salary ?? record.amount, { decimals: 2 })}</span>
            </div>
            <div className={styles.payslipRow}>
              <span className={styles.payslipRowLabel}>Remark</span>
              <span className={styles.payslipRowValue}>{record.note || "—"}</span>
            </div>
          </div>
        )}
      </ReportDrawer>
    </TeacherShell>
  );
}
