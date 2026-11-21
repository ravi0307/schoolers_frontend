import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  CalendarPlus,
  Download,
  FileText,
  Info,
  Paperclip,
  X,
} from "lucide-react";
import PilotShell from "../../components/layout/PilotShell";
import PageHeader from "../../components/ui/PageHeader";
import { useApi } from "../../hooks/useApi";
import * as leaveApi from "../../api/leave";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import DatePicker from "../../components/ui/DatePicker";
import { apiErrorMessage, resolveMediaUrl } from "../../api/client";
import styles from "./PilotLeave.module.css";

/**
 * Leave Request: a pilot files one request and reads the history beside it.
 *
 * The left card is the submission form; the right card is the pilot's own
 * request history with a status filter. Selecting a row opens a right-side
 * drawer with the request and approval details.
 */

const LEAVE_TYPES = [
  "Sick Leave",
  "Medical Leave",
  "Personal Leave",
  "Casual Leave",
  "Other",
];

const STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "Approved", label: "Approved" },
  { value: "Pending", label: "Pending" },
  { value: "Rejected", label: "Rejected" },
];

const MAX_REASON = 250;

const EMPTY_LEAVES = [];

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function dateRange(from, to) {
  const start = formatDate(from);
  const end = formatDate(to);
  if (start === "—" && end === "—") return "—";
  if (start === end) return start;
  return `${start} – ${end}`;
}

/** Inclusive day count: a one-day leave is 1, not 0. */
function countDays(from, to) {
  if (!from || !to) return 0;
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  const days = Math.round((end - start) / 86400000) + 1;
  return days > 0 ? days : 0;
}

function dayLabel(value) {
  return `${value} ${value === 1 ? "day" : "days"}`;
}

function statusClass(status) {
  if (status === "Approved") return styles.statusApproved;
  if (status === "Rejected") return styles.statusRejected;
  return styles.statusPending;
}

function typeLabel(leave) {
  return leave.leave_type || "Leave";
}

function attachmentLabel(url) {
  const filename = String(url || "").split("/").pop() || "";
  const ext = filename.includes(".") ? filename.split(".").pop().toUpperCase() : "";
  return ext ? `Leave attachment (${ext})` : "Leave attachment";
}

/**
 * Right-side drawer shell. Closes on Escape or a backdrop click, locks
 * background scroll while open, and traps keyboard focus within the panel.
 */
function LeaveDetailsDrawer({ onClose, children }) {
  const closeRef = useRef(null);
  const panelRef = useRef(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement;
    document.body.style.overflow = "hidden";

    const panel = panelRef.current;
    closeRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key === "Tab") {
        const focusable = panel?.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey) {
          if (document.activeElement === first) {
            event.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [onClose]);

  return (
    <>
      <div className={styles.drawerBackdrop} onClick={onClose} aria-hidden="true" />
      <aside
        ref={panelRef}
        className={styles.drawerPanel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pilot-leave-drawer-title"
      >
        <div className={styles.drawerTop}>
          <h2 id="pilot-leave-drawer-title" className={styles.drawerTitle}>
            Leave Request Details
          </h2>
          <button
            type="button"
            ref={closeRef}
            className={styles.drawerClose}
            onClick={onClose}
            aria-label="Close leave request details"
          >
            <X size={20} />
          </button>
        </div>
        <div className={styles.drawerScroll} tabIndex={0}>{children}</div>
      </aside>
    </>
  );
}

function LeaveDetails({ leave }) {
  const days = countDays(leave.from_date, leave.to_date);
  const approved = leave.status === "Approved";
  const reviewerLabel = approved ? "Approved By" : "Reviewed By";
  const reviewedOnLabel = approved ? "Approved On" : "Reviewed On";

  return (
    <div className={styles.drawerBody}>
      <div className={styles.identity}>
        <span className={styles.identityTile} aria-hidden="true">
          <CalendarDays size={20} />
        </span>
        <div className={styles.identityText}>
          <b className={styles.identityRange}>
            {dateRange(leave.from_date, leave.to_date)}
          </b>
          <span className={styles.identityMeta}>
            {typeLabel(leave)} · {dayLabel(days)}
          </span>
        </div>
        <span className={`${styles.statusPill} ${statusClass(leave.status)}`}>
          {leave.status}
        </span>
      </div>

      <section className={styles.section} aria-label="Request information">
        <h3 className={styles.sectionLabel}>Request Information</h3>
        <dl className={styles.infoGrid}>
          <div className={styles.infoCell}>
            <dt className={styles.infoLabel}>Leave Type</dt>
            <dd className={styles.infoValue}>{typeLabel(leave)}</dd>
          </div>
          <div className={styles.infoCell}>
            <dt className={styles.infoLabel}>Number of Days</dt>
            <dd className={styles.infoValue}>{dayLabel(days)}</dd>
          </div>
          <div className={`${styles.infoCell} ${styles.infoCellWide}`}>
            <dt className={styles.infoLabel}>Date Range</dt>
            <dd className={styles.infoValue}>
              {dateRange(leave.from_date, leave.to_date)}
            </dd>
          </div>
          <div className={`${styles.infoCell} ${styles.infoCellWide}`}>
            <dt className={styles.infoLabel}>Reason</dt>
            <dd className={`${styles.infoValue} ${styles.reasonValue}`}>
              {leave.reason || "—"}
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.section} aria-label="Approval information">
        <h3 className={styles.sectionLabel}>Approval Information</h3>
        {leave.status === "Pending" ? (
          <p className={styles.pendingNote} role="note">
            <Info size={15} aria-hidden="true" />
            <span>This request is awaiting review by your school admin.</span>
          </p>
        ) : (
          <dl className={styles.infoGrid}>
            <div className={styles.infoCell}>
              <dt className={styles.infoLabel}>Status</dt>
              <dd className={styles.infoValue}>
                <span className={`${styles.statusPill} ${statusClass(leave.status)}`}>
                  {leave.status}
                </span>
              </dd>
            </div>
            <div className={styles.infoCell}>
              <dt className={styles.infoLabel}>{reviewerLabel}</dt>
              <dd className={styles.infoValue}>{leave.reviewed_by || "—"}</dd>
            </div>
            <div className={`${styles.infoCell} ${styles.infoCellWide}`}>
              <dt className={styles.infoLabel}>{reviewedOnLabel}</dt>
              <dd className={styles.infoValue}>{formatDateTime(leave.reviewed_at)}</dd>
            </div>
            {leave.review_remark && (
              <div className={`${styles.infoCell} ${styles.infoCellWide}`}>
                <dt className={styles.infoLabel}>Remarks</dt>
                <dd className={`${styles.infoValue} ${styles.reasonValue}`}>
                  {leave.review_remark}
                </dd>
              </div>
            )}
          </dl>
        )}
      </section>

      {leave.attachment_url && (
        <section className={styles.section} aria-label="Attachment">
          <h3 className={styles.sectionLabel}>Attachment</h3>
          <div className={styles.attachmentBox}>
            <span className={styles.attachmentIcon} aria-hidden="true">
              <FileText size={16} />
            </span>
            <span className={styles.attachmentText}>
              <b>{attachmentLabel(leave.attachment_url)}</b>
              <span>Supporting document</span>
            </span>
            <a
              className={styles.downloadLink}
              href={resolveMediaUrl(leave.attachment_url)}
              target="_blank"
              rel="noreferrer"
            >
              <Download size={14} aria-hidden="true" />
              View
            </a>
          </div>
        </section>
      )}
    </div>
  );
}

export default function PilotLeave() {
  const toast = useToast();
  const fileInputRef = useRef(null);

  const [leaveType, setLeaveType] = useState(LEAVE_TYPES[0]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [reason, setReason] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [uploading, setUploading] = useState(false);
  const uploadGenRef = useRef(0);
  const [submitting, setSubmitting] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [openId, setOpenId] = useState(null);

  const { data, loading, error, refetch } = useApi(() => leaveApi.listMine(), []);
  const mine = useMemo(
    () => (data || EMPTY_LEAVES).filter((leave) => leave.requester_type === "Pilot"),
    [data]
  );
  const filtered = useMemo(
    () =>
      statusFilter === "all"
        ? mine
        : mine.filter((leave) => leave.status === statusFilter),
    [mine, statusFilter]
  );
  const pager = usePagination(filtered);
  const openLeave = mine.find((leave) => leave.leave_id === openId) || null;
  const closeDrawer = useCallback(() => setOpenId(null), []);
  const days = countDays(fromDate, toDate);

  function resetForm() {
    setLeaveType(LEAVE_TYPES[0]);
    setFromDate("");
    setToDate("");
    setReason("");
    setAttachment(null);
    uploadGenRef.current += 1;
  }

  async function pickAttachment(event) {
    if (submitting) {
      event.target.value = "";
      return;
    }
    const file = event.target.files?.[0];
    if (!file) return;
    const gen = ++uploadGenRef.current;
    setUploading(true);
    try {
      const { url } = await leaveApi.uploadLeaveAttachment(file);
      if (uploadGenRef.current === gen) {
        setAttachment({ url, name: file.name });
      }
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      if (uploadGenRef.current === gen) {
        setUploading(false);
      }
      event.target.value = "";
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (uploading) return;
    if (!fromDate || !toDate) {
      toast("Pick a start and end date");
      return;
    }
    if (toDate < fromDate) {
      toast("The end date must be on or after the start date");
      return;
    }
    setSubmitting(true);
    try {
      await leaveApi.createLeave({
        requester_type: "Pilot",
        requester_name: "Me",
        from_date: fromDate,
        to_date: toDate,
        reason: reason.trim() || null,
        leave_type: leaveType,
        attachment_url: attachment?.url || null,
      });
      toast("Leave request sent");
      resetForm();
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PilotShell>
      <main className={styles.page}>
        <PageHeader
          title="Leave Request"
          subtitle="Request leave for planned absence from duty."
        />

        <div className={styles.layout}>
          <section className={styles.card} aria-labelledby="new-leave-title">
            <div className={styles.cardHead}>
              <div>
                <h2 id="new-leave-title" className={styles.cardTitle}>
                  New Leave Request
                </h2>
                <p className={styles.cardHint}>
                  Fill in the details below to send a request to your school admin.
                </p>
              </div>
            </div>

            <form className={styles.form} onSubmit={submit}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="pilot-leave-type">
                  Leave Type <span className={styles.required} aria-hidden="true">*</span>
                </label>
                <select
                  id="pilot-leave-type"
                  className={styles.select}
                  value={leaveType}
                  onChange={(event) => setLeaveType(event.target.value)}
                >
                  {LEAVE_TYPES.map((type) => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </div>

              <div className={styles.row2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pilot-leave-from">
                    From Date <span className={styles.required} aria-hidden="true">*</span>
                  </label>
                  <DatePicker
                    id="pilot-leave-from"
                    type="date"
                    className={styles.input}
                    value={fromDate}
                    max={toDate || undefined}
                    onChange={(event) => setFromDate(event.target.value)}
                    aria-label="From date"
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pilot-leave-to">
                    To Date <span className={styles.required} aria-hidden="true">*</span>
                  </label>
                  <DatePicker
                    id="pilot-leave-to"
                    type="date"
                    className={styles.input}
                    value={toDate}
                    min={fromDate || undefined}
                    onChange={(event) => setToDate(event.target.value)}
                    aria-label="To date"
                  />
                </div>
              </div>

              <div className={styles.daysChip}>
                <span className={styles.daysChipLabel}>
                  <Info size={14} aria-hidden="true" />
                  Number of Days
                </span>
                <span className={styles.daysChipValue}>{dayLabel(days)}</span>
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="pilot-leave-reason">
                  Reason for Leave <span className={styles.optional}>(optional)</span>
                </label>
                <textarea
                  id="pilot-leave-reason"
                  className={styles.textarea}
                  value={reason}
                  maxLength={MAX_REASON}
                  placeholder="Provide a brief reason for your leave request..."
                  onChange={(event) => setReason(event.target.value)}
                />
                <div className={styles.counterRow}>
                  <span
                    className={`${styles.counter} ${reason.length >= MAX_REASON ? styles.counterFull : ""}`}
                    aria-hidden="true"
                  >
                    {reason.length} / {MAX_REASON}
                  </span>
                </div>
              </div>

              <div className={styles.field}>
                <span className={styles.label}>
                  Attachment <span className={styles.optional}>(optional)</span>
                </span>
                <div className={styles.attachmentRow}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,image/png,image/jpeg"
                    onChange={pickAttachment}
                    disabled={submitting}
                    hidden
                  />
                  <button
                    type="button"
                    className={styles.attachButton}
                    onClick={() => fileInputRef.current?.click()}
                    disabled={submitting || uploading}
                  >
                    <Paperclip size={15} aria-hidden="true" />
                    {uploading ? "Uploading..." : attachment ? "Replace file" : "Add supporting document"}
                  </button>
                  {attachment && (
                    <span className={styles.attachChip}>
                      <FileText size={14} aria-hidden="true" />
                      <span className={styles.attachName} title={attachment.name}>
                        {attachment.name}
                      </span>
                      <button
                        type="button"
                        className={styles.attachRemove}
                        onClick={() => setAttachment(null)}
                        aria-label={`Remove ${attachment.name}`}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  )}
                </div>
              </div>

              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={resetForm}
                  disabled={submitting || uploading}
                >
                  Clear
                </button>
                <button
                  type="submit"
                  className={styles.primary}
                  disabled={submitting || uploading}
                >
                  {submitting ? "Sending..." : uploading ? "Uploading..." : "Submit Request"}
                </button>
              </div>
            </form>
          </section>

          <section className={styles.card} aria-labelledby="leave-history-title">
            <div className={styles.historyHead}>
              <div>
                <h2 id="leave-history-title" className={styles.cardTitle}>
                  Leave History
                </h2>
                <p className={styles.cardHint}>
                  {mine.length
                    ? `${mine.length} request${mine.length === 1 ? "" : "s"} filed`
                    : "Your requests will appear here."}
                </p>
              </div>
              <label>
                <span className={styles.srOnly}>Filter by status</span>
                <select
                  className={styles.filterSelect}
                  value={statusFilter}
                  aria-label="Filter by status"
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <ErrorBanner message={error} />

            {loading ? (
              <div className={styles.state}>
                <Spinner />
              </div>
            ) : filtered.length ? (
              <>
                <ul className={styles.historyList}>
                  {pager.pageItems.map((leave) => {
                    const days = countDays(leave.from_date, leave.to_date);
                    return (
                      <li key={leave.leave_id}>
                        <button
                          type="button"
                          className={styles.historyItem}
                          onClick={() => setOpenId(leave.leave_id)}
                          aria-label={`View ${typeLabel(leave)} request for ${dateRange(leave.from_date, leave.to_date)}`}
                        >
                          <span className={styles.calTile} aria-hidden="true">
                            <CalendarDays size={18} />
                          </span>
                          <span className={styles.historyText}>
                            <span className={styles.historyRange}>
                              {dateRange(leave.from_date, leave.to_date)}
                            </span>
                            <span className={styles.historyMeta}>
                              {typeLabel(leave)} · {dayLabel(days)}
                            </span>
                          </span>
                          <span className={`${styles.statusPill} ${statusClass(leave.status)}`}>
                            {leave.status}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <Pagination {...pager} className={styles.pager} label="requests" />
              </>
            ) : (
              <div className={styles.state}>
                <CalendarPlus size={28} className={styles.stateIcon} aria-hidden="true" />
                <p>
                  {mine.length
                    ? "No requests match this status."
                    : "No leave requests yet."}
                </p>
              </div>
            )}
          </section>
        </div>
      </main>

      {openLeave && (
        <LeaveDetailsDrawer onClose={closeDrawer}>
          <LeaveDetails leave={openLeave} />
        </LeaveDetailsDrawer>
      )}
    </PilotShell>
  );
}
