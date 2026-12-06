/**
 * Shared presentational pieces for the My Reports module.
 *
 * These are intentionally dumb: they render what they are given and never
 * derive an attendance, payroll or workload figure. The report pages own the
 * data fetching and pass plain values down.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Home,
  Printer,
  Search,
  XCircle,
} from "lucide-react";
import styles from "./MyReports.module.css";

/* ---- Page scaffold ------------------------------------------------------- */
export function ReportPage({ title, subtitle, icon: Icon = CalendarDays, actions, children }) {
  return (
    <div className={styles.page}>
      <nav className={styles.breadcrumb} aria-label="Breadcrumb">
        <Link to="/teacher/dashboard" className={styles.crumbLink}>
          <Home size={13} aria-hidden="true" />
        </Link>
        <span className={styles.crumbSep}>/</span>
        <Link to="/teacher/reports" className={styles.crumbLink}>
          My Reports
        </Link>
        <span className={styles.crumbSep}>/</span>
        <span className={styles.crumbCurrent}>{title}</span>
      </nav>

      <div className={styles.headerRow}>
        <div className={styles.headerMain}>
          <span className={styles.headerIcon}>
            <Icon size={22} aria-hidden="true" />
          </span>
          <div className={styles.headerCopy}>
            <h1 className={styles.headerTitle}>{title}</h1>
            {subtitle && <p className={styles.headerSub}>{subtitle}</p>}
          </div>
        </div>
        {actions && <div className={styles.headerActions}>{actions}</div>}
      </div>

      {children}
    </div>
  );
}

/* ---- KPI card ------------------------------------------------------------ */
export function Kpi({ icon: Icon, label, value, meta, tone = "teal", accent, trend, to, onClick }) {
  const content = (
    <>
      <span className={styles.kpiIcon}>
        <Icon size={19} aria-hidden="true" />
      </span>
      <span className={styles.kpiBody}>
        <span className={styles.kpiLabel}>{label}</span>
        <span className={styles.kpiValue}>{value}</span>
        {meta && <span className={styles.kpiMeta}>{meta}</span>}
        {trend && (
          <span className={styles.kpiTrend}>
            <CheckCircle2 size={11} aria-hidden="true" />
            {trend}
          </span>
        )}
      </span>
    </>
  );

  if (to) {
    return (
      <Link to={to} className={styles.kpi} data-tone={tone} data-accent={accent} data-clickable="true">
        {content}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" className={styles.kpi} data-tone={tone} data-accent={accent} data-clickable="true" onClick={onClick}>
        {content}
      </button>
    );
  }
  return (
    <div className={styles.kpi} data-tone={tone} data-accent={accent}>
      {content}
    </div>
  );
}

/* ---- Panel --------------------------------------------------------------- */
export function Panel({ icon: Icon = CalendarDays, title, subtitle, action, className = "", children }) {
  return (
    <section className={`${styles.panel} ${className}`.trim()}>
      <header className={styles.panelHead}>
        <div className={styles.panelHeadMain}>
          {Icon && (
            <span className={styles.panelIcon}>
              <Icon size={16} aria-hidden="true" />
            </span>
          )}
          <div>
            <h2 className={styles.panelTitle}>{title}</h2>
            {subtitle && <p className={styles.panelSub}>{subtitle}</p>}
          </div>
        </div>
        {action}
      </header>
      <div className={styles.panelBody}>{children}</div>
    </section>
  );
}

/* ---- Export menu --------------------------------------------------------- */
export function ExportMenu({ onPdf, onExcel, onPrint, disabled = false, label = "Export" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  // Close menu when disabled becomes true (e.g., loading starts)
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  useEffect(() => {
    if (!open || disabled) return undefined;
    const onClick = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const run = (fn) => {
    if (disabled) return; // render-level guard: no export while loading/errored
    setOpen(false);
    fn?.();
  };

  return (
    <div className={styles.exportMenu} ref={ref}>
      <button
        type="button"
        className={`${styles.btn} ${styles.btnGhost}`}
        onClick={() => {
          if (disabled) return;
          setOpen((value) => !value);
        }}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Download size={15} aria-hidden="true" />
        {label}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {/* Render-level guard: the popover (and its enabled items) is never
          mounted while disabled, so an export cannot race a pending filtered
          request even before the close effect runs. */}
      {open && !disabled && (
        <div className={styles.exportPopover} role="menu">
          <button type="button" className={styles.exportItem} role="menuitem" onClick={() => run(onPdf)}>
            <FileText size={15} aria-hidden="true" /> Export PDF
          </button>
          <button type="button" className={styles.exportItem} role="menuitem" onClick={() => run(onExcel)}>
            <FileSpreadsheet size={15} aria-hidden="true" /> Export Excel
          </button>
          <button type="button" className={styles.exportItem} role="menuitem" onClick={() => run(onPrint)}>
            <Printer size={15} aria-hidden="true" /> Print Report
          </button>
        </div>
      )}
    </div>
  );
}

/* ---- Status badge -------------------------------------------------------- */
const BADGE_MAP = {
  Present: { cls: styles.badgeGreen, icon: CheckCircle2 },
  Paid: { cls: styles.badgeGreen, icon: CheckCircle2 },
  Approved: { cls: styles.badgeGreen, icon: CheckCircle2 },
  Absent: { cls: styles.badgeRed, icon: XCircle },
  Rejected: { cls: styles.badgeRed, icon: XCircle },
  Pending: { cls: styles.badgeAmber, icon: Clock },
  "On leave": { cls: styles.badgeAmber, icon: CalendarDays },
  "Half day": { cls: styles.badgeBlue, icon: Clock },
};

export function StatusBadge({ status }) {
  const config = BADGE_MAP[status] || { cls: styles.badgeMuted, icon: null };
  const Icon = config.icon;
  return (
    <span className={`${styles.badge} ${config.cls}`}>
      {Icon && <Icon size={11} aria-hidden="true" />}
      {status || "—"}
    </span>
  );
}

/* ---- Search box ---------------------------------------------------------- */
export function SearchBox({ value, onChange, placeholder = "Search..." }) {
  return (
    <div className={styles.searchBox}>
      <Search className={styles.searchIcon} size={15} aria-hidden="true" />
      <input
        type="search"
        className={styles.searchInput}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </div>
  );
}

/* ---- Pagination ---------------------------------------------------------- */
export function Pagination({ page, pageCount, total, pageSize, onPage }) {
  if (!total) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const pages = [];
  for (let index = 1; index <= pageCount; index += 1) pages.push(index);
  const visible = pages.filter(
    (value) => value === 1 || value === pageCount || Math.abs(value - page) <= 1,
  );

  const rendered = [];
  visible.forEach((value, index) => {
    if (index > 0 && value - visible[index - 1] > 1) rendered.push("gap");
    rendered.push(value);
  });

  return (
    <div className={styles.pagination}>
      <span className={styles.pageInfo}>
        Showing {from}–{to} of {total} records
      </span>
      <div className={styles.pageBtns}>
        <button
          type="button"
          className={styles.pageBtn}
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft size={15} aria-hidden="true" />
        </button>
        {rendered.map((item, index) =>
          item === "gap" ? (
            <span key={`gap-${index}`} className={styles.pageInfo}>
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              className={`${styles.pageBtn} ${item === page ? styles.pageBtnActive : ""}`.trim()}
              onClick={() => onPage(item)}
              aria-current={item === page ? "page" : undefined}
            >
              {item}
            </button>
          ),
        )}
        <button
          type="button"
          className={styles.pageBtn}
          onClick={() => onPage(page + 1)}
          disabled={page >= pageCount}
          aria-label="Next page"
        >
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/* ---- States -------------------------------------------------------------- */
export function ReportSkeleton({ kpis = 6 }) {
  return (
    <div className={styles.skeletonWrap} aria-hidden="true">
      <div className={styles.skeletonKpis} style={{ gridTemplateColumns: `repeat(${kpis}, minmax(0, 1fr))` }}>
        {Array.from({ length: kpis }).map((_, index) => (
          <div key={index} className={`${styles.skeleton} ${styles.skeletonKpi}`} />
        ))}
      </div>
      <div className={`${styles.skeleton} ${styles.skeletonPanel}`} />
      <div className={`${styles.skeleton} ${styles.skeletonPanel}`} />
    </div>
  );
}

export function ErrorState({ message }) {
  return (
    <div className={styles.errorState}>
      <AlertTriangle size={17} aria-hidden="true" />
      {message || "Could not load this report. Please try again."}
    </div>
  );
}

export function EmptyReport({ icon: Icon = CalendarDays, title, description }) {
  return (
    <div className={styles.emptyState}>
      <span className={styles.emptyIcon}>
        <Icon size={22} aria-hidden="true" />
      </span>
      <p className={styles.emptyTitle}>{title || "Nothing to show yet"}</p>
      <p className={styles.emptyDesc}>{description}</p>
    </div>
  );
}
