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
 * dialog, refetches the grid, and reports what was recorded. When the month
 * already holds a figure the dialog says so before saving, so a correction is
 * never a silent overwrite.
 */
import { useRef, useState } from "react";
import Button from "../../components/ui/Button";
import { ErrorBanner, Spinner } from "../../components/ui/Primitives";
import FormField from "../../components/ui/FormField";
import RightDrawer from "../../components/ui/RightDrawer";
import { paymentProblem, todayIso } from "../../utils/accountsPayment";
import { formatCurrency, shortMonth } from "../../utils/accountsOverview";
import * as accountsApi from "../../api/accounts";
import { apiErrorMessage } from "../../api/client";
import styles from "./AccountPaymentDialog.module.css";

export const ACCOUNT_PAYMENT_DIALOG_ID = "account-payment-dialog";

export function AccountPaymentDialog({
  open,
  onClose,
  person,            // { id, name, label, class?, designation?, role?, recorded? }
  kind,              // "salary" | "fee"
  month,             // 'YYYY-MM' — the month being paid
  recorded = null,   // the amount already recorded for this month, if any
  onSaved,           // () => void
}) {
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(todayIso());
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const saving = useRef(false);

  const problem = paymentProblem({ month, amount, paidOn });
  const hasRecorded = recorded !== null && recorded !== undefined;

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
  const typeLine = person.designation || person.class_name || "";
  const amountValue = Number(amount) || 0;

  return (
    <RightDrawer open
      title={kind === "salary" ? "Record salary" : "Record fee payment"}
      description={[person.name, personLine, typeLine, shortMonth(month)]
        .filter(Boolean)
        .join(" · ")}
      onClose={onClose}
      closeLabel="Close payment dialog"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving.current}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" onClick={submit} loading={saving.current} disabled={saving.current || Boolean(problem)}>
            {kind === "salary" ? "Record salary" : "Record fee"}
          </Button>
        </>
      }
    >
        <div className={styles.body}>
          {error && <ErrorBanner message={error} />}

          <div className={styles.contextGrid}>
            <div className={styles.contextCard}>
              <span className={styles.contextLabel}>Currently recorded</span>
              <span className={styles.contextValue}>
                {hasRecorded ? formatCurrency(recorded) : "Nothing recorded"}
              </span>
            </div>
            <div className={styles.contextCard}>
              <span className={styles.contextLabel}>Reporting month</span>
              <span className={styles.contextValue}>{shortMonth(month) || "—"}</span>
            </div>
          </div>

          {hasRecorded && (
            <p className={styles.replaceNote} role="note">
              Saving replaces the amount already recorded for {shortMonth(month)}.
              The previous figure is not kept, so check it before saving.
            </p>
          )}

          <FormField id="account-payment-amount" label="Amount paid">
            <span className={styles.amountWrap}>
              <span className={styles.currencyPrefix} aria-hidden="true">₹</span>
              <input
                id="account-payment-amount"
                className={styles.amountInput}
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") submit();
                }}
                disabled={saving.current}
                placeholder="0.00"
                aria-invalid={problem ? true : undefined}
                aria-errormessage={problem ? "account-payment-problem" : undefined}
                autoFocus
              />
            </span>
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

          <FormField id="account-payment-note" label="Remark (optional)">
            <input
              id="account-payment-note"
              type="text"
              maxLength={200}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              disabled={saving.current}
              placeholder="Salary for this month, fee paid in cash"
            />
          </FormField>

          {!problem && (
            <div className={styles.preview}>
              <span className={styles.previewLabel}>Recording</span>
              <span className={styles.previewValue}>
                {formatCurrency(amountValue)} for {shortMonth(month)}
              </span>
            </div>
          )}
        </div>

        {saving.current && <Spinner label="Recording…" />}
    </RightDrawer>
  );
}
