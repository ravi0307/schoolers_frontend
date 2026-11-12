/**
 * Payment history for one person, as a right-hand drawer.
 *
 * Salary has no dedicated history endpoint, so its entries come from the
 * salary sheet's month map. Fees can use studentFeeHistory, which returns every
 * recorded deposit for the student. Both arrive here as the same shape:
 * { month, amount, paidOn, note } per recorded entry, newest first.
 *
 * The service stores no expected amount, no payment method and no receipt, so
 * the drawer shows only what was recorded: the amount, the month it belongs to,
 * the day it was paid and the note. No balance, status or reference is derived.
 */
import { useEffect, useRef } from "react";
import {
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Download,
  NotebookPen,
  Plus,
  Wallet,
  X,
} from "lucide-react";
import Button from "../../components/ui/Button";
import {
  formatCount,
  formatCurrency,
  paidOnLabel,
  shortMonth,
} from "../../utils/accountsOverview";
import styles from "./PaymentHistoryDialog.module.css";

function initials(name) {
  return String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "—";
}

/** "Oct 2026" for a "2026-10" month, so the entry names its own period. */
function monthLabel(month) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(month || ""));
  return match ? `${shortMonth(month)} ${match[1]}` : String(month || "—");
}

/** The identifying line under the name, built only from real row fields. */
function personMeta(person, kind) {
  if (kind === "salary") {
    return [
      person.staffId ? `Staff ID ${person.staffId}` : "",
      person.designation || "",
    ].filter(Boolean).join(" · ");
  }
  return [person.admission_no || "", person.class_name || ""]
    .filter(Boolean)
    .join(" · ");
}

export function PaymentHistoryDialog({
  open,
  onClose,
  person,
  kind,        // "salary" | "fee"
  entries,     // { month, amount, paidOn, note }[]
  onExport,    // () => void
  onRecord,    // () => void — opens the record-payment flow for this person
}) {
  const boxRef = useRef(null);
  const list = entries || [];

  const total = list.reduce(
    (sum, entry) => sum + Number(entry.amount || 0),
    0,
  );

  // Where salary has one entry per month, a fee history can carry more than one
  // deposit in the same month, so months are counted distinctly.
  const monthCount = new Set(
    list.map((entry) => entry.month).filter(Boolean),
  ).size;

  useEffect(() => {
    if (!open) return;
    const first = boxRef.current?.querySelector(
      'input:not([disabled]), button:not([disabled])',
    );
    (first || boxRef.current)?.focus();
  }, [open]);

  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    if (!open) return undefined;
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    function trap(event) {
      if (event.key !== "Tab") return;
      const box = boxRef.current;
      if (!box) return;
      const focusable = [...box.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )].filter((element) => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        box.focus();
      } else if (event.shiftKey && (document.activeElement === first || document.activeElement === box)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === box)) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", trap);
    return () => document.removeEventListener("keydown", trap);
  }, []);

  // A drawer owns the viewport while it is open; the page behind it must not
  // scroll on a wheel or a touch drag.
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!open) return null;

  const kindLabel = kind === "salary" ? "Salary" : "Fee";
  const hasEntries = list.length > 0;
  const meta = personMeta(person, kind);
  const fallbackMeta = kind === "salary" ? "Staff member" : "Student";

  return (
    <>
      <div className={styles.backdrop} onClick={onClose} aria-hidden="true" />
      <aside
        ref={boxRef}
        className={styles.drawer}
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-history-title"
        tabIndex={-1}
      >
        <header className={styles.head}>
          <div className={styles.headTop}>
            <div className={styles.headCopy}>
              <h2 id="payment-history-title" className={styles.title}>
                Payment History
              </h2>
              <span className={styles.kicker}>
                {kind === "salary" ? "Staff salary" : "Student fees"}
              </span>
            </div>
            <button
              type="button"
              className={styles.close}
              onClick={onClose}
              aria-label="Close payment history"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <div className={styles.person}>
            <span className={styles.avatar} aria-hidden="true">
              {initials(person.name)}
            </span>
            <div className={styles.personCopy}>
              <h3 className={styles.personName}>{person.name}</h3>
              <p className={styles.personMeta}>{meta || fallbackMeta}</p>
            </div>
            <span className={`${styles.chip} ${hasEntries ? styles.chipOk : styles.chipMuted}`}>
              {hasEntries
                ? <CheckCircle2 size={13} aria-hidden="true" />
                : <Wallet size={13} aria-hidden="true" />}
              {hasEntries ? "Recorded" : "No entries"}
            </span>
          </div>

          <dl className={styles.summary}>
            <div className={styles.summaryItem}>
              <dt className={styles.summaryLabel}>Recorded total</dt>
              <dd className={styles.summaryValue}>{formatCurrency(total)}</dd>
            </div>
            <div className={styles.summaryItem}>
              <dt className={styles.summaryLabel}>Payments</dt>
              <dd className={styles.summaryValue}>{formatCount(list.length)}</dd>
            </div>
            <div className={styles.summaryItem}>
              <dt className={styles.summaryLabel}>Months recorded</dt>
              <dd className={styles.summaryValue}>{formatCount(monthCount)}</dd>
            </div>
          </dl>

          <p className={styles.disclaimer}>
            Recorded payments only. The service holds no expected amount, so no
            balance is shown.
          </p>
        </header>

        <div className={styles.body}>
          <div className={styles.bodyHead}>
            <span className={styles.sectionLabel}>
              {hasEntries ? "Newest first" : "History"}
            </span>
            {onExport && (
              <button
                type="button"
                className={`btn outline sm ${styles.exportButton}`.trim()}
                onClick={onExport}
                aria-label={`Export ${kindLabel} history for ${person.name}`}
              >
                <Download size={14} aria-hidden="true" />
                Export history
              </button>
            )}
          </div>

          {!hasEntries && (
            <div className={styles.empty}>
              <span className={styles.emptyIcon} aria-hidden="true">
                <Wallet size={20} />
              </span>
              <p className={styles.emptyTitle}>No recorded payments</p>
              <p className={styles.emptyText}>
                This {kind === "salary" ? "staff member" : "student"} has no
                recorded {kindLabel.toLowerCase()} entry in the reporting window.
              </p>
            </div>
          )}

          {hasEntries && (
            <div className={styles.entries}>
              {list.map((entry, index) => (
                <article key={`${entry.month}-${index}`} className={styles.entry}>
                  <div className={styles.entryTop}>
                    <span className={styles.entryAmount}>
                      {formatCurrency(entry.amount)}
                    </span>
                    <span className={styles.entryBadge}>Recorded</span>
                  </div>
                  <dl className={styles.entryMeta}>
                    <div className={styles.metaRow}>
                      <dt><CalendarRange size={15} aria-hidden="true" /></dt>
                      <dd>For {monthLabel(entry.month)}</dd>
                    </div>
                    <div className={styles.metaRow}>
                      <dt><CalendarDays size={15} aria-hidden="true" /></dt>
                      <dd>
                        {entry.paidOn
                          ? paidOnLabel(entry.paidOn)
                          : "Paid date not recorded"}
                      </dd>
                    </div>
                    {entry.note && (
                      <div className={styles.metaRow}>
                        <dt><NotebookPen size={15} aria-hidden="true" /></dt>
                        <dd>{entry.note}</dd>
                      </div>
                    )}
                  </dl>
                </article>
              ))}
            </div>
          )}
        </div>

        <footer className={styles.foot}>
          <Button variant="outline" onClick={onClose}>Close</Button>
          {onRecord && (
            <Button variant="teal" onClick={onRecord}>
              <Plus size={16} aria-hidden="true" />
              Record payment
            </Button>
          )}
        </footer>
      </aside>
    </>
  );
}
