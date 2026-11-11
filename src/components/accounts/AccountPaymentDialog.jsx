/**
 * One payment entry dialog for payroll and fees.
 *
 * It deliberately does not invent fields the service does not store: there is
 * no payment method, no transaction reference, no receipt file, and no
 * outstanding balance to compare against. What it does is exactly what the
 * service verifies: person, month, positive amount, date, remark. The error
 * text says so in plain language rather than hiding anything behind remarks.
 *
 * Duplicate submissions are prevented with a saving ref (Enter fires both the
 * key handler and the following blur), and a successful save closes the
 * dialog, refetches the grid, and reports what was recorded.
 */
import { useEffect, useRef, useState } from "react";
import Button from "../../components/ui/Button";
import { ErrorBanner, Spinner } from "../../components/ui/Primitives";
import FormField from "../../components/ui/FormField";
import {
  paymentProblem,
  todayIso,
} from "../../utils/accountsPayment";
import { formatCurrency, shortMonth } from "../../utils/accountsOverview";
import * as accountsApi from "../../api/accounts";
import { apiErrorMessage } from "../../api/client";
import styles from "./AccountPaymentDialog.module.css";

export const ACCOUNT_PAYMENT_DIALOG_ID = "account-payment-dialog";

export function AccountPaymentDialog({
  open,
  onClose,
  person,            // { id, name, label, class?, designation?, role? }
  kind,              // "salary" | "fee"
  month,             // 'YYYY-MM' — the month being paid
  outstanding = 0,   // rupees — what the page shows as recorded/not recorded, not a forecast
  onSaved,           // () => void
}) {
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(todayIso());
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const saving = useRef(false);
  const boxRef = useRef(null);
  const [preview, setPreview] = useState(null);

  const problem = paymentProblem({
    month,
    amount,
    paidOn,
  });

  useEffect(() => {
    if (!open) return;
    const first = boxRef.current?.querySelector(
      'input:not([disabled]), button:not([disabled]), select:not([disabled])',
    );
    (first || boxRef.current)?.focus();
  }, [open]);

  useEffect(() => {
    if (problem) {
      setPreview(null);
      return;
    }
    // A write here would prematurely commit, so only validate: the server is
    // the source of truth and the preview below is purely presentational.
    setPreview({
      amount: Number(amount || 0),
      paidOn,
      month,
    });
  }, [open, month, amount, paidOn, problem]);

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

  async function submit() {
    if (problem || saving.current) return;
    saving.current = true;
    setError("");
    try {
      const payload = {
        [kind === "salary" ? "staff_id" : "student_id"]: person.id,
        month,
        amount: Number(amount),
        paid_on: paidOn,
        note: note.trim() || null,
      };
      const result = kind === "salary"
        ? await accountsApi.recordSalary(payload)
        : await accountsApi.recordFee(payload);
      onSaved(result);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      saving.current = false;
    }
  }

  if (!open) return null;

  const personLine = person.label || person.name || `${person.id}`;
  const currency = formatCurrency(Number(amount) || 0);
  const outstandingLabel = formatCurrency(outstanding);

  return (
    <div className={styles.overlay} onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section ref={boxRef} className={styles.panel} role="dialog" aria-modal="true" aria-labelledby="account-payment-title">
        <div className={styles.head}>
          <div>
            <h2 id="account-payment-title" className={styles.title}>
              {kind === "salary" ? "Record salary" : "Record fee payment"}
            </h2>
            <p className={styles.sub}>
              {personLine} &nbsp;·&nbsp; {person.designation || person.class_name || ""} &nbsp;·&nbsp; {shortMonth(month)}
            </p>
          </div>
          <button type="button" className="btn ghost" onClick={onClose}>Close</button>
        </div>

        <div className={styles.body}>
          {error && <ErrorBanner message={error} />}

          <div className={styles.field}>
            <span className={styles.label}>{kind === "salary" ? "Staff ID" : "Admission / ID"}</span>
            <span className={styles.value}>{person.id}</span>
          </div>

          <div className={styles.field}>
            <span className={styles.label}>Person</span>
            <span className={styles.value}>{person.name}</span>
          </div>

          <div className={styles.field}>
            <span className={styles.label}>Month</span>
            <span className={styles.value}>{shortMonth(month)}</span>
          </div>

          <div className={styles.field}>
            <span className={styles.label}>Period shown</span>
            <span className={styles.value}>{shortMonth(month)}</span>
          </div>

          <div className={styles.field}>
            <span className={styles.label}>Outstanding (recorded vs not recorded)</span>
            <span className={styles.value}>{outstandingLabel}</span>
            <span className={styles.hint}>This counts unrecorded person-months, not an expected balance. The service holds no expected amount, so no forecast is shown.</span>
          </div>

          <FormField id="account-payment-amount" label="Amount paid">
            <input
              id="account-payment-amount"
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") submit();
                if (event.key === "Escape") onClose();
              }}
              disabled={saving.current}
              placeholder="0.00"
              aria-invalid={problem ? true : undefined}
              aria-errormessage={problem ? "account-payment-problem" : undefined}
              autoFocus
            />
            {problem && <span className={styles.problem} id="account-payment-problem">{problem}</span>}
          </FormField>

          <FormField id="account-payment-date" label="Payment date">
            <input
              id="account-payment-date"
              type="date"
              value={paidOn}
              onChange={(event) => setPaidOn(event.target.value)}
              disabled={saving.current}
              max={todayIso()}
              aria-invalid={problem && problem.includes("date") ? true : undefined}
            />
            {problem && problem.includes("date") && <span className={styles.problem}>{problem}</span>}
          </FormField>

          <FormField id="account-payment-note" label="Remark">
            <input
              id="account-payment-note"
              type="text"
              maxLength={200}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              disabled={saving.current}
              placeholder="salary for July, fee paid in cash"
            />
          </FormField>

          {preview && (
            <div className={styles.preview}>
              <span className={styles.previewLabel}>Preparing to record</span>
              <span className={styles.previewValue}>{currency} for {shortMonth(month)}</span>
            </div>
          )}

          <div className={styles.actions}>
            <Button variant="outline" onClick={onClose} disabled={saving.current}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" onClick={submit} loading={saving.current} disabled={saving.current || Boolean(problem)}>
              {kind === "salary" ? "Record salary" : "Record fee"}
            </Button>
          </div>
        </div>

        {saving.current && <Spinner label="Recording…" />}
      </section>
    </div>
  );
}
