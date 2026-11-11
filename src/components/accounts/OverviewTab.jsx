/**
 * Overview tab: honest, server-derived figures only.
 *
 * The service stores one recorded amount per person per month and nothing
 * else -- no expected salary, no expected fee, no payment method, no receipt.
 * So this tab reports *recorded* money and counts person-months with no entry,
 * clearly labelled, and never invents an outstanding balance.
 */
import Card from "../../components/ui/Card";
import EmptyState from "../../components/ui/EmptyState";
import {
  formatCurrency,
  formatCount,
  formatRange,
  monthStats,
  recentTransactions,
  sheetStats,
  monthSeries,
  breakdownBy,
  shortMonth,
  fromPaise,
} from "../../utils/accountsOverview";
import styles from "./OverviewTab.module.css";

function StatCard({ label, value, sub, hint }) {
  return (
    <Card className={styles.statCard}>
      <div className={styles.statBody}>
        <div className={styles.statCopy}>
          <span className={styles.statLabel}>{label}</span>
          <div className={styles.statValue}>{value}</div>
          {sub && <span className={styles.statSub}>{sub}</span>}
          {hint && (
            <span className={styles.statHint}>
              {hint.icon && <span className={styles.hintIcon} aria-hidden="true">{hint.icon}</span>}
              {hint.text}
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}

function StatGrid({ salarySheet, feeSheet, month }) {
  const salaryStats = sheetStats(salarySheet);
  const feeStats = sheetStats(feeSheet);
  const salaryMonth = monthStats(salarySheet, month);
  const staffPaid = salaryMonth.recorded;

  return (
    <div className={styles.statGrid}>
      <StatCard
        label="Total fee collection"
        value={formatCurrency(feeStats.total)}
        sub={`${formatCount(feeStats.payments)} recorded payments`}
        hint={{ text: "Across the selected period. Recorded amounts only." }}
      />
      <StatCard
        label="Outstanding student fees"
        value={formatCount(feeStats.unrecordedPersonMonths)}
        sub={`${feeStats.peopleWithGaps} of ${feeStats.people} students have a month without an entry`}
        tone="warn"
        hint={{
          icon: "!",
          text: "Unrecorded person-months, not a balance. The service holds no expected fee, so no currency outstanding can be computed honestly.",
        }}
      />
      <StatCard
        label="Total staff payroll"
        value={formatCurrency(salaryStats.total)}
        sub={`${formatCount(salaryStats.payments)} recorded payments`}
        hint={{ text: "Across the selected period. Recorded amounts only." }}
      />
      <StatCard
        label="Staff salary paid this month"
        value={formatCurrency(salaryMonth.total)}
        sub={`${formatCount(staffPaid)} of ${formatCount(salaryMonth.people)} staff recorded`}
        hint={{ text: `Recorded in ${shortMonth(month)}.` }}
      />
      <StatCard
        label="Pending salary payments"
        value={formatCount(salaryStats.unrecordedPersonMonths)}
        sub={`${salaryStats.peopleWithGaps} of ${salaryStats.people} staff have a month without an entry`}
        tone="warn"
        hint={{
          icon: "!",
          text: "Unrecorded person-months, not a balance. The service holds no expected salary, so no currency pending can be computed honestly.",
        }}
      />
    </div>
  );
}

function TrendChart({ salarySheet, feeSheet }) {
  const series = monthSeries(feeSheet);
  const salaryByMonth = new Map(monthSeries(salarySheet).map((item) => [item.month, item]));
  const max = Math.max(
    1,
    ...series.map((item) => item.amount),
    ...series.map((_, i) => {
      const s = salaryByMonth.get(series[i]?.month);
      return s ? s.amount : 0;
    }),
  );

  if (series.length === 0 || series.every((item) => item.amount === 0)) {
    return (
      <Card className={styles.trendCard}>
        <h3 className={styles.sectionTitle}>Monthly collection trend</h3>
        <EmptyState>No recorded payments in the selected period.</EmptyState>
      </Card>
    );
  }

  return (
    <Card className={styles.trendCard}>
      <h3 className={styles.sectionTitle}>Monthly collection trend</h3>
      <div className={styles.chart}>
        {series.map((item) => {
          const salary = salaryByMonth.get(item.month);
          const feeHeight = (item.amount / max) * 100;
          const payHeight = (salary ? salary.amount : 0) / max * 100;
          return (
            <div key={item.month} className={styles.monthBar}>
              <span className={styles.monthLabel}>{item.short}</span>
              <div className={styles.bars}>
                <div
                  className={styles.bar}
                  style={{ height: `${feeHeight}%` }}
                  title={`${item.label}: ₹${item.amount.toFixed(2)} (${item.payments} payments)`}
                />
                <div
                  className={styles.barPayroll}
                  style={{ height: `${payHeight}%` }}
                  title={`${item.label} payroll: ₹${(salary ? salary.amount : 0).toFixed(2)} (${salary ? salary.payments : 0} payments)`}
                />
              </div>
              <span className={styles.monthValue}>{formatCurrency(item.amount)}</span>
            </div>
          );
        })}
      </div>
      <div className={styles.chartLegend}>
        <span className={styles.legendItem}>
          <span className={styles.legendDot} style={{ background: "var(--color-primary)" }} /> Fees
        </span>
        <span className={styles.legendItem}>
          <span className={styles.legendDot} style={{ background: "var(--color-secondary)" }} /> Payroll
        </span>
      </div>
      <p className={styles.chartNote}>
        Recorded amounts per month across {series.length} months. A month with
        no bar has no recorded payment, not a zero payment.
      </p>
    </Card>
  );
}

function BreakdownList({ title, items, empty }) {
  if (!items || items.length === 0) {
    return (
      <Card className={styles.breakdownCard}>
        <h3 className={styles.sectionTitle}>{title}</h3>
        <EmptyState>{empty}</EmptyState>
      </Card>
    );
  }
  const total = items.reduce((sum, item) => sum + item.paise, 0);
  return (
    <Card className={styles.breakdownCard}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      <div className={styles.breakdownList}>
        {items.map((item) => (
          <div key={item.label} className={styles.breakdownRow}>
            <span className={styles.breakdownLabel}>{item.label}</span>
            <span className={styles.breakdownMeta}>
              {formatCount(item.payments)} payments · {formatCount(item.people)} people
            </span>
            <span className={styles.breakdownValue}>{formatCurrency(item.total)}</span>
          </div>
        ))}
        <div className={`${styles.breakdownRow} ${styles.breakdownTotal}`}>
          <span className={styles.breakdownLabel}>Total</span>
          <span className={styles.breakdownMeta} />
          <span className={styles.breakdownValue}>{formatCurrency(fromPaise(total))}</span>
        </div>
      </div>
    </Card>
  );
}

function RecentTransactions({ salarySheet, feeSheet }) {
  const transactions = recentTransactions(salarySheet, feeSheet, 10);
  if (!transactions.length) {
    return (
      <Card className={styles.historyCard}>
        <h3 className={styles.sectionTitle}>Recent transactions</h3>
        <EmptyState>No recorded payments yet.</EmptyState>
      </Card>
    );
  }
  return (
    <Card className={styles.historyCard}>
      <h3 className={styles.sectionTitle}>Recent transactions</h3>
      <div className={styles.historyList}>
        {transactions.map((item) => (
          <div key={item.key} className={styles.historyRow}>
            <div className={styles.historyCopy}>
              <span className={styles.historyPerson}>{item.person}</span>
              <span className={styles.historyMeta}>
                {item.kind === "salary" ? "Salary" : "Fee"} &nbsp;·&nbsp; {shortMonth(item.month)}
                {item.note && ` &nbsp;·&nbsp; ${item.note}`}
              </span>
            </div>
            <div className={styles.historyAmount}>
              {formatCurrency(item.amount)}
              {item.paidOn && <span className={styles.historyDate}>{item.paidOn}</span>}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function OverviewTab({ salarySheet, feeSheet }) {
  const months = salarySheet?.months || feeSheet?.months || [];
  const month = months[months.length - 1] || "";
  const range = formatRange(months);
  const feeByClass = breakdownBy(feeSheet, "class_name", "No class assigned", "Other classes");
  const salaryByRole = breakdownBy(salarySheet, "designation", "Role not set", "Other roles");

  return (
    <div className={styles.overview}>
      <div className={styles.header}>
        <h2 className={styles.title}>Overview</h2>
        <p className={styles.subtitle}>
          Reporting period {range}. Figures are recorded amounts only; unrecorded
          person-months are shown as counts, not invented balances.
        </p>
      </div>

      <StatGrid salarySheet={salarySheet} feeSheet={feeSheet} month={month} />

      <div className={styles.rowTop}>
        <TrendChart salarySheet={salarySheet} feeSheet={feeSheet} />
        <div className={styles.col}>
          <BreakdownList
            title="Fee collection by class"
            items={feeByClass}
            empty="No student fee records in the period."
          />
          <BreakdownList
            title="Payroll by role"
            items={salaryByRole}
            empty="No staff salary records in the period."
          />
        </div>
      </div>

      <RecentTransactions salarySheet={salarySheet} feeSheet={feeSheet} />
    </div>
  );
}
