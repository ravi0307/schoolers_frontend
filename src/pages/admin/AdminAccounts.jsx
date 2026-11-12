import { useCallback, useState } from "react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as accountsApi from "../../api/accounts";
import { ErrorBanner } from "../../components/ui/Primitives";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import PageHeader from "../../components/ui/PageHeader";
import MonthSelector from "../../components/ui/MonthSelector";
import { downloadCsv } from "../../utils/csv";
import {
  buildOverviewCsv,
  formatRange,
} from "../../utils/accountsOverview";
import { currentMonthAnchor } from "../../utils/accountsFlow";
import {
  BarChart3,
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
 * The window is anchored on its last month and shared by every tab, so the
 * overview figures, the payroll table and the fee table always describe the
 * same period. Nothing here invents an expected salary or fee: the backend
 * stores one recorded amount per person per month, and this page reports that
 * record — recorded amounts and unrecorded person-months — clearly labelled.
 */
const SALARY_MONTHS = 6;
const FEE_MONTHS = 6;

const TABS = [
  { key: "overview", label: "Overview", icon: BarChart3 },
  { key: "payroll", label: "Staff Payroll", icon: Users },
  { key: "fees", label: "Student Fees", icon: GraduationCap },
];

export default function AdminAccounts() {
  const [anchor, setAnchor] = useState(() => currentMonthAnchor());
  const [activeTab, setActiveTab] = useState("overview");
  const salaries = useApi(() => accountsApi.salarySheet(SALARY_MONTHS, anchor), [anchor]);
  const fees = useApi(() => accountsApi.feeSheet(FEE_MONTHS, anchor), [anchor]);

  const salarySheet = salaries.data;
  const feeSheet = fees.data;
  const months = salarySheet?.months || feeSheet?.months || [];
  const month = months[months.length - 1] || anchor;
  const range = formatRange(months);
  const ready = Boolean(salarySheet && feeSheet);
  const loading = (salaries.loading && !salarySheet) || (fees.loading && !feeSheet);

  const handleExportOverview = useCallback(() => {
    if (!salarySheet || !feeSheet) return;
    const { filename, rows } = buildOverviewCsv({ salarySheet, feeSheet, months, range });
    downloadCsv(filename, rows);
  }, [salarySheet, feeSheet, months, range]);

  return (
    <AdminShell>
      <main className={styles.accounts}>
        <PageHeader
          title="Accounts"
          subtitle="Manage staff payroll, student fees and financial transactions."
          className={styles.pageHeader}
          action={
            <div className={styles.headerActions}>
              <div className={styles.periodField}>
                <span className={styles.periodLabel}>Reporting period</span>
                <MonthSelector
                  anchor={anchor}
                  onChange={setAnchor}
                  label="reporting period"
                />
              </div>
              <Button variant="primary" className={styles.exportButton} onClick={handleExportOverview} disabled={!ready}>
                <Download size={16} aria-hidden="true" />
                Export report
              </Button>
            </div>
          }
        />

        {salaries.error && <ErrorBanner message={salaries.error} />}
        {fees.error && <ErrorBanner message={fees.error} />}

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

          <div className={styles.workspaceBody}>
            {!ready ? (
              loading ? (
                <Card className={styles.loadingCard}>
                  <span className={styles.loadingText}>Loading accounts…</span>
                </Card>
              ) : null
            ) : (
              <>
                {activeTab === "overview" && (
                  <OverviewTab salarySheet={salarySheet} feeSheet={feeSheet} />
                )}

                {activeTab === "payroll" && (
                  <PayrollTab
                    salarySheet={salarySheet}
                    month={month}
                    onSaved={salaries.refetch}
                  />
                )}

                {activeTab === "fees" && (
                  <FeesTab
                    feeSheet={feeSheet}
                    month={month}
                    onSaved={fees.refetch}
                  />
                )}
              </>
            )}
          </div>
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
