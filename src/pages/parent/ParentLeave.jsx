import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ClipboardList,
  Download,
  Eye,
  FileText,
  GraduationCap,
  Hash,
  History,
  Info,
  Layers,
  LockKeyhole,
  MessageSquare,
  Paperclip,
  Search,
  Send,
  Stethoscope,
  Thermometer,
  User,
  UserRound,
  Users,
  X,
  XCircle,
} from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import FormField from "../../components/ui/FormField";
import EmptyState from "../../components/ui/EmptyState";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import DatePicker from "../../components/ui/DatePicker";
import RightDrawer from "../../components/ui/RightDrawer";
import { ErrorBanner, Spinner, initials } from "../../components/ui/Primitives";
import { useParentContext } from "../../context/ParentContext";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../context/ToastContext";
import * as leaveApi from "../../api/leave";
import * as academicsApi from "../../api/academics";
import { apiErrorMessage, resolveMediaUrl } from "../../api/client";
import { lookupOwnMeta } from "../../utils/parentLeave";
import styles from "./ParentLeave.module.css";

/**
 * Parent leave management works entirely from the parent-scoped leave service:
 * /leave/mine supplies the history and createLeave is the only write a parent
 * can make. The review API has no edit or withdraw transition, so those actions
 * stay visibly unavailable instead of pretending the request changed.
 */
const LEAVE_TYPES = [
  "Sick Leave",
  "Medical Leave",
  "Personal Leave",
  "Casual Leave",
  "Family Function",
  "Emergency Leave",
  "Other",
];

/**
 * Each leave type gets a tinted icon so a long request list stays scannable.
 * Unknown backend values fall back to the neutral "Other" treatment.
 */
const LEAVE_TYPE_META = {
  "Sick Leave": { icon: Thermometer, tone: styles.typeSick },
  "Medical Leave": { icon: Stethoscope, tone: styles.typeMedical },
  "Personal Leave": { icon: User, tone: styles.typePersonal },
  "Casual Leave": { icon: CalendarDays, tone: styles.typeCasual },
  "Family Function": { icon: Users, tone: styles.typeFamily },
  "Emergency Leave": { icon: AlertTriangle, tone: styles.typeEmergency },
  Other: { icon: FileText, tone: styles.typeOther },
};

function leaveTypeMeta(type) {
  // Backend values are untrusted: inherited keys such as "constructor" must
  // fall back to the neutral type instead of resolving to Object.
  return lookupOwnMeta(LEAVE_TYPE_META, type, LEAVE_TYPE_META.Other);
}

const STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "Approved", label: "Approved" },
  { value: "Pending", label: "Pending" },
  { value: "Rejected", label: "Rejected" },
  { value: "Cancelled", label: "Cancelled" },
];

const PAGE_SIZE_OPTIONS = [5, 10, 25];
const MAX_REASON = 250;
const EMPTY_LEAVES = [];
const EMPTY_KIDS = [];

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function parseDate(value) {
  if (!value) return null;
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDate(value) {
  const date = parseDate(value);
  if (!date) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatDate(value);
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function displayRequestId(leaveId) {
  if (leaveId == null) return "—";
  return `LV-${String(leaveId).padStart(4, "0")}`;
}

function dateRange(from, to) {
  const start = formatDate(from);
  const end = formatDate(to);
  if (start === "—" && end === "—") return "—";
  return start === end ? start : `${start} – ${end}`;
}

/** Inclusive calendar count, matching the leave service which stores dates only. */
function calendarDays(from, to) {
  const start = parseDate(from);
  const end = parseDate(to);
  if (!start || !end) return 0;
  const days = Math.round((end - start) / 86400000) + 1;
  return days > 0 ? days : 0;
}

function leaveDays(from, to, duration = "Full Day") {
  const factor = duration === "Half Day" ? 0.5 : 1;
  return calendarDays(from, to) * factor;
}

function formatDays(value) {
  if (!Number.isFinite(value)) return "0";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function dayLabel(value) {
  const label = formatDays(value);
  return `${label} ${value === 1 ? "day" : "days"}`;
}

function leaveTypeLabel(leave) {
  return leave?.leave_type || "Leave";
}

function statusClass(status) {
  if (status === "Approved") return styles.statusApproved;
  if (status === "Pending") return styles.statusPending;
  if (status === "Rejected") return styles.statusRejected;
  return styles.statusCancelled;
}

function attachmentFilename(url) {
  return String(url || "").split("/").pop() || "Leave attachment";
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "Unknown size";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function eachDateIso(from, to) {
  const start = parseDate(from);
  const end = parseDate(to);
  if (!start || !end || start > end) return [];
  const dates = [];
  const cursor = new Date(start);
  // A guard keeps a malformed backend row from freezing the browser.
  for (let index = 0; index < 366 && cursor <= end; index += 1) {
    dates.push(isoDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

function dateOverlaps(leave, start, end) {
  if (!start || !end || !leave?.from_date || !leave?.to_date) return false;
  return leave.from_date <= end && leave.to_date >= start;
}

/** Prefer the backend student ID; use the name only for legacy leave rows. */
function leaveBelongsToChild(leave, child, kids) {
  if (!child || leave?.requester_type !== "Student") return false;
  if (leave.student_id != null) {
    return String(leave.student_id) === String(child.student_id);
  }
  const duplicateName = (kids || []).some(
    (kid) => String(kid.student_id) !== String(child.student_id) && kid.name === child.name
  );
  return !duplicateName && leave.requester_name === child.name;
}

function childForLeave(leave, kids, fallback = null) {
  if (!leave) return fallback;
  if (leave.student_id != null) {
    return kids.find((kid) => String(kid.student_id) === String(leave.student_id)) || fallback;
  }
  const matches = kids.filter((kid) => kid.name === leave.requester_name);
  return matches.length === 1 ? matches[0] : fallback;
}

function academicYearLabel(year) {
  if (year?.name) return year.name;
  const start = parseDate(year?.start_date);
  const end = parseDate(year?.end_date);
  if (!start || !end) return "Academic year";
  return `${start.getFullYear()} – ${end.getFullYear()}`;
}

/** April–March academic years: Jan–Mar belongs to the previous calendar year. */
function academicStartYear(date) {
  return date.getMonth() < 3 ? date.getFullYear() - 1 : date.getFullYear();
}

function yearOptionsFrom(source, leaves) {
  const options = new Map();
  for (const year of Array.isArray(source) ? source : []) {
    if (!year?.year_id || !year?.start_date || !year?.end_date) continue;
    options.set(String(year.year_id), {
      id: String(year.year_id),
      label: academicYearLabel(year),
      start_date: year.start_date,
      end_date: year.end_date,
    });
  }
  for (const leave of leaves) {
    const from = parseDate(leave?.from_date);
    if (!from) continue;
    // Cover every academic year the request overlaps; a range crossing 31 Mar
    // must be selectable in both years, not only the year it started in.
    const to = parseDate(leave?.to_date) || from;
    const firstYear = academicStartYear(from);
    const lastYear = Math.max(firstYear, academicStartYear(to));
    for (let startYear = firstYear; startYear <= lastYear; startYear += 1) {
      const id = String(startYear);
      if (options.has(id)) continue;
      options.set(id, {
        id,
        label: `${startYear} – ${startYear + 1}`,
        start_date: `${startYear}-04-01`,
        end_date: `${startYear + 1}-03-31`,
      });
    }
  }
  return [...options.values()].sort((a, b) => b.start_date.localeCompare(a.start_date));
}

function leaveInYear(leave, year) {
  if (!year) return true;
  return dateOverlaps(leave, year.start_date, year.end_date);
}

/** Count only the part of a cross-year request that falls inside the filter. */
function leaveDaysInYear(leave, year) {
  if (!year) return leaveDays(leave.from_date, leave.to_date);
  const from = leave.from_date > year.start_date ? leave.from_date : year.start_date;
  const to = leave.to_date < year.end_date ? leave.to_date : year.end_date;
  return leaveDays(from, to);
}

function buildActivity(leaves) {
  return leaves
    .flatMap((leave) => {
      const range = dateRange(leave.from_date, leave.to_date);
      const label = leaveTypeLabel(leave);
      const id = displayRequestId(leave.leave_id);
      const events = [];
      if (leave.created_at) {
        events.push({
          id: `${leave.leave_id}-submitted`,
          kind: "submitted",
          title: "Leave Request Submitted",
          description: `${label} (${id}) for ${range} has been submitted.`,
          at: leave.created_at,
          icon: Send,
        });
      }
      if (leave.status === "Approved" || leave.status === "Rejected") {
        events.push({
          id: `${leave.leave_id}-reviewed`,
          kind: leave.status.toLowerCase(),
          title: leave.status === "Approved" ? "Leave Approved" : "Leave Rejected",
          description:
            leave.status === "Approved"
              ? `${label} (${id}) for ${range} has been approved.`
              : `${label} (${id}) for ${range} was not approved.`,
          at: leave.reviewed_at || leave.created_at,
          remark: leave.review_remark,
          icon: leave.status === "Approved" ? CheckCircle2 : XCircle,
        });
      }
      return events;
    })
    .filter((event) => event.at)
    .sort((a, b) => new Date(b.at) - new Date(a.at));
}

function emptyForm(child) {
  return {
    studentId: child?.student_id ?? "",
    leaveType: LEAVE_TYPES[0],
    duration: "Full Day",
    fromDate: "",
    toDate: "",
    reason: "",
    attachment: null,
  };
}

function formFromLeave(leave, kids) {
  const child = childForLeave(leave, kids);
  return {
    studentId: child?.student_id ?? "",
    leaveType: leave?.leave_type || LEAVE_TYPES[0],
    duration: "Full Day",
    fromDate: leave?.from_date || "",
    toDate: leave?.to_date || "",
    reason: leave?.reason || "",
    attachment: leave?.attachment_url
      ? { url: leave.attachment_url, name: attachmentFilename(leave.attachment_url), size: null }
      : null,
  };
}

/**
 * Leave Management's drawer is the shared Parent Portal drawer shell. Apply,
 * View and Edit all render through it, so focus handling, Escape and the
 * sticky footer behave identically to Transport History's Trip Details.
 */
function LeaveDrawer({
  mode,
  request,
  title: titleOverride,
  subtitle: subtitleOverride,
  onClose,
  onBeforeClose,
  children,
  footer,
}) {
  const title =
    titleOverride ??
    (mode === "apply"
      ? "Apply for Leave"
      : mode === "edit"
        ? `Edit ${displayRequestId(request?.leave_id)}`
        : `Leave Request ${displayRequestId(request?.leave_id)}`);
  const subtitle =
    subtitleOverride ??
    (mode === "apply"
      ? "Submit a new leave request for your child."
      : mode === "edit"
        ? "The original request stays unchanged."
        : `Submitted ${formatDateTime(request?.created_at)}`);

  return (
    <RightDrawer
      open
      title={title}
      description={subtitle}
      icon={mode === "apply" ? <CalendarPlus size={20} /> : <CalendarDays size={20} />}
      onClose={onClose}
      onBeforeClose={onBeforeClose}
      footer={footer}
    >
      {children}
    </RightDrawer>
  );
}

function LeaveForm({
  mode,
  form,
  errors,
  kids,
  holidays,
  uploading,
  onSubmit,
  onFieldChange,
  onAttachment,
  onRemoveAttachment,
}) {
  const fileInputRef = useRef(null);
  const dates = eachDateIso(form.fromDate, form.toDate);
  const holidaySet = useMemo(
    () => new Set((holidays || []).map((holiday) => holiday?.holiday_date).filter(Boolean)),
    [holidays]
  );
  const weekendCount = dates.filter((iso) => {
    const date = parseDate(iso);
    return date && (date.getDay() === 0 || date.getDay() === 6);
  }).length;
  const holidayCount = dates.filter((iso) => holidaySet.has(iso)).length;
  const days = leaveDays(form.fromDate, form.toDate, form.duration);
  const student = kids.find((kid) => kid.student_id === form.studentId);
  const typeMeta = leaveTypeMeta(form.leaveType);
  const TypeIcon = typeMeta.icon;

  return (
    <form id="parent-leave-form" className={styles.form} onSubmit={onSubmit} noValidate>
      {mode === "edit" && (
        <p className={styles.readOnlyNote} role="note">
          <LockKeyhole size={16} aria-hidden="true" />
          <span>
            The leave service has no edit write, so this request is shown exactly as
            submitted. Its ID, child link and review record are preserved.
          </span>
        </p>
      )}

      <FormField id="parent-leave-student" label="Student" required error={errors.studentId}>
        <div className={styles.studentCard}>
          <span className={styles.studentAvatar} aria-hidden="true">
            {initials(student?.name || "?")}
          </span>
          <select
            id="parent-leave-student"
            className={styles.studentSelect}
            value={form.studentId || ""}
            onChange={(event) =>
              onFieldChange(
                "studentId",
                event.target.value === "" ? "" : Number(event.target.value)
              )
            }
            disabled={mode === "edit"}
          >
            {!student && <option value="">Select a child</option>}
            {kids.map((kid) => (
              <option key={kid.student_id} value={kid.student_id}>
                {kid.name} · {kid.class_name || `Class ${kid.class_id}`}
              </option>
            ))}
          </select>
          <ChevronDown size={16} className={styles.studentChevron} aria-hidden="true" />
        </div>
      </FormField>

      <FormField id="parent-leave-type" label="Leave Type" required error={errors.leaveType}>
        <div className={styles.selectWrap}>
          <span className={`${styles.selectIcon} ${typeMeta.tone}`} aria-hidden="true">
            <TypeIcon size={16} />
          </span>
          <select
            id="parent-leave-type"
            className={`${styles.input} ${styles.selectWithIcon}`}
            value={form.leaveType}
            onChange={(event) => onFieldChange("leaveType", event.target.value)}
            disabled={mode === "edit"}
          >
            {LEAVE_TYPES.map((type) => (
              <option key={type} value={type}>{type}</option>
            ))}
            {form.leaveType && !LEAVE_TYPES.includes(form.leaveType) && (
              <option value={form.leaveType}>{form.leaveType}</option>
            )}
          </select>
        </div>
      </FormField>

      <fieldset className={styles.durationField}>
        <legend className={styles.legend}>Duration <span className={styles.required} aria-hidden="true">*</span></legend>
        <div className={styles.segmented}>
          {["Full Day", "Half Day"].map((duration) => (
            <label key={duration} className={styles.segment}>
              <input
                type="radio"
                className={styles.segmentInput}
                name="leave-duration"
                value={duration}
                checked={form.duration === duration}
                onChange={() => onFieldChange("duration", duration)}
                disabled={mode === "edit"}
              />
              <span>{duration}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className={styles.formGrid}>
        <FormField id="parent-leave-from" label="From Date" required error={errors.fromDate}>
          <DatePicker
            id="parent-leave-from"
            type="date"
            className={styles.input}
            value={form.fromDate}
            max={form.toDate || undefined}
            disabled={mode === "edit"}
            onChange={(event) => onFieldChange("fromDate", event.target.value)}
          />
        </FormField>
        <FormField id="parent-leave-to" label="To Date" required error={errors.toDate}>
          <DatePicker
            id="parent-leave-to"
            type="date"
            className={styles.input}
            value={form.toDate}
            min={form.fromDate || undefined}
            disabled={mode === "edit"}
            onChange={(event) => onFieldChange("toDate", event.target.value)}
          />
        </FormField>
      </div>

      <div className={styles.daysSummary} role="status">
        <span className={styles.daysSummaryLabel}>
          <CalendarDays size={16} aria-hidden="true" />
          Total Leave Days
        </span>
        <strong className={styles.daysSummaryValue}>{dayLabel(days)}</strong>
      </div>
      <p className={styles.daysHint} role="note">
        The school receives only the selected dates. Half Day is a preview of the
        leave-day count; the saved request remains date-based.
      </p>
      {form.fromDate && form.toDate && (weekendCount > 0 || holidayCount > 0) && (
        <p className={styles.daysHint}>
          This range includes {weekendCount > 0 ? `${weekendCount} weekend date${weekendCount === 1 ? "" : "s"}` : ""}
          {weekendCount > 0 && holidayCount > 0 ? " and " : ""}
          {holidayCount > 0 ? `${holidayCount} school holiday${holidayCount === 1 ? "" : "s"}` : ""}.
          The leave service records the dates exactly as entered.
        </p>
      )}

      <div className={styles.formDivider} aria-hidden="true" />

      <div className={styles.reasonField}>
        <FormField id="parent-leave-reason" label="Reason" required error={errors.reason}>
          <textarea
            id="parent-leave-reason"
            className={styles.textarea}
            value={form.reason}
            maxLength={MAX_REASON}
            rows={4}
            placeholder="e.g. Attending a family event."
            disabled={mode === "edit"}
            onChange={(event) => onFieldChange("reason", event.target.value)}
            aria-describedby="parent-leave-reason-counter"
          />
        </FormField>
        <div className={styles.counterRow}>
          <span
            id="parent-leave-reason-counter"
            className={`${styles.counter} ${form.reason.length >= MAX_REASON ? styles.counterFull : ""}`}
          >
            {form.reason.length} / {MAX_REASON}
          </span>
        </div>
      </div>

      <div className={styles.attachmentField}>
        <span className={styles.fieldLabel}>Supporting Document <span className={styles.optional}>(optional)</span></span>
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.doc,.docx,image/png,image/jpeg"
          className={styles.visuallyHidden}
          onChange={onAttachment}
          disabled={mode === "edit" || uploading}
          tabIndex={-1}
        />
        <div className={styles.attachmentRow}>
          <span className={styles.attachmentIcon} aria-hidden="true">
            <Paperclip size={16} />
          </span>
          <div className={styles.attachmentCopy}>
            <b title={form.attachment?.name || ""}>
              {form.attachment ? form.attachment.name : "No file attached"}
            </b>
            <small>
              {form.attachment
                ? formatFileSize(form.attachment.size)
                : "PDF, DOC, PNG or JPG"}
            </small>
          </div>
          {mode !== "edit" && (
            <button
              type="button"
              className={styles.browseButton}
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? "Uploading..." : form.attachment ? "Replace" : "Choose File"}
            </button>
          )}
          {form.attachment && mode !== "edit" && (
            <button
              type="button"
              className={styles.attachmentRemove}
              onClick={onRemoveAttachment}
              aria-label={`Remove ${form.attachment.name}`}
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

function StatusPill({ status }) {
  return <span className={`${styles.statusPill} ${statusClass(status)}`}>{status || "Pending"}</span>;
}

/**
 * Leave Details mirrors the Transport History trip drawer: a summary hero,
 * student card, labelled information grid, a railed timeline and a remarks
 * list. Every value comes from the parent-scoped leave record or the parent
 * context child — no fabricated values and no review writes.
 */
function LeaveDetails({ leave, child }) {
  const days = countOrFallback(leave);
  const decided = leave.status === "Approved" || leave.status === "Rejected";
  const cancelled = leave.status === "Cancelled";
  const timelineState = leave.status === "Approved"
    ? "approved"
    : leave.status === "Rejected"
      ? "rejected"
      : cancelled
        ? "cancelled"
        : "review";
  const photo = resolveMediaUrl(child?.photo_url);
  const studentName = child?.name || leave.requester_name || "Student name not recorded";
  const events = [
    {
      key: "submitted",
      label: "Submitted",
      status: "Completed",
      tone: "success",
      time: formatDateTime(leave.created_at),
    },
    {
      key: "review",
      label: cancelled ? "Request Cancelled" : "Under Review",
      status: cancelled ? "Cancelled" : decided ? "Completed" : "In progress",
      tone: cancelled ? "muted" : decided ? "success" : "warning",
      time: cancelled ? "Request no longer active" : decided ? "Decision recorded" : "Awaiting school admin",
    },
    {
      key: "decision",
      label: cancelled
        ? "No decision needed"
        : timelineState === "approved"
          ? "Approved"
          : timelineState === "rejected"
            ? "Rejected"
            : "Awaiting decision",
      status: cancelled ? "Cancelled" : timelineState === "review" ? "Pending" : "Completed",
      tone: cancelled
        ? "muted"
        : timelineState === "approved"
          ? "success"
          : timelineState === "rejected"
            ? "danger"
            : "muted",
      time: cancelled
        ? "Request closed by cancellation"
        : decided
          ? formatDateTime(leave.reviewed_at)
          : "No decision recorded yet",
    },
  ];

  return (
    <div className={styles.detailBody}>
      <section className={styles.detailHero} aria-label="Leave request overview">
        <div className={styles.detailHeroTop}>
          <span className={styles.detailTypeBadge} data-tone={leaveTypeTone(leave)}>
            <CalendarRange size={14} aria-hidden="true" />
            {dayLabel(days)}
          </span>
          <StatusPill status={leave.status} />
        </div>
        <h3 className={styles.detailHeroTitle}>{leaveTypeLabel(leave)}</h3>
        <div className={styles.detailMeta}>
          <span><CalendarDays size={15} aria-hidden="true" /> {dateRange(leave.from_date, leave.to_date)}</span>
          <span><Hash size={15} aria-hidden="true" /> {displayRequestId(leave.leave_id)}</span>
        </div>
      </section>

      <section className={styles.detailSection} aria-labelledby="leave-student-title">
        <h3 id="leave-student-title" className={styles.detailSectionTitle}>
          <UserRound size={17} aria-hidden="true" />
          Student Information
        </h3>
        <div className={styles.studentCard}>
          {photo ? (
            <img className={styles.studentAvatar} src={photo} alt="" />
          ) : (
            <span className={styles.studentAvatar} aria-hidden="true">
              {initials(studentName)}
            </span>
          )}
          <div className={styles.detailStudentCopy}>
            <p className={styles.detailStudentName}>{studentName}</p>
            <p className={styles.detailStudentMeta}>
              <GraduationCap size={14} aria-hidden="true" />
              {child?.class_name || (child?.class_id ? `Class ${child.class_id}` : "Class not recorded")}
            </p>
            <p className={styles.detailStudentMeta}>
              <Hash size={14} aria-hidden="true" />
              {child?.admission_no ? `Admission No. ${child.admission_no}` : "Admission number not recorded"}
            </p>
          </div>
        </div>
      </section>

      <section className={styles.detailSection} aria-labelledby="leave-request-information">
        <h3 id="leave-request-information" className={styles.detailSectionTitle}>
          <ClipboardList size={17} aria-hidden="true" />
          Leave Information
        </h3>
        <div className={styles.detailInfoGrid}>
          <LeaveInfoItem label="Leave Type" value={leaveTypeLabel(leave)} />
          <LeaveInfoItem label="Duration" value={dayLabel(days)} />
          <LeaveInfoItem label="From Date" value={formatDate(leave.from_date)} />
          <LeaveInfoItem label="To Date" value={formatDate(leave.to_date)} />
          <LeaveInfoItem label="Request ID" value={displayRequestId(leave.leave_id)} />
          <LeaveInfoItem label="Submitted" value={formatDateTime(leave.created_at)} />
        </div>
      </section>

      <section className={styles.detailSection} aria-labelledby="leave-timeline-title">
        <h3 id="leave-timeline-title" className={styles.detailSectionTitle}>
          <Clock3 size={17} aria-hidden="true" />
          Request Timeline
        </h3>
        <ol className={styles.detailTimeline} aria-label="Leave request timeline">
          {events.map((event, index) => (
            <li key={event.key} className={styles.detailTimelineItem}>
              <span className={styles.detailRail} aria-hidden="true">
                <span className={styles.detailDot} data-tone={event.tone}>
                  <LeaveTimelineIcon tone={event.tone} />
                </span>
                {index < events.length - 1 && <span className={styles.detailLine} />}
              </span>
              <div className={styles.detailTimelineBody}>
                <div className={styles.detailTimelineHead}>
                  <span className={styles.detailTimelineLabel}>{event.label}</span>
                  <span className={styles.detailTimelineStatus} data-tone={event.tone}>
                    {event.status}
                  </span>
                </div>
                {event.time && event.time !== "—" && (
                  <p className={styles.detailTimelineTime}>
                    <Clock3 size={13} aria-hidden="true" />
                    {event.time}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.detailSection} aria-labelledby="leave-remarks-title">
        <h3 id="leave-remarks-title" className={styles.detailSectionTitle}>
          <MessageSquare size={17} aria-hidden="true" />
          Remarks
        </h3>
        <div className={styles.detailRemarkList}>
          <LeaveRemark label="Reason" value={leave.reason || "No reason recorded."} />
          {leave.review_remark && (
            <LeaveRemark label="Admin Remarks" value={leave.review_remark} />
          )}
          {!leave.review_remark && (
            <LeaveRemark label="Admin Remarks" value="No administrator remarks recorded." />
          )}
          <LeaveRemark
            label={leave.status === "Approved" ? "Approved By" : "Reviewed By"}
            value={decided ? leave.reviewed_by || "—" : "—"}
          />
          <LeaveRemark
            label={leave.status === "Approved" ? "Approved On" : leave.status === "Rejected" ? "Rejected On" : "Reviewed On"}
            value={decided ? formatDateTime(leave.reviewed_at) : "—"}
          />
        </div>
      </section>

      {leave.attachment_url && (
        <section className={styles.detailSection} aria-labelledby="leave-document-information">
          <h3 id="leave-document-information" className={styles.detailSectionTitle}>
            <FileText size={17} aria-hidden="true" />
            Documents
          </h3>
          <div className={styles.documentRow}>
            <span className={styles.documentIcon} aria-hidden="true"><FileText size={16} /></span>
            <span className={styles.documentName} title={attachmentFilename(leave.attachment_url)}>
              {attachmentFilename(leave.attachment_url)}
            </span>
            <a
              className={styles.documentLink}
              href={resolveMediaUrl(leave.attachment_url)}
              target="_blank"
              rel="noreferrer"
              download
              aria-label={`Download attachment for ${displayRequestId(leave.leave_id)}`}
            >
              <Download size={14} aria-hidden="true" />
              Download
            </a>
          </div>
        </section>
      )}

      {!decided && leave.status !== "Cancelled" && (
        <p className={styles.detailNote} role="note">
          <Info size={15} aria-hidden="true" />
          This request is still awaiting review. Approval or rejection will appear here
          automatically when the school records a decision.
        </p>
      )}
    </div>
  );
}

/** Tints the duration badge with the same palette as the table's leave-type icons. */
function leaveTypeTone(leave) {
  const type = leave?.leave_type;
  if (type === "Sick Leave" || type === "Emergency Leave") return "danger";
  if (type === "Medical Leave") return "info";
  if (type === "Personal Leave") return "primary";
  if (type === "Casual Leave") return "warning";
  if (type === "Family Function") return "success";
  return "muted";
}

function LeaveInfoItem({ label, value }) {
  return (
    <div className={styles.detailInfoItem}>
      <span className={styles.detailInfoLabel}>{label}</span>
      <span className={styles.detailInfoValue}>{value || "Not recorded"}</span>
    </div>
  );
}

function LeaveRemark({ label, value }) {
  return (
    <div className={styles.detailRemark}>
      <span className={styles.detailRemarkLabel}>{label}</span>
      <span className={styles.detailRemarkValue}>{value}</span>
    </div>
  );
}

function LeaveTimelineIcon({ tone }) {
  if (tone === "success") return <CheckCircle2 size={14} aria-hidden="true" />;
  if (tone === "danger") return <XCircle size={14} aria-hidden="true" />;
  return <Clock3 size={14} aria-hidden="true" />;
}

function countOrFallback(leave) {
  return leaveDays(leave.from_date, leave.to_date);
}

function LeaveCalendar({ leaves, holidays }) {
  const [month, setMonth] = useState(() => {
    const today = new Date();
    return { year: today.getFullYear(), month: today.getMonth() };
  });

  const holidaySet = useMemo(
    () => new Set((holidays || []).map((holiday) => holiday?.holiday_date).filter(Boolean)),
    [holidays]
  );
  const leaveByDate = useMemo(() => {
    const map = new Map();
    // Active leave only: Cancelled requests are neither a closure nor an
    // absence. Rejected leave is shown as a review outcome, while an approved
    // request wins over a pending one when two requests overlap.
    const priority = { Rejected: 1, Pending: 2, Approved: 3 };
    for (const leave of leaves) {
      if (!(leave.status in priority)) continue;
      for (const iso of eachDateIso(leave.from_date, leave.to_date)) {
        const current = map.get(iso);
        if (!current || priority[leave.status] > priority[current]) map.set(iso, leave.status);
      }
    }
    return map;
  }, [leaves]);

  const firstWeekday = new Date(month.year, month.month, 1).getDay();
  const daysInMonth = new Date(month.year, month.month + 1, 0).getDate();
  const todayIso = isoDate(new Date());
  const cells = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));

  function shiftMonth(delta) {
    const next = new Date(month.year, month.month + delta, 1);
    setMonth({ year: next.getFullYear(), month: next.getMonth() });
  }

  return (
    <section className={styles.sideCard} aria-labelledby="leave-calendar-title">
      <div className={styles.sideCardHead}>
        <div>
          <h2 id="leave-calendar-title" className={styles.sideCardTitle}>Leave Calendar</h2>
          <p className={styles.sideCardHint}>{MONTHS[month.month]} {month.year}</p>
        </div>
        <div className={styles.calendarNav}>
          <button type="button" onClick={() => shiftMonth(-1)} aria-label="Previous month">
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => shiftMonth(1)} aria-label="Next month">
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      <table className={styles.calendarGrid} aria-label={`${MONTHS[month.month]} ${month.year}`}>
        <thead>
          <tr>
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <th key={day} scope="col" abbr={day} className={styles.calendarWeekday}>
                {day.slice(0, 1)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, weekIndex) => (
            <tr key={`week-${weekIndex}`}>
              {week.map((day, dayIndex) => {
                if (day == null) {
                  return <td key={`blank-${weekIndex}-${dayIndex}`} className={styles.calendarBlank} aria-hidden="true" />;
                }
                const iso = `${month.year}-${String(month.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                const leaveStatus = leaveByDate.get(iso);
                const isHoliday = holidaySet.has(iso);
                const classes = [styles.calendarDay];
                if (leaveStatus) classes.push(styles[`calendarLeave${leaveStatus}`]);
                if (isHoliday && !leaveStatus) classes.push(styles.calendarHoliday);
                if (iso === todayIso) classes.push(styles.calendarToday);
                const label = `${formatDate(iso)}${leaveStatus ? `, ${leaveStatus} leave` : ""}${isHoliday ? ", school holiday" : ""}`;
                return (
                  <td key={iso} aria-label={label}>
                    <span className={classes.join(" ").trim()} aria-hidden="true">
                      {day}
                      {/* Holidays stay visible even when a leave outcome also colours the day. */}
                      {isHoliday && <i className={styles.calendarHolidayMark} />}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.calendarLegend}>
        <span><i className={styles.legendApproved} aria-hidden="true" /> Approved</span>
        <span><i className={styles.legendPending} aria-hidden="true" /> Pending</span>
        <span><i className={styles.legendRejected} aria-hidden="true" /> Rejected</span>
        <span><i className={styles.legendHoliday} aria-hidden="true" /> Holiday</span>
      </div>
    </section>
  );
}

export default function ParentLeave() {
  const { kids, selectedChild, notifyLeaveChanged } = useParentContext();
  const toast = useToast();

  const [filters, setFilters] = useState({
    year: "all",
    status: "all",
    leaveType: "all",
    from: "",
    to: "",
    search: "",
  });
  const [pageSize, setPageSize] = useState(5);
  const [drawer, setDrawer] = useState({ mode: null, leaveId: null });
  const [form, setForm] = useState(() => emptyForm(selectedChild));
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showAllActivity, setShowAllActivity] = useState(false);
  const [showDateFilter, setShowDateFilter] = useState(false);
  const uploadGeneration = useRef(0);

  const {
    data,
    loading,
    error,
    refetch,
  } = useApi(() => leaveApi.listMine(), []);
  const { data: yearsData } = useApi(() => academicsApi.listAcademicYears(), []);
  const { data: holidaysData } = useApi(() => academicsApi.listHolidays(), []);

  useEffect(() => {
    const refreshOnFocus = () => refetch();
    window.addEventListener("focus", refreshOnFocus);
    return () => window.removeEventListener("focus", refreshOnFocus);
  }, [refetch]);

  const childList = Array.isArray(kids) && kids.length ? kids : EMPTY_KIDS;
  const allLeaves = Array.isArray(data) ? data : EMPTY_LEAVES;
  const mine = useMemo(
    () => allLeaves.filter((leave) => leaveBelongsToChild(leave, selectedChild, childList)),
    [allLeaves, selectedChild, childList]
  );
  const drawerLeave = useMemo(
    () => allLeaves.find((leave) => String(leave.leave_id) === String(drawer.leaveId)) || null,
    [allLeaves, drawer.leaveId]
  );
  const years = useMemo(() => yearOptionsFrom(yearsData, mine), [yearsData, mine]);
  const selectedYear = years.find((year) => year.id === filters.year) || null;
  const yearLeaves = useMemo(
    () => mine.filter((leave) => leaveInYear(leave, selectedYear)),
    [mine, selectedYear]
  );

  const summary = useMemo(() => {
    const byStatus = (status) => yearLeaves.filter((leave) => leave.status === status);
    const approved = byStatus("Approved");
    const pending = byStatus("Pending");
    const rejected = byStatus("Rejected");
    const daysFor = (list) => list.reduce(
      (total, leave) => total + leaveDaysInYear(leave, selectedYear), 0);
    return {
      total: yearLeaves.length,
      approved: approved.length,
      pending: pending.length,
      rejected: rejected.length,
      approvedDays: daysFor(approved),
      pendingDays: daysFor(pending),
      rejectedDays: daysFor(rejected),
    };
  }, [yearLeaves, selectedYear]);

  const filtered = useMemo(() => {
    const query = filters.search.trim().toLowerCase();
    const types = new Set(
      yearLeaves.map((leave) => leaveTypeLabel(leave)).filter((type) => type !== "Leave")
    );
    for (const type of LEAVE_TYPES) types.add(type);
    const activeTypes = [...types].sort((a, b) => a.localeCompare(b));

    const rows = yearLeaves.filter((leave) => {
      if (filters.status !== "all" && leave.status !== filters.status) return false;
      if (filters.leaveType !== "all" && leaveTypeLabel(leave) !== filters.leaveType) return false;
      if (filters.from && leave.to_date < filters.from) return false;
      if (filters.to && leave.from_date > filters.to) return false;
      if (!query) return true;
      const haystack = [
        displayRequestId(leave.leave_id),
        String(leave.leave_id),
        leave.reason || "",
      ].join(" ").toLowerCase();
      return haystack.includes(query);
    });
    return { rows, activeTypes };
  }, [yearLeaves, filters]);

  const pager = usePagination(filtered.rows, pageSize);
  const activity = useMemo(() => buildActivity(yearLeaves), [yearLeaves]);
  const visibleActivity = showAllActivity ? activity : activity.slice(0, 4);
  const childForRequest = useMemo(
    () => childForLeave(drawerLeave, childList, selectedChild),
    [childList, drawerLeave, selectedChild]
  );

  // Every dismissal path invalidates an in-flight upload so a late response
  // cannot attach the discarded draft's file to a later form.
  const closeDrawer = useCallback(() => {
    uploadGeneration.current += 1;
    setUploading(false);
    setDrawer({ mode: null, leaveId: null });
  }, []);

  const requestDrawerClose = useCallback(() => {
    if (!submitting && !uploading) closeDrawer();
  }, [submitting, uploading, closeDrawer]);

  const openDrawer = useCallback((mode, leave = null) => {
    setForm(leave ? formFromLeave(leave, childList) : emptyForm(selectedChild));
    setErrors({});
    setDrawer({ mode, leaveId: leave?.leave_id ?? null });
  }, [childList, selectedChild]);

  function setFilter(name, value) {
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function clearFilters() {
    setFilters({ year: "all", status: "all", leaveType: "all", from: "", to: "", search: "" });
    setShowDateFilter(false);
  }

  function setField(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  }

  async function pickAttachment(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const generation = ++uploadGeneration.current;
    setUploading(true);
    try {
      const { url } = await leaveApi.uploadLeaveAttachment(file);
      if (uploadGeneration.current === generation) {
        setForm((current) => ({
          ...current,
          attachment: { url, name: file.name, size: file.size },
        }));
      }
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      if (uploadGeneration.current === generation) setUploading(false);
      event.target.value = "";
    }
  }

  function removeAttachment() {
    uploadGeneration.current += 1;
    setUploading(false);
    setForm((current) => ({ ...current, attachment: null }));
  }

  function validate() {
    const next = {};
    const student = childList.find((kid) => String(kid.student_id) === String(form.studentId));
    if (!student) next.studentId = "Choose your child.";
    if (!form.leaveType) next.leaveType = "Choose a leave type.";
    if (!form.fromDate) next.fromDate = "Choose a start date.";
    if (!form.toDate) next.toDate = "Choose an end date.";
    if (form.fromDate && form.toDate && form.toDate < form.fromDate) {
      next.toDate = "The end date must be on or after the start date.";
    }
    if (!form.reason.trim()) next.reason = "Add a short reason for this leave request.";
    if (form.reason.length > MAX_REASON) {
      next.reason = `Keep the reason within ${MAX_REASON} characters.`;
    }
    const duplicate = allLeaves.find((leave) =>
      String(leave.leave_id) !== String(drawer.leaveId) &&
      ["Pending", "Approved"].includes(leave.status) &&
      leaveBelongsToChild(leave, student, childList) &&
      dateOverlaps(leave, form.fromDate, form.toDate)
    );
    if (duplicate && !next.fromDate && !next.toDate) {
      next.toDate = `This child already has ${duplicate.status.toLowerCase()} leave covering these dates.`;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting || uploading || drawer.mode !== "apply") return;
    if (!validate()) {
      toast("Please fix the highlighted fields");
      return;
    }
    const student = childList.find((kid) => String(kid.student_id) === String(form.studentId));
    setSubmitting(true);
    try {
      await leaveApi.createLeave({
        requester_type: "Student",
        requester_name: student.name,
        from_date: form.fromDate,
        to_date: form.toDate,
        reason: form.reason.trim(),
        leave_type: form.leaveType,
        attachment_url: form.attachment?.url || null,
      });
      notifyLeaveChanged();
      toast(`Leave request sent to School Admin for ${student.name}`);
      closeDrawer();
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const drawerFooter = drawer.mode === "view" || drawer.mode === "edit" ? (
    <Button variant="outline" onClick={requestDrawerClose}>Close</Button>
  ) : (
    <>
      <Button variant="outline" onClick={requestDrawerClose} disabled={submitting || uploading}>Cancel</Button>
      <Button
        type="submit"
        form="parent-leave-form"
        variant="primary"
        loading={submitting}
        disabled={uploading}
      >
        <Send size={15} aria-hidden="true" />
        {submitting ? "Submitting..." : "Submit Leave Request"}
      </Button>
    </>
  );

  return (
    <main className={styles.page}>
      <PageHeader
        className={styles.pageHeader}
        icon={<CalendarCheck2 size={22} />}
        title="Leave Management"
        subtitle="Apply for leave and track your child's leave requests."
        action={
          <div className={styles.headerActions}>
            {years.length > 0 && (
              <label className={styles.yearField} htmlFor="parent-leave-year">
                <span className={styles.headerLabel}>Academic Year</span>
                <select
                  id="parent-leave-year"
                  className={styles.yearSelect}
                  value={filters.year}
                  onChange={(event) => setFilter("year", event.target.value)}
                >
                  <option value="all">All years</option>
                  {years.map((year) => (
                    <option key={year.id} value={year.id}>{year.label}</option>
                  ))}
                </select>
              </label>
            )}
            <Button variant="primary" onClick={() => openDrawer("apply")} className={styles.applyButton}>
              <CalendarPlus size={16} aria-hidden="true" />
              Apply for Leave
            </Button>
          </div>
        }
      />

      <section className={styles.summaryGrid} aria-label="Leave request summary">
        <article className={styles.summaryCard}>
          <span className={`${styles.summaryIcon} ${styles.iconTotal}`} aria-hidden="true"><Layers size={20} /></span>
          <div className={styles.summaryCopy}>
            <p className={styles.summaryLabel}>Total Leave Requests</p>
            <p className={styles.summaryValue}>{summary.total}</p>
            <p className={styles.summaryNote}>{selectedYear ? selectedYear.label : "All years"}</p>
          </div>
        </article>
        <article className={styles.summaryCard}>
          <span className={`${styles.summaryIcon} ${styles.iconApproved}`} aria-hidden="true"><CheckCircle2 size={20} /></span>
          <div className={styles.summaryCopy}>
            <p className={styles.summaryLabel}>Approved</p>
            <p className={styles.summaryValue}>{summary.approved}</p>
            <p className={styles.summaryNote}>{dayLabel(summary.approvedDays)}</p>
          </div>
        </article>
        <article className={styles.summaryCard}>
          <span className={`${styles.summaryIcon} ${styles.iconPending}`} aria-hidden="true"><Clock3 size={20} /></span>
          <div className={styles.summaryCopy}>
            <p className={styles.summaryLabel}>Pending</p>
            <p className={styles.summaryValue}>{summary.pending}</p>
            <p className={styles.summaryNote}>{dayLabel(summary.pendingDays)}</p>
          </div>
        </article>
        <article className={styles.summaryCard}>
          <span className={`${styles.summaryIcon} ${styles.iconRejected}`} aria-hidden="true"><XCircle size={20} /></span>
          <div className={styles.summaryCopy}>
            <p className={styles.summaryLabel}>Rejected</p>
            <p className={styles.summaryValue}>{summary.rejected}</p>
            <p className={styles.summaryNote}>{dayLabel(summary.rejectedDays)}</p>
          </div>
        </article>
      </section>

      <div className={styles.layout}>
        <div className={styles.mainColumn}>
          <section className={styles.panel} aria-labelledby="my-leave-requests">
            <div className={styles.panelHead}>
              <div>
                <h2 id="my-leave-requests" className={styles.panelTitle}>
                  <History aria-hidden="true" size={18} />
                  My Leave Requests
                </h2>
                <p className={styles.panelHint}>
                  {selectedChild ? `Requests filed for ${selectedChild.name}.` : "Requests filed for your child."}
                </p>
              </div>
            </div>

            <div className={styles.filterBar}>
              <label className={styles.searchField}>
                <Search aria-hidden="true" size={16} />
                <span className={styles.visuallyHidden}>Search by request ID or reason</span>
                <input
                  type="search"
                  value={filters.search}
                  placeholder="Search requests"
                  onChange={(event) => setFilter("search", event.target.value)}
                />
              </label>
              <label className={styles.filterField}>
                <span className={styles.filterLabel}>Status</span>
                <select value={filters.status} onChange={(event) => setFilter("status", event.target.value)}>
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
              <label className={styles.filterField}>
                <span className={styles.filterLabel}>Leave Type</span>
                <select value={filters.leaveType} onChange={(event) => setFilter("leaveType", event.target.value)}>
                  <option value="all">All Leave Types</option>
                  {filtered.activeTypes.map((type) => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className={`${styles.dateToggle} ${filters.from || filters.to ? styles.dateToggleActive : ""}`}
                onClick={() => setShowDateFilter((value) => !value)}
                aria-expanded={showDateFilter}
                aria-controls="leave-date-range"
              >
                <CalendarDays size={15} aria-hidden="true" />
                Date range
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                  className={showDateFilter ? styles.chevronOpen : ""}
                />
              </button>
              {showDateFilter && (
                <div id="leave-date-range" className={styles.dateFilter}>
                  <FormField id="leave-filter-from" label="From">
                    <DatePicker
                      id="leave-filter-from"
                      type="date"
                      value={filters.from}
                      max={filters.to || undefined}
                      onChange={(event) => setFilter("from", event.target.value)}
                    />
                  </FormField>
                  <FormField id="leave-filter-to" label="To">
                    <DatePicker
                      id="leave-filter-to"
                      type="date"
                      value={filters.to}
                      min={filters.from || undefined}
                      onChange={(event) => setFilter("to", event.target.value)}
                    />
                  </FormField>
                </div>
              )}
              <Button variant="subtle" onClick={clearFilters}>Clear Filters</Button>
            </div>

            <ErrorBanner message={error ? `Couldn't load leave requests. ${error}` : null} />

            {loading ? (
              <div className={styles.loadingState}><Spinner label="Loading leave requests" /></div>
            ) : !filtered.rows.length ? (
              <div className={styles.emptyState}>
                <CalendarDays size={26} aria-hidden="true" />
                <p className={styles.emptyTitle}>No leave requests yet.</p>
                <p className={styles.emptyHint}>
                  {yearLeaves.length
                    ? "No requests match the current filters. Try clearing them."
                    : "Apply for leave and your child's requests will appear here."}
                </p>
                {!yearLeaves.length && (
                  <Button variant="primary" onClick={() => openDrawer("apply")}>
                    <CalendarPlus size={15} aria-hidden="true" />
                    Apply for Leave
                  </Button>
                )}
              </div>
            ) : (
              <>
                <div className={styles.tableScroll}>
                  <table className={`data-table ${styles.leaveTable}`}>
                    <thead>
                      <tr>
                        <th scope="col">Request ID</th>
                        <th scope="col">Leave Type</th>
                        <th scope="col">From Date</th>
                        <th scope="col">To Date</th>
                        <th scope="col">Days</th>
                        <th scope="col">Reason</th>
                        <th scope="col">Status</th>
                        <th scope="col">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pager.pageItems.map((leave) => {
                        const typeMeta = leaveTypeMeta(leaveTypeLabel(leave));
                        const TypeIcon = typeMeta.icon;
                        return (
                          <tr key={leave.leave_id}>
                            <td data-label="Request ID"><b className={styles.requestId}>{displayRequestId(leave.leave_id)}</b></td>
                            <td data-label="Leave Type">
                              <span className={styles.typeCell}>
                                <span className={`${styles.typeIcon} ${typeMeta.tone}`} aria-hidden="true">
                                  <TypeIcon size={14} />
                                </span>
                                <span>{leaveTypeLabel(leave)}</span>
                              </span>
                            </td>
                            <td data-label="From Date">{formatDate(leave.from_date)}</td>
                            <td data-label="To Date">{formatDate(leave.to_date)}</td>
                            <td data-label="Days"><span className={styles.daysCell}>{formatDays(leaveDays(leave.from_date, leave.to_date))}</span></td>
                            <td data-label="Reason">
                              <span className={styles.reasonCell} title={leave.reason || ""}>
                                {leave.reason || "—"}
                              </span>
                            </td>
                            <td data-label="Status"><StatusPill status={leave.status} /></td>
                            <td data-label="Action">
                              <button
                                type="button"
                                className={styles.rowAction}
                                onClick={() => openDrawer("view", leave)}
                                aria-label={`View details for ${displayRequestId(leave.leave_id)}`}
                                title="View details"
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
                <Pagination {...pager}
                  label="requests"
                  pageSizeOptions={PAGE_SIZE_OPTIONS}
                  onPageSizeChange={setPageSize}
                />
              </>
            )}
          </section>

          <section className={styles.panel} aria-labelledby="recent-leave-activity">
            <div className={styles.panelHead}>
              <div>
                <h2 id="recent-leave-activity" className={styles.panelTitle}>
                  <History aria-hidden="true" size={18} />
                  Recent Leave Activity
                </h2>
                <p className={styles.panelHint}>Status changes recorded for this child.</p>
              </div>
              {activity.length > 4 && (
                <button
                  type="button"
                  className={styles.viewAll}
                  onClick={() => setShowAllActivity((value) => !value)}
                >
                  {showAllActivity ? "Show Less" : "View All"}
                  <ChevronRight
                    size={14}
                    aria-hidden="true"
                    className={showAllActivity ? styles.chevronUp : ""}
                  />
                </button>
              )}
            </div>
            {visibleActivity.length ? (
              <ol className={styles.activityList}>
                {visibleActivity.map((event) => {
                  const Icon = event.icon;
                  return (
                    <li key={event.id} className={styles.activityItem}>
                      <span className={`${styles.activityIcon} ${styles[`activity${event.kind === "submitted" ? "Submitted" : event.kind === "approved" ? "Approved" : "Rejected"}`]}`} aria-hidden="true">
                        <Icon size={15} />
                      </span>
                      <div className={styles.activityCopy}>
                        <b>{event.title}</b>
                        <span>{event.description}</span>
                        {event.remark && <small>Remark: {event.remark}</small>}
                      </div>
                      <time className={styles.activityTime} dateTime={event.at}>{formatDateTime(event.at)}</time>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <EmptyState>No leave activity yet.</EmptyState>
            )}
          </section>
        </div>

        <aside className={styles.sideColumn} aria-label="Leave resources">
          <LeaveCalendar leaves={yearLeaves} holidays={holidaysData} />

          <section className={styles.sideCard} aria-labelledby="attendance-impact">
            <div className={styles.attendanceHead}>
              <span className={styles.attendanceIcon} aria-hidden="true">
                <CalendarCheck2 size={18} />
              </span>
              <div>
                <h2 id="attendance-impact" className={styles.sideCardTitle}>Attendance Impact</h2>
                <p className={styles.sideCardHint}>
                  {dayLabel(summary.approvedDays)} approved {selectedYear ? `in ${selectedYear.label}` : "across all years"}.
                </p>
              </div>
            </div>
            <p className={styles.sideText}>
              Approved leave requests stay linked to your child and are available to the
              school when attendance records are reviewed.
            </p>
            <Link className={styles.attendanceButton} to="/parent/attendance">
              View Attendance
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </section>

          <section className={styles.sideCard} aria-labelledby="leave-guidelines">
            <div className={styles.sideCardHead}>
              <h2 id="leave-guidelines" className={styles.sideCardTitle}>
                <Info size={16} aria-hidden="true" />
                Leave Guidelines
              </h2>
            </div>
            <ul className={styles.guidelines}>
              <li><CheckCircle2 size={14} aria-hidden="true" />Submit leave requests at least 1 day in advance, if possible.</li>
              <li><CheckCircle2 size={14} aria-hidden="true" />Attach a medical certificate for sick leave when applicable.</li>
              <li><CheckCircle2 size={14} aria-hidden="true" />Every request is subject to school administration review.</li>
              <li><CheckCircle2 size={14} aria-hidden="true" />You will be notified once your request is processed.</li>
            </ul>
          </section>
        </aside>
      </div>

      {drawer.mode && (
        <LeaveDrawer
          mode={drawer.mode}
          request={drawerLeave}
          onClose={requestDrawerClose}
          onBeforeClose={() => !submitting && !uploading}
          footer={drawerFooter}
        >
          {drawer.mode === "view" ? (
            drawerLeave ? (
              <LeaveDetails leave={drawerLeave} child={childForRequest} />
            ) : (
              <EmptyState>This request is no longer available in the leave history.</EmptyState>
            )
          ) : (
            <LeaveForm
              mode={drawer.mode}
              form={form}
              errors={errors}
              kids={childList}
              holidays={holidaysData}
              uploading={uploading}
              onSubmit={submit}
              onFieldChange={setField}
              onAttachment={pickAttachment}
              onRemoveAttachment={removeAttachment}
            />
          )}
        </LeaveDrawer>
      )}
    </main>
  );
}

/**
 * Trip History reuses this exact drawer shell: same overlay, panel, scroll
 * region, sticky footer, focus trap and Escape handling as Leave Management.
 */
export { LeaveDrawer as ParentDrawer };
