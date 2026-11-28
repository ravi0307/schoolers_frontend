import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, MailOpen, RotateCcw, Search } from "lucide-react";
import TeacherShell from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../context/ToastContext";
import * as communicationApi from "../../api/communication";
import { apiErrorMessage } from "../../api/client";
import { asArray, formatDateTime } from "../../utils/teacherPortal";

const PAGE_SIZE = 10;
const FILTERS = { search: "", category: "", priority: "", read_status: "" };

function toneForPriority(priority) {
  if (priority === "high" || priority === "urgent") return "warn";
  if (priority === "low") return "mute";
  return "ok";
}

export default function TeacherNotifications() {
  const navigate = useNavigate();
  const toast = useToast();
  const [filters, setFilters] = useState(FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(false);

  const query = useMemo(
    () => ({
      page,
      page_size: PAGE_SIZE,
      sort: "newest",
      ...Object.fromEntries(
        Object.entries(filters).filter(([, value]) => value !== "" && value != null)
      ),
    }),
    [filters, page]
  );

  const {
    data: result,
    loading,
    error,
    refetch,
  } = useApi(() => communicationApi.teacherNotifications(query), [query]);
  const { data: unread, refetch: refetchUnread } = useApi(
    () => communicationApi.teacherUnreadCount(),
    []
  );

  const items = asArray(result?.items);
  const unreadCount = Array.isArray(unread) ? 0 : Number(unread?.count) || 0;

  const refresh = useCallback(() => {
    refetch();
    refetchUnread();
  }, [refetch, refetchUnread]);

  function updateFilter(key, value) {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function commitSearch() {
    updateFilter("search", searchInput.trim());
  }

  function resetFilters() {
    setSearchInput("");
    setPage(1);
    setFilters(FILTERS);
  }

  async function changeRead(notificationId, read) {
    setBusy(true);
    try {
      if (read) {
        await communicationApi.markTeacherNotificationRead(notificationId);
      } else {
        await communicationApi.markTeacherNotificationUnread(notificationId);
      }
      refresh();
      toast(read ? "Marked as read" : "Marked as unread");
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function markAllRead() {
    setBusy(true);
    try {
      await communicationApi.markAllTeacherNotificationsRead();
      refresh();
      toast("All notices marked as read");
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const pageCount = Math.max(1, Number(result?.total_pages) || 1);
  const total = Number(result?.total) || 0;
  const start = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const end = Math.min(page * PAGE_SIZE, total);

  return (
    <TeacherShell>
      <PageHeader
        title="Notifications"
        subtitle="School notices addressed to you, scoped to your teacher account."
        badge={unreadCount ? `${unreadCount} unread` : null}
        action={unreadCount ? (
          <button className="btn primary" type="button" onClick={markAllRead} disabled={busy}>
            <CheckCheck size={16} aria-hidden="true" /> Mark all read
          </button>
        ) : null}
      />
      <ErrorBanner message={error} />

      <section className="card white" style={{ marginBottom: 16 }}>
        <div className="grid3">
          <div className="field">
            <label htmlFor="notice-search">Search</label>
            <div className="input-with-icon">
              <Search size={16} aria-hidden="true" />
              <input
                id="notice-search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") commitSearch();
                }}
                placeholder="Search your notices"
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="notice-status">Status</label>
            <select
              id="notice-status"
              value={filters.read_status}
              onChange={(event) => updateFilter("read_status", event.target.value)}
            >
              <option value="">All</option>
              <option value="unread">Unread</option>
              <option value="read">Read</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="notice-priority">Priority</label>
            <select
              id="notice-priority"
              value={filters.priority}
              onChange={(event) => updateFilter("priority", event.target.value)}
            >
              <option value="">All</option>
              <option value="high">High</option>
              <option value="normal">Normal</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>
        <div className="cta-row">
          <button className="btn ghost sm" type="button" onClick={commitSearch}>Search</button>
          <button className="btn ghost sm" type="button" onClick={resetFilters}>Reset</button>
        </div>
      </section>

      <section className="card white">
        <div className="section-label">My inbox</div>
        {loading ? (
          <Spinner />
        ) : items.length ? (
          <>
            {items.map((item) => {
              const expanded = openId === item.notification_id;
              return (
                <div key={item.notification_id} className="listitem" style={{ flexWrap: "wrap" }}>
                  <div className="avatar" aria-hidden="true"><Bell size={18} /></div>
                  <div className="meta" style={{ flex: 1 }}>
                    <b>{item.title}</b>
                    <span>{formatDateTime(item.created_at)} · {item.category}</span>
                    {expanded && <p>{item.message}</p>}
                    {expanded && item.deep_link && (
                      <button
                        className="btn ghost sm"
                        type="button"
                        onClick={() => navigate(item.deep_link)}
                      >
                        Open linked page
                      </button>
                    )}
                  </div>
                  <Pill tone={item.read_at ? "mute" : "ok"}>
                    {item.read_at ? "Read" : "Unread"}
                  </Pill>
                  <Pill tone={toneForPriority(item.priority)}>{item.priority || "normal"}</Pill>
                  <button
                    className="btn ghost sm"
                    type="button"
                    onClick={() => setOpenId(expanded ? null : item.notification_id)}
                  >
                    {expanded ? "Hide" : "View"}
                  </button>
                  <button
                    className="btn ghost sm"
                    type="button"
                    disabled={busy}
                    onClick={() => changeRead(item.notification_id, !item.read_at)}
                  >
                    {item.read_at ? <RotateCcw size={14} aria-hidden="true" /> : <MailOpen size={14} aria-hidden="true" />}
                    {item.read_at ? "Unread" : "Read"}
                  </button>
                </div>
              );
            })}
            <Pagination
              page={page}
              setPage={setPage}
              pageCount={pageCount}
              total={total}
              start={start}
              end={end}
              pageSize={PAGE_SIZE}
              label="notifications"
            />
          </>
        ) : (
          <Empty
            icon={<Bell size={22} />}
            title="Inbox zero"
            description="School notices sent to you will appear here."
          />
        )}
      </section>
    </TeacherShell>
  );
}
