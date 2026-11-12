/**
 * Overview tab: honest, server-derived figures only.
 *
 * The service stores one recorded amount per person per month and nothing
 * else -- no expected salary, no expected fee, no payment method, no receipt.
 * So this tab reports *recorded* money and counts person-months with no entry,
 * clearly labelled, and never invents an outstanding balance.
 *
 * The layout mirrors the finance workspace: a row of headline figures, a chart
 * and two breakdown panels, then the latest recorded transactions. Every figure
 * on screen is computed from the salary and fee sheets passed in.
 */
import { useMemo, useState } from "react";
import Card from "../../components/ui/Card";
import EmptyState from "../../components/ui/EmptyState";
import Select from "../../components/ui/Select";
import AccountsStatCard from "./AccountsStatCard";
import AccountsPagination from "./AccountsPagination";
import { PaymentHistoryDialog } from "./PaymentHistoryDialog";
import {
  ArrowUpRight,
  CalendarClock,
  Coins,
  Download,
  Eye,
  FileText,
  Info,
  Search,
  Users,
  Wallet,
} from "lucide-react";
import {
  breakdownBy,
  buildTransactionsCsv,
  compactCurrency,
  coverageStats,
  formatCount,
  formatCurrency,
  monthSeries,
  monthStats,
  paidOnLabel,
  recentTransactions,
  recordedEntries,
  shortMonth,
} from "../../utils/accountsOverview";
import { downloadCsv } from "../../utils/csv";
import styles from "./OverviewTab.module.css";

function monthShortYear(month) {
  if (!month) return "";
  return `${shortMonth(month)} ${String(month).slice(0, 4)}`;
}

/** "Nov vs Oct 2026" — one compact label for a two-month comparison. */
function monthPairLabel(currentMonth, previousMonth) {
  if (!currentMonth || !previousMonth) return "";
  return `vs ${monthShortYear(previousMonth)}`;
}

/**
 * A recorded month-over-month change, or null when there is nothing to compare.
 *
 * `goodWhenUp` is about meaning, not direction: more fee collection is good,
 * more unrecorded staff is not, and payroll has no judgement attached. The
 * arrow still points where the number went.
 *
 * Money and counts do not share a unit of change. A count moving from 10 to 20
 * is "+10", not "+100%", and a month with no recorded money is a gap in the
 * record rather than a real collapse to zero, so it reads "No entries" instead
 * of a red −100%.
 */
function changeFor({
  current,
  previous,
  currentMonth,
  previousMonth,
  goodWhenUp = null,
  mode = "percent",
}) {
  if (
    current === null || current === undefined ||
    previous === null || previous === undefined
  ) {
    return null;
  }

  const label = monthPairLabel(currentMonth, previousMonth);
  const now = Number(current);
  const before = Number(previous);

  if (now === 0 && before === 0) {
    return {
      direction: "flat",
      text: "No entries",
      label,
      good: null,
    };
  }

  if (mode === "count") {
    const diff = now - before;
    if (diff === 0) {
      return { direction: "flat", text: "No change", label, good: null };
    }
    const direction = diff > 0 ? "up" : "down";
    return {
      direction,
      text: `${diff > 0 ? "+" : "−"}${formatCount(Math.abs(diff))}`,
      label,
      good: goodWhenUp === null ? null : direction === "up" ? goodWhenUp : !goodWhenUp,
    };
  }

  if (now === 0 && before > 0) {
    return {
      direction: "flat",
      text: "No entries",
      label,
      good: null,
    };
  }
  if (before === 0) {
    return { direction: "up", text: "New this month", label, good: goodWhenUp };
  }

  const pct = ((now - before) / before) * 100;
  const direction = pct >= 0 ? "up" : "down";
  const size = Math.abs(pct);
  return {
    direction,
    text: `${size >= 10 ? Math.round(size) : size.toFixed(1)}%`,
    label,
    good: goodWhenUp === null ? null : direction === "up" ? goodWhenUp : !goodWhenUp,
  };
}

/** The four headline figures for the selected period. */
export function OverviewStats({ salarySheet, feeSheet, month }) {
  const feeMonth = useMemo(() => monthStats(feeSheet, month), [feeSheet, month]);
  const salaryMonth = useMemo(() => monthStats(salarySheet, month), [salarySheet, month]);

  const months = feeSheet?.months || salarySheet?.months || [];
  const monthIndex = months.lastIndexOf(month);
  const previousMonth = monthIndex > 0 ? months[monthIndex - 1] : "";
  const feePrev = previousMonth ? monthStats(feeSheet, previousMonth) : null;
  const salaryPrev = previousMonth ? monthStats(salarySheet, previousMonth) : null;

  return (
    <div className={styles.statsBlock}>
      <div className={styles.statGrid}>
        <AccountsStatCard
          icon={Coins}
          tone="success"
          label="Total fee collection"
          value={formatCurrency(feeMonth.total)}
          sub={`${formatCount(feeMonth.recorded)} recorded payments in ${monthShortYear(month)}`}
          trend={changeFor({
            current: feeMonth.total,
            previous: feePrev?.total,
            currentMonth: month,
            previousMonth,
            goodWhenUp: true,
          })}
        />
        <AccountsStatCard
          icon={FileText}
          tone="danger"
          label="Outstanding student fees"
          value={formatCount(feeMonth.unrecorded)}
          unit="person-months"
          sub={`with no fee entry in ${monthShortYear(month)}`}
          trend={changeFor({
            current: feeMonth.unrecorded,
            previous: feePrev?.unrecorded,
            currentMonth: month,
            previousMonth,
            goodWhenUp: false,
            mode: "count",
          })}
        />
        <AccountsStatCard
          icon={Users}
          tone="info"
          label="Total staff payroll"
          value={formatCurrency(salaryMonth.total)}
          sub={`${formatCount(salaryMonth.recorded)} recorded payments · Staff salary paid in ${monthShortYear(month)}`}
          trend={changeFor({
            current: salaryMonth.total,
            previous: salaryPrev?.total,
            currentMonth: month,
            previousMonth,
          })}
        />
        <AccountsStatCard
          icon={CalendarClock}
          tone="warn"
          label="Pending salary payments"
          value={formatCount(salaryMonth.unrecorded)}
          unit="person-months"
          sub={`with no salary entry in ${monthShortYear(month)}`}
          trend={changeFor({
            current: salaryMonth.unrecorded,
            previous: salaryPrev?.unrecorded,
            currentMonth: month,
            previousMonth,
            goodWhenUp: false,
            mode: "count",
          })}
        />
      </div>
      <p className={styles.statNote}>
        Recorded amounts only. Unrecorded person-months are shown as counts, not invented
        balances — the service stores no expected fee or salary.
      </p>
    </div>
  );
}

/**
 * A round top value and a set of round gridlines for the chart.
 *
 * Picking ticks from the raw maximum gives non-round labels, which read as
 * noise on an axis. Rounding the *step* instead keeps every label a round
 * figure and leaves a little headroom above the tallest point.
 */
function niceScale(maximum) {
  const safe = Number.isFinite(maximum) && maximum > 0 ? maximum : 1;
  const raw = safe / 4;
  const exponent = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / exponent;
  const step =
    (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * exponent;
  const top = Math.ceil(safe / step) * step;
  const ticks = [];
  for (let value = 0; value <= top + step / 2; value += step) ticks.push(value);
  return { top, ticks };
}

function TrendChart({ salarySheet, feeSheet, metric, onMetricChange }) {
  const series = useMemo(
    () => monthSeries(metric === "payroll" ? salarySheet : feeSheet),
    [metric, salarySheet, feeSheet],
  );
  const chartTitle =
    metric === "payroll" ? "Monthly payroll trend" : "Monthly collection trend";

  if (!series.length) {
    return (
      <Card className={styles.panel}>
        <div className={styles.panelHead}>
          <div className={styles.panelTitleRow}>
            <h3 className={styles.panelTitle}>{chartTitle}</h3>
          </div>
        </div>
        <EmptyState>No recorded payments in the selected period.</EmptyState>
      </Card>
    );
  }

  const values = series.map((item) => Number(item.amount) || 0);
  const { top: max, ticks } = niceScale(Math.max(...values, 1));
  const n = values.length;
  const width = 720;
  const height = 268;
  const pad = { top: 30, right: 20, bottom: 36, left: 54 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const xFor = (index) =>
    pad.left + (n === 1 ? plotW / 2 : (index * plotW) / (n - 1));
  const yFor = (value) => pad.top + plotH * (1 - value / max);
  const points = values.map((value, index) => [xFor(index), yFor(value)]);
  const line = points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  const baseY = pad.top + plotH;
  const area = `${line} L${xFor(n - 1).toFixed(1)} ${baseY} L${xFor(0).toFixed(1)} ${baseY} Z`;

  const latest = series[n - 1];
  const [latestX, latestY] = points[n - 1];
  const tipW = 156;
  const tipH = 50;
  let tipX = latestX + 14;
  if (tipX + tipW > width - 6) tipX = latestX - tipW - 14;
  if (tipX < 6) tipX = 6;
  let tipY = latestY - tipH - 14;
  if (tipY < 6) tipY = latestY + 14;
  if (tipY + tipH > height - 6) tipY = height - tipH - 6;

  return (
    <Card className={styles.panel}>
      <div className={styles.panelHead}>
        <div className={styles.panelTitleRow}>
          <h3 className={styles.panelTitle}>{chartTitle}</h3>
          <Info size={14} className={styles.infoIcon} aria-hidden="true" />
        </div>
        <div className={styles.metricWrap}>
          <Select
            className={styles.metricSelect}
            value={metric}
            onChange={(event) => onMetricChange(event.target.value)}
            aria-label="Trend metric"
          >
            <option value="fees">Fee collection</option>
            <option value="payroll">Staff payroll</option>
          </Select>
        </div>
      </div>

      <div className={styles.chartWrap}>
        <svg
          className={styles.chartSvg}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Monthly ${metric === "payroll" ? "staff payroll" : "fee collection"} trend`}
        >
          <defs>
            <linearGradient id="accountsTrendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" className={styles.areaTop} />
              <stop offset="100%" className={styles.areaBottom} />
            </linearGradient>
          </defs>

          {ticks.map((value) => {
            const y = yFor(value);
            return (
              <g key={value}>
                <line
                  x1={pad.left}
                  x2={width - pad.right}
                  y1={y}
                  y2={y}
                  className={styles.gridLine}
                />
                <text x={pad.left - 10} y={y + 4} className={styles.axisText} textAnchor="end">
                  {compactCurrency(value)}
                </text>
              </g>
            );
          })}

          <path d={area} fill="url(#accountsTrendFill)" />
          <path d={line} className={styles.line} />

          {points.map(([x, y], index) => (
            <circle
              key={series[index].month}
              cx={x}
              cy={y}
              r={index === n - 1 ? 5 : 3}
              className={index === n - 1 ? styles.lastDot : styles.dot}
            />
          ))}

          {series.map((item, index) => (
            <text
              key={item.month}
              x={xFor(index)}
              y={height - 10}
              className={styles.axisText}
              textAnchor="middle"
            >
              {item.short}
            </text>
          ))}

          <g>
            <rect
              x={tipX}
              y={tipY}
              width={tipW}
              height={tipH}
              rx={10}
              className={styles.tooltipBox}
            />
            <text x={tipX + 12} y={tipY + 20} className={styles.tooltipMonth}>
              {monthShortYear(latest.month)}
            </text>
            <text x={tipX + 12} y={tipY + 39} className={styles.tooltipValue}>
              {formatCurrency(latest.amount)}
            </text>
          </g>
        </svg>
      </div>

      <p className={styles.panelNote}>
        Recorded amounts per month across {n} months. A point on the baseline is a
        month with no recorded payment, not a zero payment.
      </p>
    </Card>
  );
}

function BreakdownList({ title, items, empty }) {
  if (!items || items.length === 0) {
    return (
      <Card className={styles.panel}>
        <div className={styles.panelHead}>
          <div className={styles.panelTitleRow}>
            <h3 className={styles.panelTitle}>{title}</h3>
          </div>
        </div>
        <EmptyState>{empty}</EmptyState>
      </Card>
    );
  }

  const total = items.reduce((sum, item) => sum + Number(item.total || 0), 0);

  return (
    <Card className={styles.panel}>
      <div className={styles.panelHead}>
        <div className={styles.panelTitleRow}>
          <h3 className={styles.panelTitle}>{title}</h3>
        </div>
      </div>
      <div className={styles.breakdownList}>
        {items.map((item) => {
          const share = total > 0 ? Math.round((Number(item.total || 0) / total) * 100) : 0;
          return (
            <div key={item.label} className={styles.breakdownRow}>
              <span className={styles.breakdownLabel} title={item.label}>{item.label}</span>
              <span className={styles.breakdownValue}>{compactCurrency(item.total)}</span>
              <span className={styles.breakdownChip}>{share}%</span>
            </div>
          );
        })}
        <div className={`${styles.breakdownRow} ${styles.breakdownTotal}`}>
          <span className={styles.breakdownLabel}>Total</span>
          <span className={styles.breakdownValue}>{compactCurrency(total)}</span>
          <span className={styles.breakdownChip}>100%</span>
        </div>
      </div>
    </Card>
  );
}

function donutSegments(parts, radius) {
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return parts.map((part) => {
    const length = part.count > 0 ? (part.count / part.total) * circumference : 0;
    const segment = {
      ...part,
      dasharray: `${length} ${circumference - length}`,
      dashoffset: -offset,
    };
    offset += length;
    return segment;
  });
}

function CoverageCard({ feeSheet }) {
  const coverage = useMemo(() => coverageStats(feeSheet), [feeSheet]);
  const total = coverage.total;
  const parts = [
    { key: "full", label: "Fully recorded", count: coverage.fully, className: styles.segFull },
    { key: "partial", label: "Partial", count: coverage.partial, className: styles.segPartial },
    { key: "none", label: "No entries", count: coverage.none, className: styles.segNone },
  ].map((part) => ({ ...part, total }));
  const segments = donutSegments(parts, 54).filter((part) => part.count > 0);

  return (
    <Card className={styles.panel}>
      <div className={styles.panelHead}>
        <div className={styles.panelTitleRow}>
          <h3 className={styles.panelTitle}>Payment coverage (students)</h3>
        </div>
      </div>

      {total === 0 ? (
        <EmptyState>No students in the selected period.</EmptyState>
      ) : (
        <div className={styles.coverageBody}>
          <div className={styles.donutWrap}>
            <svg className={styles.donut} viewBox="0 0 160 160" role="img" aria-label="Student fee coverage">
              <circle cx="80" cy="80" r="54" className={styles.donutTrack} />
              <g transform="rotate(-90 80 80)">
                {segments.map((segment) => (
                  <circle
                    key={segment.key}
                    cx="80"
                    cy="80"
                    r="54"
                    className={`${styles.donutSegment} ${segment.className}`}
                    strokeDasharray={segment.dasharray}
                    strokeDashoffset={segment.dashoffset}
                  />
                ))}
              </g>
              <text x="80" y="77" className={styles.donutValue} textAnchor="middle">
                {formatCount(total)}
              </text>
              <text x="80" y="95" className={styles.donutLabel} textAnchor="middle">
                Students
              </text>
            </svg>
          </div>

          <ul className={styles.legend}>
            {parts.map((part) => {
              const share = total > 0 ? Math.round((part.count / total) * 100) : 0;
              return (
                <li key={part.key} className={styles.legendRow}>
                  <span className={`${styles.legendDot} ${part.className}`} aria-hidden="true" />
                  <span className={styles.legendName}>{part.label}</span>
                  <span className={styles.legendShare}>
                    {share}% ({formatCount(part.count)})
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className={styles.panelNote}>
        Coverage across the recorded months. The service holds no expected fee, so
        paid, partial and unpaid cannot be told apart.
      </p>
    </Card>
  );
}

/** The chart and the two breakdown panels, switching together with the metric. */
export default function OverviewTab({ salarySheet, feeSheet }) {
  const [metric, setMetric] = useState("fees");
  const feeByClass = useMemo(
    () => breakdownBy(feeSheet, "class_name", "No class assigned", "Other classes"),
    [feeSheet],
  );
  const salaryByRole = useMemo(
    () => breakdownBy(salarySheet, "designation", "Role not set", "Other roles"),
    [salarySheet],
  );

  const payroll = metric === "payroll";

  return (
    <div className={styles.overview}>
      <div className={styles.triple}>
        <TrendChart
          salarySheet={salarySheet}
          feeSheet={feeSheet}
          metric={metric}
          onMetricChange={setMetric}
        />
        <BreakdownList
          title={payroll ? "Payroll by role" : "Fee collection by class"}
          items={payroll ? salaryByRole : feeByClass}
          empty={payroll
            ? "No staff salary records in the period."
            : "No student fee records in the period."}
        />
        <CoverageCard feeSheet={feeSheet} />
      </div>
    </div>
  );
}

/** The latest recorded payments across both sheets, as a filterable table. */
export function RecentTransactions({ salarySheet, feeSheet, onViewAll }) {
  const transactions = useMemo(
    () => recentTransactions(salarySheet, feeSheet, 500),
    [salarySheet, feeSheet],
  );
  const [history, setHistory] = useState(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const months = useMemo(
    () => [...new Set(transactions.map((item) => item.month).filter(Boolean))]
      .sort((a, b) => b.localeCompare(a)),
    [transactions],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return transactions.filter((item) => {
      if (kind !== "all" && item.kind !== kind) return false;
      if (monthFilter !== "all" && item.month !== monthFilter) return false;
      if (!needle) return true;
      return [item.person, item.meta, item.note, shortMonth(item.month)]
        .some((value) => String(value || "").toLowerCase().includes(needle));
    });
  }, [transactions, kind, monthFilter, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const hasFilters = Boolean(query.trim() || kind !== "all" || monthFilter !== "all");

  function resetFilters() {
    setQuery("");
    setKind("all");
    setMonthFilter("all");
    setPage(1);
  }

  function handleExport() {
    const { filename, rows: csvRows } = buildTransactionsCsv(filtered);
    downloadCsv(filename, csvRows);
  }

  function openHistory(item) {
    const sheet = item.kind === "salary" ? salarySheet : feeSheet;
    const idKey = item.kind === "salary" ? "staff_id" : "student_id";
    const nameKey = item.kind === "salary" ? "staff_name" : "student_name";
    const metaKey = item.kind === "salary" ? "designation" : "class_name";
    const row = (sheet?.rows || []).find(
      (candidate) => String(candidate[idKey]) === String(item.id),
    );
    const entries = row ? recordedEntries(row, sheet.months) : [];
    setHistory({
      kind: item.kind,
      person: {
        id: item.id,
        name: row?.[nameKey] || item.person,
        staffId: row?.staff_id,
        admission_no: row?.admission_no,
        [metaKey]: row?.[metaKey] || item.meta,
      },
      entries,
    });
  }

  if (!transactions.length) {
    return (
      <Card className={styles.recentPanel}>
        <div className={styles.recentHead}>
          <h3 className={styles.recentTitle}>Recent transactions</h3>
        </div>
        <EmptyState>No recorded payments yet.</EmptyState>
      </Card>
    );
  }

  return (
    <Card className={styles.recentPanel}>
      <div className={styles.recentHead}>
        <h3 className={styles.recentTitle}>Recent transactions</h3>
        {onViewAll && (
          <button type="button" className={styles.viewAll} onClick={onViewAll}>
            View all transactions
            <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className={styles.recentToolbar}>
        <label className={styles.searchField}>
          <Search size={15} aria-hidden="true" />
          <span className="sr-only">Search transactions</span>
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder="Search name, class or note"
            aria-label="Search transactions"
          />
        </label>

        <Select
          className={styles.filterSelect}
          value={kind}
          onChange={(event) => {
            setKind(event.target.value);
            setPage(1);
          }}
          aria-label="Transaction type"
        >
          <option value="all">All types</option>
          <option value="fee">Student Fee</option>
          <option value="salary">Staff Payroll</option>
        </Select>

        <Select
          className={styles.filterSelect}
          value={monthFilter}
          onChange={(event) => {
            setMonthFilter(event.target.value);
            setPage(1);
          }}
          aria-label="Transaction month"
        >
          <option value="all">All months</option>
          {months.map((item) => (
            <option key={item} value={item}>{monthShortYear(item)}</option>
          ))}
        </Select>

        <span className={styles.recordedChip}>Recorded only</span>

        {hasFilters && (
          <button type="button" className={styles.clearFilters} onClick={resetFilters}>
            Clear
          </button>
        )}

        <button type="button" className={styles.exportTransactions} onClick={handleExport}>
          <Download size={14} aria-hidden="true" />
          Export
        </button>
      </div>

      {!filtered.length ? (
        <EmptyState>No transactions match these filters.</EmptyState>
      ) : (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Type</th>
                  <th scope="col">Particulars</th>
                  <th scope="col" className={styles.numeric}>Amount</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr-only">History</span></th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((item) => {
                  const salary = item.kind === "salary";
                  return (
                    <tr key={item.key}>
                      <td className={styles.dateCell}>
                        {item.paidOn ? paidOnLabel(item.paidOn) : shortMonth(item.month)}
                      </td>
                      <td>
                        <span className={`${styles.typeBadge} ${salary ? styles.typeSalary : styles.typeFee}`}>
                          {salary ? <Wallet size={14} aria-hidden="true" /> : <Coins size={14} aria-hidden="true" />}
                          {salary ? "Staff Payroll" : "Student Fee"}
                        </span>
                      </td>
                      <td className={styles.particulars}>
                        <span className={styles.person}>{item.person}</span>
                        <span className={styles.personMeta}>
                          {[item.meta, item.note || shortMonth(item.month)].filter(Boolean).join(" · ")}
                        </span>
                      </td>
                      <td className={`${styles.numeric} ${salary ? styles.amountOut : styles.amountIn}`}>
                        {salary ? "−" : "+"}&nbsp;{formatCurrency(item.amount)}
                      </td>
                      <td>
                        <span className={styles.statusPill}>Recorded</span>
                      </td>
                      <td className={styles.actionCell}>
                        <button
                          type="button"
                          className={styles.viewButton}
                          onClick={() => openHistory(item)}
                          aria-label={`View recorded history for ${item.person}`}
                        >
                          <Eye size={16} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <AccountsPagination
            page={currentPage}
            pageSize={pageSize}
            total={filtered.length}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
          />
        </>
      )}

      <p className={styles.recentNote}>
        Recorded payments only. The service stores no receipt reference, payment
        method or due date, so those columns are omitted rather than filled in.
      </p>

      {history && (
        <PaymentHistoryDialog
          open
          onClose={() => setHistory(null)}
          person={history.person}
          kind={history.kind}
          entries={history.entries}
        />
      )}
    </Card>
  );
}
