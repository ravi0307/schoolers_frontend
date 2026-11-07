import { useState, useMemo, useCallback, useEffect } from "react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as leaveApi from "../../api/leave";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty, initials } from "../../components/ui/Primitives";
import Modal from "../../components/ui/Modal";
import { usePagination } from "../../components/ui/Pagination";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import DatePicker from "../../components/ui/DatePicker";
import FormField from "../../components/ui/FormField";
import { apiErrorMessage } from "../../api/client";
import {
  RefreshCw,
  Download,
  Clock,
  History,
  Search as SearchIcon,
  AlertCircle,
  CheckCircle,
  XCircle,
  Layers,
  CalendarDays,
  Filter,
  Check,
  X as XIcon,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import styles from "./AdminLeave.module.css";

const ROLES = ["Teacher", "Staff", "Student", "Pilot"];
const STATUSES = ["Pending", "Approved", "Rejected"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Compact page list: every page when there are few, otherwise first / last
 * with a one-page window around the current page.
 */
function pageNumbers(current, count) {
  if (count <= 7) return Array.from({ length: count }, (_, index) => index + 1);

  const pages = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(count - 1, current + 1);
  if (start > 2) pages.push("ellipsis-start");
  for (let page = start; page <= end; page += 1) pages.push(page);
  if (end < count - 1) pages.push("ellipsis-end");
  pages.push(count);
  return pages;
}

export default function AdminLeave() {
  const { data, loading, error, refetch } = useApi(() => leaveApi.listLeave(), []);
  const toast = useToast();

  // Filter state
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState("Newest first");
  const [pageSize, setPageSize] = useState(5);

  // Dialog state
  const [decision, setDecision] = useState(null);
  const [remark, setRemark] = useState("");
  const [remarkError, setRemarkError] = useState("");
  const [savingDecision, setSavingDecision] = useState(false);

  // Detail modal state
  const [detail, setDetail] = useState(null);

  const activeFilters = useMemo(() => {
    let count = 0;
    if (search.trim()) count += 1;
    if (roleFilter) count += 1;
    if (statusFilter) count += 1;
    if (fromDate) count += 1;
    if (toDate) count += 1;
    return count;
  }, [search, roleFilter, statusFilter, fromDate, toDate]);

  const filtered = useMemo(() => {
    const list = (data || []).filter((leave) => {
      const query = search.trim().toLowerCase();
      if (query && !leave.requester_name?.toLowerCase().includes(query)) return false;
      if (roleFilter && leave.requester_type !== roleFilter) return false;
      if (statusFilter && leave.status !== statusFilter) return false;
      if (fromDate && leave.from_date < fromDate) return false;
      if (toDate && leave.to_date > toDate) return false;
      return true;
    });
    list.sort((left, right) => {
      const leftTime = new Date(left.created_at || 0).getTime();
      const rightTime = new Date(right.created_at || 0).getTime();
      return sort === "Oldest first" ? leftTime - rightTime : rightTime - leftTime;
    });
    return list;
  }, [data, search, roleFilter, statusFilter, fromDate, toDate, sort]);

  const pending = filtered.filter((leave) => leave.status === "Pending");
  const history = filtered.filter((leave) => leave.status !== "Pending");

  const allData = data || [];
  const pendingCount = allData.filter((leave) => leave.status === "Pending").length;
  const approvedCount = allData.filter((leave) => leave.status === "Approved").length;
  const rejectedCount = allData.filter((leave) => leave.status === "Rejected").length;

  const pendingPager = usePagination(pending, pageSize);
  const historyPager = usePagination(history, pageSize);
  const setPendingPage = pendingPager.setPage;
  const setHistoryPage = historyPager.setPage;

  // Filters apply live; when they change, both independent pagers reconcile.
  useEffect(() => {
    setPendingPage(1);
    setHistoryPage(1);
  }, [search, roleFilter, statusFilter, fromDate, toDate, sort, setPendingPage, setHistoryPage]);

  // --- helpers ---
  const computeDays = useCallback((from, to) => {
    if (!from || !to) return 0;
    return Math.ceil((new Date(to) - new Date(from)) / 86400000) + 1;
  }, []);

  const dayLabel = (count) => `${count} ${count === 1 ? "day" : "days"}`;

  // Dates are rendered as "26 Sep 2026" and timestamps as
  // "22 Sep 2026, 10:15 AM". Building them explicitly keeps the page
  // consistent regardless of the browser's locale (en-GB would otherwise
  // print "Sept" and a 24-hour clock).
  const formatDate = useCallback((iso) => {
    if (!iso) return "";
    const value = String(iso);
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (dateOnly) {
      const [, year, month, day] = dateOnly;
      return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`;
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "";
    return `${parsed.getDate()} ${MONTHS[parsed.getMonth()]} ${parsed.getFullYear()}`;
  }, []);

  const formatDateTime = useCallback((iso) => {
    if (!iso) return "";
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return "";
    const hours = parsed.getHours();
    const suffix = hours >= 12 ? "PM" : "AM";
    const hour12 = hours % 12 || 12;
    const minutes = String(parsed.getMinutes()).padStart(2, "0");
    return `${parsed.getDate()} ${MONTHS[parsed.getMonth()]} ${parsed.getFullYear()}, ${hour12}:${minutes} ${suffix}`;
  }, []);

  const statusTone = (status) => {
    if (status === "Approved") return "ok";
    if (status === "Rejected") return "warn";
    return styles.statusPending;
  };

  const roleBadgeClass = (role) => {
    switch (role) {
      case "Teacher": return styles.roleTeacher;
      case "Staff": return styles.roleStaff;
      case "Student": return styles.roleStudent;
      case "Pilot": return styles.rolePilot;
      default: return styles.roleOther;
    }
  };

  // --- filter actions ---
  const clearFilters = useCallback(() => {
    setSearch("");
    setRoleFilter("");
    setStatusFilter("");
    setFromDate("");
    setToDate("");
    setSort("Newest first");
  }, []);

  const applyStatusFilter = useCallback((status) => {
    setStatusFilter(status);
  }, []);

  const applyFilters = useCallback(() => {
    setPendingPage(1);
    setHistoryPage(1);
    toast(activeFilters > 0 ? "Filters applied" : "Showing all leave requests");
  }, [activeFilters, setPendingPage, setHistoryPage, toast]);

  const handleExport = useCallback(() => {
    if (!filtered.length) {
      toast("No leave requests to export.");
      return;
    }
    const headers = [
      "Applicant",
      "Role",
      "Leave Period",
      "Days",
      "Reason",
      "Status",
      "Requested On",
      "Reviewed By",
      "Remarks",
    ];
    const rows = filtered.map((leave) => [
      leave.requester_name,
      leave.requester_type,
      `${formatDate(leave.from_date)} - ${formatDate(leave.to_date)}`,
      computeDays(leave.from_date, leave.to_date),
      leave.reason || "",
      leave.status,
      leave.created_at ? formatDateTime(leave.created_at) : "",
      leave.reviewed_by || "",
      leave.review_remark || "",
    ]);
    const escapeCell = (value) => `"${String(value).replaceAll('"', '""')}"`;
    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCell).join(","))
      .join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `leave-requests-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    toast("Leave requests exported");
  }, [filtered, formatDate, formatDateTime, computeDays, toast]);

  // --- approve / reject dialog ---
  function openDecision(request, action) {
    setDecision({ request, action });
    setRemark("");
    setRemarkError("");
  }

  function closeDecision() {
    if (savingDecision) return;
    setDecision(null);
    setRemark("");
    setRemarkError("");
  }

  async function confirmDecision() {
    if (!decision || savingDecision) return;
    if (!remark.trim()) {
      setRemarkError("Remarks are required before submitting.");
      return;
    }
    setRemarkError("");
    setSavingDecision(true);
    try {
      const body = { remark: remark.trim() };
      if (decision.action === "Approved") {
        await leaveApi.approveLeave(decision.request.leave_id, body);
        toast("Leave request approved");
      } else {
        await leaveApi.rejectLeave(decision.request.leave_id, body);
        toast("Leave request rejected");
      }
      closeDecision();
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSavingDecision(false);
    }
  }

  // --- request detail modal ---
  function openDetail(request) {
    setDetail(request);
  }

  function closeDetail() {
    setDetail(null);
  }

  // --- pagination renderer (page numbers + rows per page) ---
  const renderPagination = (pager) => {
    const { page, setPage, pageCount, total, start, end } = pager;
    if (!total) return null;

    const pages = pageNumbers(page, pageCount);

    return (
      <div className={styles.pagination}>
        <span className={styles.pagerInfo}>
          Showing {start + 1}–{end} of {total}
        </span>
        <div className={styles.pagerControls}>
          <div className={styles.pageSize}>
            <span className={styles.pageSizeLabel}>Rows per page</span>
            <Select
              value={String(pageSize)}
              onChange={(event) => setPageSize(Number(event.target.value))}
              aria-label="Rows per page"
            >
              <option value="5">5</option>
              <option value="10">10</option>
              <option value="25">25</option>
            </Select>
          </div>
          <div className={styles.pagerNav}>
            <button
              className={styles.pagerBtn}
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            {pages.map((pageNumber) => (
              typeof pageNumber === "number" ? (
                <button
                  key={pageNumber}
                  className={`${styles.pagerBtn} ${pageNumber === page ? styles.pagerBtnActive : ""}`}
                  type="button"
                  onClick={() => setPage(pageNumber)}
                  aria-label={`Page ${pageNumber}`}
                  aria-current={pageNumber === page ? "page" : undefined}
                >
                  {pageNumber}
                </button>
              ) : (
                <span key={pageNumber} className={styles.pagerEllipsis} aria-hidden="true">…</span>
              )
            ))}
            <button
              className={styles.pagerBtn}
              type="button"
              disabled={page >= pageCount}
              onClick={() => setPage(page + 1)}
              aria-label="Next page"
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <AdminShell>
        <PageHeader title="Leave Requests" subtitle="Review and manage leave applications from teachers, students, staff, and pilots." />
        <Spinner />
      </AdminShell>
    );
  }

  if (error) {
    return (
      <AdminShell>
        <PageHeader title="Leave Requests" subtitle="Review and manage leave applications from teachers, students, staff, and pilots." />
        <ErrorBanner message={error} />
      </AdminShell>
    );
  }

  const headerAction = (
    <div className={styles.headerActions}>
      <button
        className="btn primary sm"
        type="button"
        onClick={refetch}
        disabled={loading}
        aria-label="Refresh leave requests"
        title="Refresh"
      >
        <RefreshCw size={15} aria-hidden="true" />
        <span>Refresh</span>
      </button>
      <button
        className="btn primary sm"
        type="button"
        onClick={handleExport}
        aria-label="Export leave requests"
        title="Export"
      >
        <Download size={15} aria-hidden="true" />
        <span>Export</span>
      </button>
    </div>
  );

  return (
    <AdminShell>
      <PageHeader
        title="Leave Requests"
        subtitle="Review and manage leave applications from teachers, students, staff, and pilots."
        action={headerAction}
      />

      {/* Leave summary cards */}
      <div className={styles.summaryGrid}>
        <button
          className={`${styles.summaryCard} ${styles.cardPending}`}
          type="button"
          onClick={() => applyStatusFilter("Pending")}
          aria-label={`Filter by pending requests (${pendingCount})`}
        >
          <span className={styles.summaryIcon}><AlertCircle size={22} strokeWidth={2} /></span>
          <span className={styles.summaryBody}>
            <span className={styles.summaryLabel}>Pending</span>
            <span className={styles.summaryValue}>{pendingCount}</span>
            <span className={styles.summarySub}>Awaiting approval</span>
          </span>
        </button>
        <button
          className={`${styles.summaryCard} ${styles.cardApproved}`}
          type="button"
          onClick={() => applyStatusFilter("Approved")}
          aria-label={`Filter by approved requests (${approvedCount})`}
        >
          <span className={styles.summaryIcon}><CheckCircle size={22} strokeWidth={2} /></span>
          <span className={styles.summaryBody}>
            <span className={styles.summaryLabel}>Approved</span>
            <span className={styles.summaryValue}>{approvedCount}</span>
            <span className={styles.summarySub}>Approved requests</span>
          </span>
        </button>
        <button
          className={`${styles.summaryCard} ${styles.cardRejected}`}
          type="button"
          onClick={() => applyStatusFilter("Rejected")}
          aria-label={`Filter by rejected requests (${rejectedCount})`}
        >
          <span className={styles.summaryIcon}><XCircle size={22} strokeWidth={2} /></span>
          <span className={styles.summaryBody}>
            <span className={styles.summaryLabel}>Rejected</span>
            <span className={styles.summaryValue}>{rejectedCount}</span>
            <span className={styles.summarySub}>Rejected requests</span>
          </span>
        </button>
        <button
          className={`${styles.summaryCard} ${styles.cardTotal}`}
          type="button"
          onClick={clearFilters}
          aria-label={`Show all leave applications (${allData.length})`}
        >
          <span className={styles.summaryIcon}><Layers size={22} strokeWidth={2} /></span>
          <span className={styles.summaryBody}>
            <span className={styles.summaryLabel}>Total Requests</span>
            <span className={styles.summaryValue}>{allData.length}</span>
            <span className={styles.summarySub}>All leave applications</span>
          </span>
        </button>
      </div>

      {/* Filter toolbar */}
      <div className={`${styles.filterCard} card`}>
        <div className={styles.filterRow}>
          <div className={styles.filterCol}>
            <FormField label="Search by applicant name">
              <span className={styles.searchWrap}>
                <SearchIcon size={16} aria-hidden="true" />
                <input
                  className={`${styles.filterInput} ${styles.searchInput}`}
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by name..."
                  aria-label="Search by applicant name"
                />
              </span>
            </FormField>
          </div>
          <div className={styles.filterCol}>
            <FormField label="Role">
              <Select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} aria-label="Role">
                <option value="">All roles</option>
                {ROLES.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          <div className={styles.filterCol}>
            <FormField label="Status">
              <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Status">
                <option value="">All statuses</option>
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          <div className={styles.filterCol}>
            <FormField label="From Date">
              <DatePicker className={styles.filterInput} type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} aria-label="From date" />
            </FormField>
          </div>
          <div className={styles.filterCol}>
            <FormField label="To Date">
              <DatePicker className={styles.filterInput} type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} aria-label="To date" />
            </FormField>
          </div>
          <div className={styles.filterCol}>
            <FormField label="Sort By">
              <Select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort by">
                <option value="Newest first">Newest first</option>
                <option value="Oldest first">Oldest first</option>
              </Select>
            </FormField>
          </div>
          <div className={styles.filterActions}>
            <button className="btn primary sm" type="button" onClick={applyFilters}>
              <Filter size={15} aria-hidden="true" />
              <span>Apply Filters</span>
            </button>
            <button className="btn ghost sm" type="button" onClick={clearFilters}>
              <XIcon size={15} aria-hidden="true" />
              <span>Clear Filters</span>
            </button>
          </div>
        </div>
        {activeFilters > 0 && (
          <span className={styles.activeFilters}>
            <SearchIcon size={14} aria-hidden="true" />
            {activeFilters} active filter{activeFilters > 1 ? "s" : ""}
          </span>
        )}
      </div>

      {/* Pending Requests — compact seven-column table */}
      <div className={styles.section}>
        <div className={styles.sectionHead}>
          <div className={styles.sectionTitle}>
            <Clock size={17} aria-hidden="true" />
            Pending Requests
            <span className={styles.sectionCount}>({pending.length})</span>
          </div>
        </div>
        <div className={`${styles.tableCard} ${styles.pendingTableCard} card`}>
          <div className="table-scroll">
            <table className={`data-table ${styles.pendingTable}`}>
              <thead>
                <tr>
                  <th className={styles.pcolApplicant}>Applicant</th>
                  <th className={styles.pcolRole}>Role</th>
                  <th className={styles.pcolPeriod}>Leave Period</th>
                  <th className={styles.pcolDays}>Days</th>
                  <th className={styles.pcolReason}>Reason</th>
                  <th className={styles.pcolRequested}>Requested On</th>
                  <th className={styles.pcolActions}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pending.length ? (
                  pendingPager.pageItems.map((leave) => (
                    <tr key={leave.leave_id}>
                      <td>
                        <div className={styles.pendingApplicant}>
                          <div className="avatar">{initials(leave.requester_name)}</div>
                          <div className={styles.pendingApplicantInfo}>
                            <span className={styles.pendingName}>{leave.requester_name}</span>
                            <span className={`pill ${statusTone(leave.status)} ${styles.pendingStatusBadge}`}>
                              {leave.status}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`${styles.roleBadge} ${roleBadgeClass(leave.requester_type)}`}>
                          {leave.requester_type}
                        </span>
                      </td>
                      <td className={styles.pendingPeriodCell}>
                        <span className={styles.periodValue}>
                          <CalendarDays size={14} strokeWidth={1.9} aria-hidden="true" />
                          <span>{formatDate(leave.from_date)} – {formatDate(leave.to_date)}</span>
                        </span>
                      </td>
                      <td>
                        <span className={styles.daysBadge}>{dayLabel(computeDays(leave.from_date, leave.to_date))}</span>
                      </td>
                      <td className={styles.reasonCell}>{leave.reason || "—"}</td>
                      <td className={styles.pendingRequestedOn}>
                        {leave.created_at ? formatDateTime(leave.created_at) : "—"}
                      </td>
                      <td className={styles.actionsCell}>
                        <div className={styles.pendingActionButtons}>
                          <button
                            className={`btn sm ${styles.btnApprove}`}
                            type="button"
                            onClick={(event) => { event.stopPropagation(); openDecision(leave, "Approved"); }}
                            aria-label={`Approve leave request from ${leave.requester_name}`}
                          >
                            <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                            <span>Approve</span>
                          </button>
                          <button
                            className={`btn sm ${styles.btnReject}`}
                            type="button"
                            onClick={(event) => { event.stopPropagation(); openDecision(leave, "Rejected"); }}
                            aria-label={`Reject leave request from ${leave.requester_name}`}
                          >
                            <XIcon size={14} strokeWidth={2.5} aria-hidden="true" />
                            <span>Reject</span>
                          </button>
                          <button
                            className={`btn sm ${styles.btnView}`}
                            type="button"
                            onClick={(event) => { event.stopPropagation(); openDetail(leave); }}
                            aria-label={`View details for ${leave.requester_name}`}
                          >
                            <span>View Details</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7}>
                      <Empty>No pending requests.</Empty>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {renderPagination(pendingPager)}
        </div>
      </div>

      {/* Leave History */}
      <div className={styles.section}>
        <div className={styles.sectionHead}>
          <div className={styles.sectionTitle}>
            <History size={17} aria-hidden="true" />
            Leave History
            <span className={styles.sectionCount}>({history.length})</span>
          </div>
        </div>
        <div className={`${styles.tableCard} card`}>
          <div className="table-scroll">
            <table className={`data-table ${styles.historyTable}`}>
              <thead>
                <tr>
                  <th className={styles.colApplicant}>Applicant</th>
                  <th className={styles.colRole}>Role</th>
                  <th className={styles.colPeriod}>Leave Period</th>
                  <th className={styles.colDays}>Days</th>
                  <th className={styles.colReason}>Reason</th>
                  <th className={styles.colStatus}>Status</th>
                  <th className={styles.colReviewed}>Reviewed By</th>
                  <th className={styles.colRemarks}>Remarks</th>
                  <th className={styles.actionsCol}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {history.length ? (
                  historyPager.pageItems.map((leave) => (
                    <tr key={leave.leave_id}>
                      <td>
                        <div className={styles.historyApplicant}>
                          <div className="avatar">{initials(leave.requester_name)}</div>
                          <span className={styles.historyName}>{leave.requester_name}</span>
                        </div>
                      </td>
                      <td>
                        <span className={`${styles.roleBadge} ${roleBadgeClass(leave.requester_type)}`}>
                          {leave.requester_type}
                        </span>
                      </td>
                      <td className={styles.periodCell}>
                        <span className={styles.periodValue}>
                          <CalendarDays size={14} strokeWidth={1.9} aria-hidden="true" />
                          <span>{formatDate(leave.from_date)} – {formatDate(leave.to_date)}</span>
                        </span>
                      </td>
                      <td>
                        <span className={styles.daysBadge}>{dayLabel(computeDays(leave.from_date, leave.to_date))}</span>
                      </td>
                      <td className={styles.reasonCell}>{leave.reason || "—"}</td>
                      <td>
                        <span className={`pill ${statusTone(leave.status)}`}>{leave.status}</span>
                      </td>
                      <td className={styles.reviewedBy}>
                        {leave.reviewed_by ? (
                          <span className={styles.reviewedName}>{leave.reviewed_by}</span>
                        ) : (
                          <span className={styles.historyEmpty}>—</span>
                        )}
                        {leave.reviewed_at ? (
                          <span className={styles.historySub}>{formatDateTime(leave.reviewed_at)}</span>
                        ) : null}
                      </td>
                      <td className={styles.historyRemark}>
                        {leave.review_remark ? (
                          <span title={leave.review_remark}>{leave.review_remark}</span>
                        ) : (
                          <span className={styles.historyEmpty}>—</span>
                        )}
                      </td>
                      <td className={styles.actionsCell}>
                        <button
                          className={`btn ghost sm ${styles.historyAction}`}
                          type="button"
                          onClick={(event) => { event.stopPropagation(); openDetail(leave); }}
                          aria-label={`View details for ${leave.requester_name}`}
                        >
                          <span>View Details</span>
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={9}>
                      <Empty>No approved or rejected requests yet.</Empty>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {renderPagination(historyPager)}
        </div>
      </div>

      {/* Approve / Reject confirmation dialog */}
      {decision && (
        <Modal onClose={closeDecision} titleId="leave-decision-title" overlayClassName="confirm-overlay" panelClassName="confirm-box">
          <div className="confirm-title" id="leave-decision-title">
            {decision.action === "Approved" ? "Approve leave request" : "Reject leave request"}
          </div>
          <div className="confirm-message">
            <b>{decision.request.requester_name}</b> · {decision.request.requester_type}<br />
            {formatDate(decision.request.from_date)} – {formatDate(decision.request.to_date)}
          </div>
          <div className={styles.field}>
            <label htmlFor="leave-decision-remark">
              Remark <span className={styles.requiredMark}>*</span>
            </label>
            <textarea
              id="leave-decision-remark"
              rows={3}
              value={remark}
              onChange={(event) => { setRemark(event.target.value); setRemarkError(""); }}
              placeholder="e.g. Approved. Please ensure all pending work is handed over."
              disabled={savingDecision}
              required
            />
            {remarkError && <p className={styles.fieldError}>{remarkError}</p>}
          </div>
          <div className="confirm-actions">
            <button className="btn ghost" type="button" onClick={closeDecision} disabled={savingDecision}>
              Cancel
            </button>
            <button
              className={decision.action === "Approved" ? "btn primary" : "btn danger"}
              type="button"
              onClick={confirmDecision}
              disabled={savingDecision || !remark.trim()}
            >
              {savingDecision ? "Saving…" : decision.action === "Approved" ? "Confirm Approval" : "Confirm Rejection"}
            </button>
          </div>
        </Modal>
      )}

      {/* Request detail modal */}
      {detail && (
        <Modal onClose={closeDetail} titleId="leave-detail-title" overlayClassName="confirm-overlay" panelClassName={styles.detailBox}>
          <div className="confirm-title" id="leave-detail-title">Leave Request Details</div>
          <div className={styles.detailBody}>
            <div className={styles.detailRow}>
              <div className="avatar">{initials(detail.requester_name)}</div>
              <div className={styles.detailInfo}>
                <div className={styles.detailName}>{detail.requester_name}</div>
                <div className={styles.detailSub}>{detail.requester_type}</div>
              </div>
            </div>
            <div className={styles.detailRow}>
              <strong className={styles.detailLabel}>Leave Period</strong>
              <span>{formatDate(detail.from_date)} – {formatDate(detail.to_date)}</span>
            </div>
            <div className={styles.detailRow}>
              <strong className={styles.detailLabel}>Total Days</strong>
              <span>{dayLabel(computeDays(detail.from_date, detail.to_date))}</span>
            </div>
            <div className={styles.detailRow}>
              <strong className={styles.detailLabel}>Reason</strong>
              <span>{detail.reason || "Not provided"}</span>
            </div>
            <div className={styles.detailRow}>
              <strong className={styles.detailLabel}>Requested On</strong>
              <span>{detail.created_at ? formatDateTime(detail.created_at) : "—"}</span>
            </div>
            <div className={styles.detailRow}>
              <strong className={styles.detailLabel}>Status</strong>
              <span className={`pill ${statusTone(detail.status)}`}>{detail.status}</span>
            </div>
            {detail.reviewed_by && (
              <div className={styles.detailRow}>
                <strong className={styles.detailLabel}>Reviewed By</strong>
                <span>{detail.reviewed_by}</span>
              </div>
            )}
            {detail.reviewed_at && (
              <div className={styles.detailRow}>
                <strong className={styles.detailLabel}>Reviewed On</strong>
                <span>{formatDateTime(detail.reviewed_at)}</span>
              </div>
            )}
            {detail.review_remark && (
              <div className={styles.detailRow}>
                <strong className={styles.detailLabel}>Remarks</strong>
                <span>{detail.review_remark}</span>
              </div>
            )}
          </div>
          <div className="confirm-actions">
            <button className="btn primary" type="button" onClick={closeDetail} disabled={savingDecision}>
              Close
            </button>
          </div>
        </Modal>
      )}
    </AdminShell>
  );
}
