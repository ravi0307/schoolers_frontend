import { useCallback, useMemo, useState } from "react";
import {
  CheckCircle2,
  CircleDot,
  Clock,
  Eye,
  Inbox,
  RefreshCw,
  Search,
  X,
  XCircle,
} from "lucide-react";
import MasterShell from "../../components/layout/MasterShell";
import PageHeader from "../../components/ui/PageHeader";
import { useApi } from "../../hooks/useApi";
import * as supportApi from "../../api/support";
import * as schoolsApi from "../../api/schools";
import { Spinner, ErrorBanner, Empty, Pill } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import Select from "../../components/ui/Select";
import FormField from "../../components/ui/FormField";
import SupportTicketDrawer from "../../components/support/SupportTicketDrawer";
import SupportStatusDrawer from "../../components/support/SupportStatusDrawer";
import {
  SUPPORT_STATUSES,
  STATUS_BUCKETS,
  statusTone,
  ticketCounts,
  formatTicketTime,
} from "../../utils/support";
import styles from "./MasterSupport.module.css";

const PAGE_SIZE = 8;
const EMPTY = [];

const KPI_ICONS = {
  total: Inbox,
  open: CircleDot,
  in_progress: Clock,
  resolved: CheckCircle2,
  closed: XCircle,
};

function lastUpdated(ticket) {
  return ticket?.updated_at || ticket?.created_at || null;
}

function sortValue(ticket) {
  const value = lastUpdated(ticket);
  return value ? new Date(value).getTime() : 0;
}

/**
 * Support Inbox for Master and Sub-Master.
 *
 * The ticket table is the page. Every action opens a right-side drawer over it
 * (conversation, details/activity tabs, or status update) without unmounting,
 * resizing or navigating away from the listing.
 */
export default function MasterSupport() {
  const { data, loading, error, refetch } = useApi(() => supportApi.listTickets(), []);
  const { data: schools } = useApi(() => schoolsApi.listSchools(), []);

  const tickets = Array.isArray(data) ? data : EMPTY;
  const hasLoaded = Array.isArray(data);
  // useApi records a failed load in `error`; swallow the promise rejection here
  // so a manual or post-mutation refresh does not surface as an unhandled one.
  const refreshQueue = useCallback(() => {
    refetch().catch(() => {});
  }, [refetch]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  // KPI cards can span more than one real status (In Progress = In progress +
  // Assigned), so they filter by bucket. The dropdown sets one status and
  // clears the bucket; the two controls are mutually exclusive.
  const [bucketKey, setBucketKey] = useState("");
  const [schoolFilter, setSchoolFilter] = useState("");
  const [sort, setSort] = useState("newest");
  const [selectedId, setSelectedId] = useState(null);
  const [drawer, setDrawer] = useState(null); // null | "ticket" | "status"
  const [dirty, setDirty] = useState(false);

  const counts = useMemo(() => ticketCounts(tickets), [tickets]);

  const schoolOptions = useMemo(() => {
    const byId = new Map();
    (Array.isArray(schools) ? schools : []).forEach((school) => {
      byId.set(String(school.school_id), school.name);
    });
    // Fall back to schools named on the tickets if the roster is unavailable.
    tickets.forEach((ticket) => {
      const key = String(ticket.school_id);
      if (!byId.has(key)) byId.set(key, ticket.school_name || `School ${key}`);
    });
    return [...byId.entries()].map(([value, label]) => ({ value, label }));
  }, [schools, tickets]);

  // The set of real statuses the current filter admits, or null for "all".
  const activeStatuses = useMemo(() => {
    if (bucketKey) {
      const bucket = STATUS_BUCKETS.find((item) => item.key === bucketKey);
      return bucket?.statuses || null;
    }
    return statusFilter ? [statusFilter] : null;
  }, [bucketKey, statusFilter]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = tickets.filter((ticket) => {
      if (activeStatuses && !activeStatuses.includes(ticket.status)) return false;
      if (schoolFilter && String(ticket.school_id) !== schoolFilter) return false;
      if (!query) return true;
      return (
        String(ticket.subject || "").toLowerCase().includes(query) ||
        String(ticket.school_name || "").toLowerCase().includes(query) ||
        String(ticket.ticket_id || "").includes(query)
      );
    });
    list.sort((a, b) =>
      sort === "oldest" ? sortValue(a) - sortValue(b) : sortValue(b) - sortValue(a),
    );
    return list;
  }, [tickets, search, activeStatuses, schoolFilter, sort]);

  const pager = usePagination(filtered, PAGE_SIZE);
  const hasFilters = Boolean(search.trim() || statusFilter || bucketKey || schoolFilter);

  function confirmDiscard() {
    if (!dirty) return true;
    const ok = window.confirm("Discard the unsaved reply or status change?");
    if (ok) setDirty(false);
    return ok;
  }

  function openTicket(ticketId) {
    if (!confirmDiscard()) return;
    setSelectedId(ticketId);
    setDrawer("ticket");
  }

  function openStatus(ticketId) {
    if (!confirmDiscard()) return;
    setSelectedId(ticketId);
    setDrawer("status");
  }

  function requestClose() {
    if (!confirmDiscard()) return;
    setDrawer(null);
  }

  function finishStatus() {
    setDirty(false);
    setDrawer(null);
  }

  function clearFilters() {
    setSearch("");
    setStatusFilter("");
    setBucketKey("");
    setSchoolFilter("");
    setSort("newest");
  }

  return (
    <MasterShell>
      <PageHeader
        title="Support Inbox"
        subtitle="Manage support requests from school administrators. Reply, update status and track resolution."
        action={
          <button
            className="btn primary sm"
            type="button"
            onClick={refreshQueue}
            disabled={loading}
            aria-label="Refresh tickets"
            title="Refresh"
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        }
      />

      {/* KPI cards */}
      <div className={styles.kpis}>
        {STATUS_BUCKETS.map((bucket) => {
          const Icon = KPI_ICONS[bucket.key] || Inbox;
          const active =
            bucket.key === "total"
              ? !bucketKey && !statusFilter
              : bucketKey === bucket.key;
          return (
            <button
              key={bucket.key}
              type="button"
              className={`${styles.kpi} ${styles[bucket.tone] || ""} ${active ? styles.kpiActive : ""}`}
              onClick={() => {
                setStatusFilter("");
                setBucketKey((current) =>
                  bucket.key === "total" || current === bucket.key ? "" : bucket.key,
                );
              }}
              aria-pressed={active}
              aria-label={`Filter by ${bucket.label} (${counts[bucket.key] ?? 0} tickets)`}
            >
              <span className={styles.kpiIcon} aria-hidden="true">
                <Icon size={18} />
              </span>
              <span className={styles.kpiBody}>
                <span className={styles.kpiCount}>{counts[bucket.key] ?? 0}</span>
                <span className={styles.kpiLabel}>{bucket.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Ticket listing card */}
      <section className={styles.card} aria-label="Tickets" data-ui-surface="light">
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle}>Tickets</h2>
          <span className={styles.cardCount}>
            {counts.open ?? 0} Open
          </span>
        </div>

        <div className={styles.toolbar}>
          <div className={styles.searchCol}>
            <FormField label="Search">
              <span className={styles.searchWrap}>
                <Search size={16} aria-hidden="true" />
                <input
                  className={styles.searchInput}
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by subject, school or ticket ID…"
                  aria-label="Search tickets"
                />
              </span>
            </FormField>
          </div>
          <div className={styles.filterCol}>
            <FormField label="School">
              <Select
                value={schoolFilter}
                onChange={(event) => setSchoolFilter(event.target.value)}
                aria-label="Filter by school"
              >
                <option value="">All Schools</option>
                {schoolOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
            </FormField>
          </div>
          <div className={styles.filterCol}>
            <FormField label="Status">
              <Select
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setBucketKey("");
                }}
                aria-label="Filter by status"
              >
                <option value="">All Statuses</option>
                {SUPPORT_STATUSES.map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </Select>
            </FormField>
          </div>
          <div className={styles.filterCol}>
            <FormField label="Sort">
              <Select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                aria-label="Sort tickets"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </Select>
            </FormField>
          </div>
          {hasFilters && (
            <div className={styles.clearCol}>
              <button className="btn ghost sm" type="button" onClick={clearFilters}>
                <X size={14} aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
          )}
        </div>

        {loading && !hasLoaded && <Spinner label="Loading tickets…" />}
        <ErrorBanner message={error} />

        {hasLoaded && (
          <>
            {loading && (
              <span className={styles.refreshing} role="status">Refreshing…</span>
            )}
            <div className={styles.tableWrap}>
              <table className={`${styles.table} data-table`}>
                <thead>
                  <tr>
                    <th className={styles.colSubject}>Subject</th>
                    <th className={styles.colSchool}>School</th>
                    <th className={styles.colId}>Ticket ID</th>
                    <th className={styles.colUpdate}>Last Update</th>
                    <th className={styles.colStatus}>Status</th>
                    <th className={styles.colAction}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.pageItems.length ? (
                    pager.pageItems.map((ticket) => {
                      const isSelected = String(selectedId) === String(ticket.ticket_id);
                      return (
                        <tr
                          key={ticket.ticket_id}
                          className={isSelected ? styles.selectedRow : ""}
                          onClick={() => openTicket(ticket.ticket_id)}
                        >
                          <td className={styles.colSubject}>
                            <button
                              type="button"
                              className={styles.subjectButton}
                              onClick={(event) => {
                                event.stopPropagation();
                                openTicket(ticket.ticket_id);
                              }}
                            >
                              {ticket.subject}
                            </button>
                          </td>
                          <td className={styles.colSchool}>{ticket.school_name || "—"}</td>
                          <td className={styles.colId}>#{ticket.ticket_id}</td>
                          <td className={styles.colUpdate}>{formatTicketTime(lastUpdated(ticket)) || "—"}</td>
                          <td className={styles.colStatus}>
                            <button
                              type="button"
                              className={styles.statusButton}
                              onClick={(event) => {
                                event.stopPropagation();
                                openStatus(ticket.ticket_id);
                              }}
                              aria-label={`Update status of ticket ${ticket.ticket_id}`}
                            >
                              <Pill tone={statusTone(ticket.status)}>{ticket.status}</Pill>
                            </button>
                          </td>
                          <td className={styles.colAction}>
                            <button
                              className={`btn ghost sm ${styles.viewButton}`}
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                openTicket(ticket.ticket_id);
                              }}
                            >
                              <Eye size={14} aria-hidden="true" />
                              <span>View</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6}>
                        <Empty>
                          {hasFilters
                            ? "No tickets match your search or filters."
                            : "No support tickets yet."}
                        </Empty>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {pager.total > 0 && (
              <div className={styles.footerRow}>
                <span className={styles.range}>
                  Showing {pager.start + 1}–{pager.end} of {pager.total} tickets
                </span>
                <Pagination {...pager} />
              </div>
            )}
          </>
        )}
      </section>

      {drawer === "ticket" && selectedId != null && (
        <SupportTicketDrawer
          key={`ticket-${selectedId}`}
          ticketId={selectedId}
          onClose={requestClose}
          onChanged={refreshQueue}
          onOpenStatus={(id) => {
            if (!confirmDiscard()) return;
            setSelectedId(id);
            setDrawer("status");
          }}
          onDirtyChange={setDirty}
        />
      )}

      {drawer === "status" && selectedId != null && (
        <SupportStatusDrawer
          key={`status-${selectedId}`}
          ticketId={selectedId}
          onClose={requestClose}
          onDone={finishStatus}
          onChanged={refreshQueue}
          onDirtyChange={setDirty}
        />
      )}
    </MasterShell>
  );
}
