/**
 * Payment history for one person.
 *
 * Salary has no dedicated history endpoint, so its entries come from the
 * salary sheet's month map. Fees can use studentFeeHistory, which returns
 * every recorded deposit for the student. Both arrive here as the same shape:
 * { month, amount, paidOn, note } per recorded month, newest first.
 */
import { useEffect, useRef } from "react";
import Button from "../../components/ui/Button";
import { formatCurrency, shortMonth } from "../../utils/accountsOverview";
import styles from "./PaymentHistoryDialog.module.css";

export function PaymentHistoryDialog({
  open,
  onClose,
  person,
  kind,        // "salary" | "fee"
  entries,     // { month, amount, paidOn, note }[]
  onExport,    // () => void
}) {
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const first = boxRef.current?.querySelector(
      'input:not([disabled]), button:not([disabled])',
    );
    (first || boxRef.current)?.focus();
  }, [open]);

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

  const total = entries?.reduce((sum, entry) => sum + Number(entry.amount || 0), 0) || 0;

  if (!open) return null;

  const kindLabel = kind === "salary" ? "Salary payments" : "Fee payments";

  return (
    <div className={styles.overlay} onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section ref={boxRef} className={styles.panel} role="dialog" aria-modal="true" aria-labelledby="payment-history-title">
        <div className={styles.head}>
          <div>
            <h2 id="payment-history-title" className={styles.title}>
              {kindLabel} for {person.name}
            </h2>
            <p className={styles.sub}>
              {person.designation || person.class_name || ""} &nbsp;·&nbsp; {formatCurrency(total)} across {entries?.length || 0} recorded payment{entries?.length !== 1 ? "s" : ""}
            </p>
          </div>
          <button type="button" className="btn ghost" onClick={onClose}>Close</button>
        </div>

        <div className={styles.body}>
          {entries && entries.length === 0 && (
            <div className={styles.empty}>
              No recorded {kindLabel.toLowerCase()}.
            </div>
          )}

          {entries && entries.length > 0 && (
            <>
              <div className={styles.actions}>
                <button
                  type="button"
                  className="btn outline sm"
                  onClick={onExport}
                  aria-label={`Export ${kindLabel} for ${person.name}`}
                >
                  Export history
                </button>
              </div>
              <div className={styles.list}>
                {entries.map((entry) => (
                  <div key={`${person.id}-${entry.month}`} className={styles.row}>
                    <span className={styles.month}>{shortMonth(entry.month)}</span>
                    <span className={styles.amount}>{formatCurrency(entry.amount)}</span>
                    {entry.paidOn && (
                      <span className={styles.date}>{entry.paidOn}</span>
                    )}
                    {entry.note && (
                      <span className={styles.note}>{entry.note}</span>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className={styles.foot}>
          <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
      </section>
    </div>
  );
}
