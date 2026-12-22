import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  MessageCircle,
  Plus,
  RefreshCw,
  Search as SearchIcon,
  Ticket as TicketIcon,
  UserCheck,
  X as XIcon,
  XCircle,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useAuth } from "../../context/AuthContext";
import { useApi } from "../../hooks/useApi";
import * as supportApi from "../../api/support";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Badge from "../../components/ui/Badge";
import DataTable from "../../components/ui/DataTable";
import SupportCreateDrawer from "../../components/support/SupportCreateDrawer";
import SupportTicketDrawer from "../../components/support/SupportTicketDrawer";
import {
  STATUS_BUCKETS,
  SUPPORT_STATUSES,
  formatTicketTimeParts,
  statusBadgeVariant,
  ticketCounts,
} from "../../utils/support";
import styles from "./AdminSupport.module.css";

const PAGE_SIZE_OPTIONS = [5, 10, 20];

const KPI_ICONS = {
  total: TicketIcon,
  open: Clock,
  in_progress: Clock,
  assigned: UserCheck,
  completed: CheckCircle2,
  cancelled: XCircle,
};

const TONE_CLASSES = {
  info: styles.toneInfo,
  warn: styles.toneWarn,
  ok: styles.toneOk,
  mute: styles.toneMute,
};

/**
 * Contact Support, admin side.
 *
 * The ticket listing is the page: filters, sorting and pagination stay mounted
 * while Create Ticket and Ticket Details open in the shared RightDrawer.
 */
export default function AdminSupport() {
  const { user } = useAuth();
  const schoolId = user.schoolId;
  const toast = useToast();

  const { data, loading, error, refetch } = useApi(
    () => supportApi.listTickets(),
    [],
  );
  const allData = useMemo(() => (Array.isArray(data) ? data : []), [data]);
  const hasLoaded = Array.isArray(data);

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  // Filter state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sort, setSort] = useState("Newest first");
  const [pageSize, setPageSize] = useState(10);

  const counts = useMemo(() => ticketCounts(allData), [allData]);
  const categories = useMemo(() => {
    const catSet = new Set(allData.map((ticket) => ticket.category).filter(Boolean));
    return [...catSet].sort();
  }, [allData]);

  const filtered = useMemo(() => {
    const list = allData.filter((ticket) => {
      const query = search.trim().toLowerCase();
      if (query) {
        const subject = (ticket.subject || "").toLowerCase();
        const id = String(ticket.ticket_id || "");
        if (!subject.includes(query) && !id.includes(query)) return false;
      }
      if (statusFilter && ticket.status !== statusFilter) return false;
      if (categoryFilter && ticket.category !== categoryFilter) return false;
      return true;
    });
    list.sort((a, b) => {
      const at = new Date(a.created_at || 0).getTime();
      const bt = new Date(b.created_at || 0).getTime();
      return sort === "Oldest first" ? at - bt : bt - at;
    });
    return list;
  }, [allData, search, statusFilter, categoryFilter, sort]);

  const resetKey = `${search}|${statusFilter}|${categoryFilter}|${sort}`;
  const pager = usePagination(filtered, pageSize, resetKey);

  const activeFilterCount = [search.trim(), statusFilter, categoryFilter].filter(Boolean).length;

  function refreshTickets() {
    refetch().catch(() => {});
  }

  function handleClearFilters() {
    setSearch("");
    setStatusFilter("");
    setCategoryFilter("");
    setSort("Newest first");
    pager.setPage(1);
  }

  function handleTicketCreated() {
    setCreateOpen(false);
    refreshTickets();
  }

  return (
    <AdminShell>
      <PageHeader
        title="Contact Support"
        subtitle="Raise an issue, communicate with the Master Admin, and track your support requests until resolution."
        action={
          <div className={styles.pageActions}>
            <Button
              variant="outline"
              onClick={refreshTickets}
              disabled={loading}
              aria-label="Refresh tickets"
              title="Refresh"
            >
              <RefreshCw size={16} aria-hidden="true" />
              <span>Refresh</span>
            </Button>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus size={16} aria-hidden="true" />
              <span>Create Ticket</span>
            </Button>
          </div>
        }
      />

      <section className={styles.summaryGrid} aria-label="Ticket summary">
        {STATUS_BUCKETS.map((bucket) => {
          const Icon = KPI_ICONS[bucket.key] || TicketIcon;
          return (
            <Card key={bucket.key} variant="raised" className={styles.summaryCard}>
              <span
                className={`${styles.summaryIcon} ${TONE_CLASSES[bucket.tone] || styles.toneInfo}`}
                aria-hidden="true"
              >
                <Icon size={20} />
              </span>
              <div className={styles.summaryContent}>
                <div className={styles.summaryValue}>
                  {hasLoaded ? counts[bucket.key] ?? 0 : "–"}
                </div>
                <div className={styles.summaryLabel}>{bucket.label}</div>
              </div>
            </Card>
          );
        })}
      </section>

      <section className={styles.listSection} aria-labelledby="your-tickets-title">
        <div className={styles.sectionHead}>
          <div className={styles.titleRow}>
            <h2 id="your-tickets-title" className={styles.sectionTitle}>Your Tickets</h2>
            <span className={styles.countBadge}>
              {hasLoaded ? `${allData.length} ${allData.length === 1 ? "Ticket" : "Tickets"}` : "Loading…"}
            </span>
          </div>
        </div>

        <Card variant="raised" className={styles.filterCard}>
          <div className={styles.filterRow}>
            <div className={styles.filterField}>
              <FormField label="Search">
                <Input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by ticket ID or subject..."
                  aria-label="Search tickets"
                  leftIcon={<SearchIcon size={16} aria-hidden="true" />}
                />
              </FormField>
            </div>
            <div className={styles.filterField}>
              <FormField label="Status">
                <Select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  aria-label="Status"
                >
                  <option value="">All</option>
                  {SUPPORT_STATUSES.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </Select>
              </FormField>
            </div>
            <div className={styles.filterField}>
              <FormField label="Category">
                <Select
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  aria-label="Category"
                >
                  <option value="">All</option>
                  {categories.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </Select>
              </FormField>
            </div>
            <div className={styles.filterField}>
              <FormField label="Sort By">
                <Select
                  value={sort}
                  onChange={(event) => setSort(event.target.value)}
                  aria-label="Sort by"
                >
                  <option value="Newest first">Newest</option>
                  <option value="Oldest first">Oldest</option>
                </Select>
              </FormField>
            </div>
            <div className={styles.filterActions}>
              <Button
                size="sm"
                onClick={() => {
                  pager.setPage(1);
                  toast(activeFilterCount > 0 ? "Filters applied" : "Showing all tickets");
                }}
              >
                <Filter size={15} aria-hidden="true" />
                <span>Apply Filters</span>
              </Button>
              <Button variant="outline" size="sm" onClick={handleClearFilters}>
                <XIcon size={15} aria-hidden="true" />
                <span>Clear Filters</span>
              </Button>
            </div>
          </div>
          {activeFilterCount > 0 && (
            <span className={styles.activeFilters}>
              <SearchIcon size={14} aria-hidden="true" />
              {activeFilterCount === 1 ? "1 active filter" : `${activeFilterCount} active filters`}
            </span>
          )}
        </Card>

        <Card className={styles.listCard} padding="none">
          {loading && !hasLoaded ? (
            <div className={styles.statePad}>
              <Spinner label="Loading tickets…" />
            </div>
          ) : error && !hasLoaded ? (
            <div className={styles.statePad}>
              <ErrorBanner message={error} />
              <Button variant="outline" size="sm" onClick={refreshTickets}>Retry</Button>
            </div>
          ) : (
            <>
              {error && (
                <div className={styles.inlineError}>
                  <ErrorBanner message={error} />
                </div>
              )}
              <DataTable label="Support tickets">
                <table className={`data-table ${styles.ticketTable}`}>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Subject</th>
                      <th>Category</th>
                      <th>Created</th>
                      <th className={styles.messagesHead}>Messages</th>
                      <th>Status</th>
                      <th className={styles.actionHead}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pager.pageItems.length ? (
                      pager.pageItems.map((ticket) => {
                        const created = formatTicketTimeParts(ticket.created_at);
                        const isSelected = selectedId === ticket.ticket_id;
                        return (
                          <tr
                            key={ticket.ticket_id}
                            className={`${styles.ticketRow} ${isSelected ? styles.selectedRow : ""}`}
                            onClick={() => setSelectedId(ticket.ticket_id)}
                          >
                            <td className={styles.ticketId}>#{ticket.ticket_id}</td>
                            <td className={styles.subjectCell}>
                              <span className={styles.subjectText}>{ticket.subject}</span>
                            </td>
                            <td className={styles.badgeCell}>
                              <Badge variant="secondary">{ticket.category || "Uncategorized"}</Badge>
                            </td>
                            <td className={styles.createdCell}>
                              {created ? (
                                <>
                                  <span className={styles.createdDate}>{created.date}</span>
                                  <span className={styles.createdTime}>{created.time}</span>
                                </>
                              ) : "—"}
                            </td>
                            <td className={styles.messagesCell}>
                              <span className={styles.messageCount}>
                                <MessageCircle size={13} aria-hidden="true" />
                                {ticket.message_count}
                              </span>
                            </td>
                            <td className={styles.badgeCell}>
                              <Badge variant={statusBadgeVariant(ticket.status)}>{ticket.status}</Badge>
                            </td>
                            <td className={styles.actionCell}>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setSelectedId(ticket.ticket_id);
                                }}
                                aria-label={`View details for ticket ${ticket.ticket_id}`}
                              >
                                <Eye size={14} aria-hidden="true" />
                                <span>View Details</span>
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={7}>
                          <Empty>No tickets match your search or filters.</Empty>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </DataTable>
              {pager.total > 0 && (
                <div className={styles.pagerWrap}>
                  <Pagination
                    {...pager}
                    alwaysShow
                    pageSizeOptions={PAGE_SIZE_OPTIONS}
                    onPageSizeChange={setPageSize}
                  />
                </div>
              )}
            </>
          )}
        </Card>
      </section>

      {createOpen && (
        <SupportCreateDrawer
          schoolId={schoolId}
          onClose={() => setCreateOpen(false)}
          onCreated={handleTicketCreated}
        />
      )}
      {selectedId != null && (
        <SupportTicketDrawer
          ticketId={selectedId}
          schoolId={schoolId}
          onClose={() => setSelectedId(null)}
          onChanged={refreshTickets}
        />
      )}
    </AdminShell>
  );
}
