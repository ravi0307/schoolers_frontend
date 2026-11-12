import { useCallback, useMemo, useState } from "react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as accountsApi from "../../api/accounts";
import * as academicsApi from "../../api/academics";
import { ErrorBanner } from "../../components/ui/Primitives";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import MonthSelector from "../../components/ui/MonthSelector";
import { downloadCsv } from "../../utils/csv";
import {
  buildOverviewCsv,
  formatRange,
} from "../../utils/accountsOverview";
import {
  clampMonthAnchor,
  currentMonthAnchor,
  financialYearContains,
  financialYearForAnchor,
  financialYearLabel,
  financialYearRange,
  monthSpan,
} from "../../utils/accountsFlow";
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  Download,
  GraduationCap,
  Users,
} from "lucide-react";
import OverviewTab, { OverviewStats, RecentTransactions } from "../../components/accounts/OverviewTab";
import PayrollTab from "../../components/accounts/PayrollTab";
import FeesTab from "../../components/accounts/FeesTab";
import styles from "./AdminAccounts.module.css";

/**
 * Accounts: staff payroll and student fees in one reporting period.
 *
 * The period is a month inside a financial year. The financial year comes from
 * the school's own academic-year configuration, never from a literal: it is
 * what decides which months the period selector may offer and how many months
 * the sheets return (the year start through the selected period). Every tab
 * shares that anchor, so the overview figures, the payroll table and the fee
 * table always describe the same period.
 *
 * Nothing here invents an expected salary or fee: the backend stores one
 * recorded amount per person per month, and this page reports that record —
 * recorded amounts and unrecorded person-months — clearly labelled.
 */
const FALLBACK_WINDOW_MONTHS = 6;

const TABS = [
  { key: "overview", label: "Overview", icon: BarChart3 },
  { key: "payroll", label: "Staff Payroll", icon: Users },
  { key: "fees", label: "Student Fees", icon: GraduationCap },
];

export default function AdminAccounts() {
  const [anchor, setAnchor] = useState(() => currentMonthAnchor());
  const [yearId, setYearId] = useState("");
  const [activeTab, setActiveTab] = useState("overview");
  const years = useApi(() => academicsApi.listAcademicYears(), []);

  // Oldest first, so the default falls on the year that contains today rather
  // than on whichever row the API happened to return first.
  const yearList = useMemo(() => {
    const list = Array.isArray(years.data) ? [...years.data] : [];
    return list.sort((a, b) =>
      String(a.start_date || "").localeCompare(String(b.start_date || "")),
    );
  }, [years.data]);

  const today = currentMonthAnchor();
  const defaultYear = useMemo(
    () => financialYearForAnchor(yearList, today)
      || yearList.find((year) => year.is_active)
      || yearList[yearList.length - 1]
      || null,
    [yearList, today],
  );
  const selectedYear = useMemo(
    () => yearList.find((year) => String(year.year_id) === yearId) || defaultYear,
    [yearList, yearId, defaultYear],
  );

  const yearRange = useMemo(() => financialYearRange(selectedYear), [selectedYear]);
  const yearHasToday = Boolean(selectedYear) && financialYearContains(selectedYear, today);
  // A year that contains today stops where today does; a past year stops at its
  // own last month; a future year offers its whole span.
  const periodEnd = yearRange.end
    ? (yearHasToday ? today : yearRange.end)
    : "";
  const periodAnchor = yearRange.start
    ? clampMonthAnchor(anchor, yearRange.start, periodEnd)
    : anchor;
  const windowMonths = yearRange.start
    ? Math.min(24, Math.max(1, monthSpan(yearRange.start, periodAnchor)))
    : FALLBACK_WINDOW_MONTHS;

  const salaries = useApi(
    () => accountsApi.salarySheet(windowMonths, periodAnchor),
    [periodAnchor, windowMonths],
  );
  const fees = useApi(
    () => accountsApi.feeSheet(windowMonths, periodAnchor),
    [periodAnchor, windowMonths],
  );

  const salarySheet = salaries.data;
  const feeSheet = fees.data;
  const months = useMemo(
    () => salarySheet?.months || feeSheet?.months || [],
    [salarySheet, feeSheet],
  );
  const month = months[months.length - 1] || periodAnchor;
  const range = formatRange(months);
  const ready = Boolean(salarySheet && feeSheet);
  const loading = (salaries.loading && !salarySheet) || (fees.loading && !feeSheet);

  const handleYearChange = useCallback((event) => {
    const nextId = event.target.value;
    setYearId(nextId);
    const next = yearList.find((year) => String(year.year_id) === nextId);
    const nextRange = financialYearRange(next);
    if (!nextRange.start) return;
    // Changing the year is also a change of period: land on today when the year
    // contains it, otherwise on the nearest month that year does contain.
    const now = currentMonthAnchor();
    const upper = financialYearContains(next, now) ? now : nextRange.end;
    setAnchor(clampMonthAnchor(now, nextRange.start, upper));
  }, [yearList]);

  const handleMonthChange = useCallback((next) => {
    setAnchor(yearRange.start
      ? clampMonthAnchor(next, yearRange.start, periodEnd)
      : next);
  }, [yearRange.start, periodEnd]);

  const handleExportOverview = useCallback(() => {
    if (!salarySheet || !feeSheet) return;
    const { filename, rows } = buildOverviewCsv({
      salarySheet,
      feeSheet,
      months,
      range,
      financialYear: selectedYear ? financialYearLabel(selectedYear) : "",
    });
    downloadCsv(filename, rows);
  }, [salarySheet, feeSheet, months, range, selectedYear]);

  return (
    <AdminShell>
      <main className={styles.accounts}>
        <PageHeader
          title="Accounts"
          subtitle="Manage staff payroll, student fees and financial transactions."
          className={styles.pageHeader}
          action={
            <div className={styles.headerActions}>
              <div className={styles.controlField}>
                <label className={styles.controlLabel} htmlFor="accounts-financial-year">
                  Financial year
                </label>
                <div className={styles.yearControl}>
                  <CalendarRange size={16} aria-hidden="true" className={styles.periodIcon} />
                  <Select
                    id="accounts-financial-year"
                    className={styles.yearSelect}
                    value={selectedYear ? String(selectedYear.year_id) : ""}
                    onChange={handleYearChange}
                    disabled={!yearList.length}
                    aria-label="Financial year"
                  >
                    {!yearList.length && (
                      <option value="">
                        {years.loading ? "Loading…" : "No financial years"}
                      </option>
                    )}
                    {yearList.map((year) => (
                      <option key={year.year_id} value={String(year.year_id)}>
                        {financialYearLabel(year)}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className={styles.controlField}>
                <span className={styles.controlLabel}>Period</span>
                <div className={styles.periodControl}>
                  <CalendarDays size={16} aria-hidden="true" className={styles.periodIcon} />
                  <MonthSelector
                    anchor={periodAnchor}
                    onChange={handleMonthChange}
                    label="reporting period"
                    startAt={yearRange.start}
                    endAt={periodEnd}
                    showCurrent={yearHasToday}
                  />
                </div>
              </div>

              <Button
                variant="teal"
                className={styles.exportButton}
                onClick={handleExportOverview}
                disabled={!ready}
              >
                <Download size={16} aria-hidden="true" />
                Export report
              </Button>
            </div>
          }
        />

        {salaries.error && <ErrorBanner message={salaries.error} />}
        {fees.error && <ErrorBanner message={fees.error} />}
        {years.error && (
          <ErrorBanner message={`Could not load financial years: ${years.error}`} />
        )}

        {activeTab === "overview" && ready && (
          <OverviewStats salarySheet={salarySheet} feeSheet={feeSheet} month={month} />
        )}

        <section className={styles.workspace} aria-label="Finance workspace">
          <div className={styles.workspaceHead}>
            <h2 className={styles.workspaceTitle}>Finance workspace</h2>
            <div className={styles.tabs} role="tablist" aria-label="Accounts sections">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`${styles.tabButton} ${active ? styles.tabActive : ""}`.trim()}
                    onClick={() => setActiveTab(tab.key)}
                  >
                    <Icon size={16} aria-hidden="true" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {!ready ? (
            loading ? (
              <Card className={styles.loadingCard}>
                <span className={styles.loadingText}>Loading accounts…</span>
              </Card>
            ) : null
          ) : (
            <>
              {activeTab === "overview" && (
                <OverviewTab salarySheet={salarySheet} feeSheet={feeSheet} month={month} />
              )}

              {activeTab === "payroll" && (
                <PayrollTab
                  salarySheet={salarySheet}
                  month={month}
                  onMonthChange={handleMonthChange}
                  onSaved={salaries.refetch}
                />
              )}

              {activeTab === "fees" && (
                <FeesTab
                  feeSheet={feeSheet}
                  month={month}
                  onMonthChange={handleMonthChange}
                  onSaved={fees.refetch}
                />
              )}
            </>
          )}
        </section>

        {activeTab === "overview" && ready && (
          <RecentTransactions
            salarySheet={salarySheet}
            feeSheet={feeSheet}
            onViewAll={() => setActiveTab("fees")}
          />
        )}
      </main>
    </AdminShell>
  );
}
