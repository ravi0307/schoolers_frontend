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
import OverviewTab from "../../components/accounts/OverviewTab";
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
  { key: "overview", label: "Overview" },
  { key: "payroll", label: "Staff Payroll" },
  { key: "fees", label: "Student Fees" },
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
              <MonthSelector
                anchor={anchor}
                onChange={setAnchor}
                label="reporting period"
              />
              <Button variant="primary" onClick={handleExportOverview} disabled={!salarySheet || !feeSheet}>
                Export report
              </Button>
            </div>
          }
        />

        {salaries.error && <ErrorBanner message={salaries.error} />}
        {fees.error && <ErrorBanner message={fees.error} />}

        {(salaries.loading && !salarySheet) || (fees.loading && !feeSheet) ? (
          <Card className={styles.loadingCard}><span className={styles.loadingText}>Loading accounts…</span></Card>
        ) : null}

        <div className={styles.tabs}>
          {TABS.map((tab) => (
            <Button
              key={tab.key}
              variant={activeTab === tab.key ? "primary" : "outline"}
              onClick={() => setActiveTab(tab.key)}
              aria-pressed={activeTab === tab.key}
              role="tab"
              aria-selected={activeTab === tab.key}
            >
              {tab.label}
            </Button>
          ))}
        </div>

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
      </main>
    </AdminShell>
  );
}
