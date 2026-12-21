import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bell,
  BookOpen,
  Bus,
  CalendarDays,
  CircleCheck,
  Clock3,
  Download,
  Eye,
  FileText,
  Info,
  Megaphone,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  UsersRound,
} from "lucide-react";
import TeacherShell from "../../components/layout/TeacherShell";
import { useAuth } from "../../context/AuthContext";
import { useTeacherContext } from "../../context/TeacherContext";
import PageHeader from "../../components/ui/PageHeader";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import RightDrawer from "../../components/ui/RightDrawer";
import { ConfirmDialog, Empty, ErrorBanner, Spinner } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useRowMenu } from "../../hooks/useRowMenu";
import { useToast } from "../../context/ToastContext";
import * as communicationApi from "../../api/communication";
import * as academicsApi from "../../api/academics";
import { apiErrorMessage } from "../../api/client";
import { asArray, classLabel, formatDateParts } from "../../utils/teacherPortal";
import { isOwnBroadcast } from "../../utils/broadcastAuthor";
import styles from "./TeacherBroadcasts.module.css";

const PAGE_SIZE = 10;
const PAGE_SIZE_OPTIONS = [PAGE_SIZE, 25, 50];
const CATEGORIES = ["general", "academic", "events", "holidays", "transport", "administration"];
const DEFAULT_FILTERS = { search: "", audience: "all", category: "all", status: "all", dateFrom: "", dateTo: "" };

function plainMessage(value) {
  if (typeof document === "undefined") return String(value || "").replace(/<[^>]*>/g, " ");
  const parsed = new DOMParser().parseFromString(value || "", "text/html");
  return parsed.body.textContent || "";
}

function snippet(value, limit = 70) {
  const text = plainMessage(value).replace(/\s+/g, " ").trim();
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

function labelForStatus(status) {
  return ({ published: "Published", draft: "Draft", expired: "Expired", archived: "Archived" })[status] || status || "Unknown";
}

function titleCase(value) {
  return String(value || "general").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function broadcastIcon(category) {
  const key = String(category || "").toLowerCase();
  if (key.includes("academic")) return BookOpen;
  if (key.includes("event") || key.includes("holiday")) return CalendarDays;
  if (key.includes("transport")) return Bus;
  if (key.includes("administration")) return Info;
  if (key.includes("general")) return FileText;
  return Bell;
}

function scopeLabel(scope) {
  return ({
    school: "Entire school",
    class: "Class",
    route: "Transport route",
    pilot: "Pilot group",
  })[scope] || "Unknown audience";
}

export default function TeacherBroadcasts() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const { classIds } = useTeacherContext();
  const toast = useToast();
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [sort, setSort] = useState({ key: "created_at", dir: "desc" });
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState(null);
  const [detailSection, setDetailSection] = useState(null);
  const [menuId, setMenuId] = useState(null);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const audienceRef = useRef(null);
  const deliveryRef = useRef(null);
  const menuRef = useRef(null);

  const { data, loading, error, refetch } = useApi(() => communicationApi.listBroadcasts(), []);
  const { data: classRows } = useApi(() => academicsApi.listClasses(), []);

  const classes = useMemo(
    () => asArray(classRows).filter((row) => (
      classIds.some((id) => String(id) === String(row.class_id ?? row.id))
    )),
    [classRows, classIds],
  );

  const allItems = useMemo(() => asArray(data), [data]);
  const ownItems = useMemo(() => allItems.filter((item) => isOwnBroadcast(item, user)), [allItems, user]);
  const receivedItems = useMemo(() => allItems.filter((item) => !isOwnBroadcast(item, user)), [allItems, user]);
  const activeTab = ["sent", "drafts", "received"].includes(params.get("tab")) ? params.get("tab") : "sent";
  const broadcastParam = params.get("broadcast");

  const tabItems = activeTab === "received"
    ? receivedItems
    : activeTab === "drafts"
      ? ownItems.filter((item) => item.publication_status === "draft")
      : ownItems.filter((item) => item.publication_status !== "draft");

  const categoryOptions = useMemo(
    () => [...new Set([...CATEGORIES, ...allItems.map((item) => item.category).filter(Boolean)])].sort(),
    [allItems],
  );

  const filtered = useMemo(() => {
    const needle = filters.search.trim().toLowerCase();
    const from = filters.dateFrom ? new Date(`${filters.dateFrom}T00:00:00`).getTime() : null;
    const to = filters.dateTo ? new Date(`${filters.dateTo}T23:59:59.999`).getTime() : null;
    return tabItems
      .filter((item) => {
        if (filters.status !== "all" && item.publication_status !== filters.status) return false;
        if (filters.category !== "all" && item.category !== filters.category) return false;
        if (filters.audience !== "all" && item.scope !== filters.audience) return false;
        const created = item.created_at ? new Date(item.created_at).getTime() : null;
        if (from != null && (created == null || created < from)) return false;
        if (to != null && (created == null || created > to)) return false;
        if (needle) {
          const haystack = `${item.title || ""} ${plainMessage(item.message)} ${item.sender_name || ""}`.toLowerCase();
          if (!haystack.includes(needle)) return false;
        }
        return true;
      })
      .sort((left, right) => {
        const leftDate = new Date(left[sort.key] || 0).getTime() || 0;
        const rightDate = new Date(right[sort.key] || 0).getTime() || 0;
        if (leftDate === rightDate) {
          return new Date(right.created_at || 0) - new Date(left.created_at || 0);
        }
        return sort.dir === "asc" ? leftDate - rightDate : rightDate - leftDate;
      });
  }, [filters, sort, tabItems]);

  const resetKey = `${activeTab}|${filters.search}|${filters.audience}|${filters.category}|${filters.status}|${filters.dateFrom}|${filters.dateTo}`;
  const {
    page,
    setPage,
    pageCount,
    pageItems,
    total,
    start,
    end,
  } = usePagination(filtered, pageSize, resetKey);

  useEffect(() => {
    setMenuId(null);
    setMenuAnchor(null);
  }, [resetKey]);

  useEffect(() => {
    // Keep the drawer in sync with the ?broadcast= parameter so browser Back
    // (which drops the parameter) also closes the drawer, and a stale id that
    // no longer matches a broadcast does not keep a removed item open.
    if (!broadcastParam) {
      setSelected(null);
      setDetailSection(null);
      return;
    }
    if (!allItems.length) return;
    const item = allItems.find((broadcast) => String(broadcast.broadcast_id) === broadcastParam);
    if (item) setSelected(item);
    else {
      setSelected(null);
      setDetailSection(null);
    }
  }, [allItems, broadcastParam]);

  useEffect(() => {
    if (!selected || !detailSection) return;
    const node = detailSection === "audience" ? audienceRef.current : deliveryRef.current;
    node?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected, detailSection]);

  const closeMenu = useCallback(() => {
    setMenuId(null);
    setMenuAnchor(null);
  }, []);

  const { style: menuStyle, onKeyDown: onMenuKeyDown } = useRowMenu(menuAnchor, menuRef, closeMenu);

  useEffect(() => {
    if (menuId == null) return undefined;
    const onPointerDown = (event) => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest('[data-row-menu="true"]')) return;
      if (menuRef.current?.contains(event.target)) return;
      closeMenu();
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeMenu();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuId, closeMenu]);

  const counts = useMemo(() => {
    const byStatus = (status) => ownItems.filter((item) => item.publication_status === status).length;
    return {
      total: ownItems.length,
      published: byStatus("published"),
      drafts: byStatus("draft"),
      expired: byStatus("expired"),
      archived: byStatus("archived"),
    };
  }, [ownItems]);

  const kpis = [
    { key: "total", label: "Total Broadcasts", value: counts.total, icon: Megaphone, tone: "blue" },
    { key: "published", label: "Published", value: counts.published, icon: CircleCheck, tone: "green" },
    { key: "drafts", label: "Drafts", value: counts.drafts, icon: FileText, tone: "purple" },
    { key: "expired", label: "Expired", value: counts.expired, icon: Clock3, tone: "amber" },
    { key: "archived", label: "Archived", value: counts.archived, icon: Archive, tone: "slate" },
  ];

  const tabs = [
    { key: "sent", label: "Sent Broadcasts", icon: Send, count: ownItems.filter((item) => item.publication_status !== "draft").length },
    { key: "drafts", label: "Draft Broadcasts", icon: FileText, count: counts.drafts },
    { key: "received", label: "Received Broadcasts", icon: Bell, count: receivedItems.length },
  ];

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function selectTab(tab) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set("tab", tab);
      next.delete("broadcast");
      return next;
    });
  }

  function toggleSort(key) {
    setSort((current) => (
      current.key === key
        ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "desc" }
    ));
  }

  function sortIcon(key) {
    if (sort.key !== key) return <ArrowUpDown size={13} aria-hidden="true" />;
    return sort.dir === "asc" ? <ArrowUp size={13} aria-hidden="true" /> : <ArrowDown size={13} aria-hidden="true" />;
  }

  function openBroadcast(item, section = null) {
    setSelected(item);
    setDetailSection(section);
    closeMenu();
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set("broadcast", item.broadcast_id);
      return next;
    });
  }

  function closeDrawer() {
    setSelected(null);
    setDetailSection(null);
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("broadcast");
      return next;
    });
  }

  async function removeDraft() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await communicationApi.deleteBroadcast(deleteTarget.broadcast_id);
      setDeleteTarget(null);
      closeDrawer();
      refetch().catch(() => {});
      toast("Draft deleted");
    } catch (requestError) {
      toast(apiErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function downloadAttachment(broadcast, file) {
    try {
      await communicationApi.downloadBroadcastAttachment(broadcast.broadcast_id, file.attachment_id, file.original_name);
    } catch (requestError) {
      toast(apiErrorMessage(requestError));
    }
  }

  async function downloadAll(broadcast) {
    const files = asArray(broadcast?.attachments);
    if (!files.length) return;
    try {
      for (const file of files) {
        await communicationApi.downloadBroadcastAttachment(broadcast.broadcast_id, file.attachment_id, file.original_name);
      }
    } catch (requestError) {
      toast(apiErrorMessage(requestError));
    }
  }

  const activeMenu = pageItems.find((item) => item.broadcast_id === menuId) || null;
  const activeMenuIsOwnDraft = activeMenu
    && activeMenu.publication_status === "draft"
    && isOwnBroadcast(activeMenu, user);
  const selectedFiles = asArray(selected?.attachments);
  const selectedIsOwnDraft = selected
    && selected.publication_status === "draft"
    && isOwnBroadcast(selected, user);
  const selectedCreated = selected ? formatDateParts(selected.created_at) : null;
  const selectedPublished = selected ? formatDateParts(selected.published_at) : null;
  const SelectedIcon = selected ? broadcastIcon(selected.category) : Megaphone;
  const selectedClasses = selected?.scope === "class" ? classLabel(selected.class_id, classes) : "";

  return (
    <TeacherShell>
      <div className={styles.page}>
        <PageHeader
          className={styles.pageHeader}
          title="Broadcasts"
          subtitle="Manage your announcements, sent broadcasts and drafts."
          icon={<Megaphone size={26} aria-hidden="true" />}
          action={(
            <button className="btn primary" type="button" onClick={() => navigate("/teacher/broadcast")}>
              <Plus size={17} aria-hidden="true" /> Create Broadcast
            </button>
          )}
        />

        <ErrorBanner message={error} />

        <section className={styles.kpiGrid} aria-label="Broadcast summary">
          {kpis.map(({ key, label, value, icon: Icon, tone }) => (
            <div key={key} className={styles.kpiCard} data-tone={tone}>
              <span className={styles.kpiIcon}><Icon size={23} aria-hidden="true" /></span>
              <span className={styles.kpiText}>
                <span>{label}</span>
                <strong>{loading ? "—" : value}</strong>
              </span>
            </div>
          ))}
        </section>

        <div className={styles.tabs} role="tablist" aria-label="Broadcast folders">
          {tabs.map(({ key, label, icon: Icon, count }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              className={activeTab === key ? styles.activeTab : ""}
              onClick={() => selectTab(key)}
            >
              <Icon size={16} aria-hidden="true" />
              {label} <span className={styles.tabCount}>({loading ? "—" : count})</span>
            </button>
          ))}
        </div>

        <section className={styles.filters} aria-label="Broadcast filters">
          <label className={styles.searchField}>
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Search by title or message..."
              aria-label="Search broadcasts"
            />
          </label>
          <select
            className={styles.selectField}
            value={filters.audience}
            onChange={(event) => updateFilter("audience", event.target.value)}
            aria-label="Filter by audience"
          >
            <option value="all">All Audiences</option>
            <option value="school">School-wide</option>
            <option value="class">Class</option>
            <option value="route">Transport route</option>
            <option value="pilot">Pilot group</option>
          </select>
          <select
            className={styles.selectField}
            value={filters.category}
            onChange={(event) => updateFilter("category", event.target.value)}
            aria-label="Filter by category"
          >
            <option value="all">All Categories</option>
            {categoryOptions.map((category) => (
              <option key={category} value={category}>{titleCase(category)}</option>
            ))}
          </select>
          <select
            className={styles.selectField}
            value={filters.status}
            onChange={(event) => updateFilter("status", event.target.value)}
            aria-label="Filter by status"
          >
            <option value="all">All Status</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="expired">Expired</option>
            <option value="archived">Archived</option>
          </select>
          <div className={styles.dateRange}>
            <CalendarDays size={16} aria-hidden="true" />
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(event) => updateFilter("dateFrom", event.target.value)}
              aria-label="Created from"
            />
            <span aria-hidden="true">–</span>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(event) => updateFilter("dateTo", event.target.value)}
              aria-label="Created to"
            />
          </div>
          <button className={styles.resetButton} type="button" onClick={() => setFilters(DEFAULT_FILTERS)}>
            <RotateCcw size={15} aria-hidden="true" /> Reset
          </button>
        </section>

        <section className={styles.tableCard} aria-label="Broadcasts">
          {loading ? (
            <div className={styles.state}><Spinner /></div>
          ) : pageItems.length ? (
            <>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th className={styles.indexCol}>#</th>
                      <th>Title</th>
                      <th>Audience</th>
                      <th>Recipients</th>
                      <th>
                        <button className={styles.sortButton} type="button" onClick={() => toggleSort("created_at")}>
                          Created Date {sortIcon("created_at")}
                        </button>
                      </th>
                      <th>
                        <button className={styles.sortButton} type="button" onClick={() => toggleSort("published_at")}>
                          Published Date {sortIcon("published_at")}
                        </button>
                      </th>
                      <th>Status</th>
                      <th className={styles.actionCol}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageItems.map((item, index) => {
                      const isOwn = isOwnBroadcast(item, user);
                      const Icon = broadcastIcon(item.category);
                      const stamp = formatDateParts(item.created_at);
                      const published = formatDateParts(item.published_at);
                      const isDraft = item.publication_status === "draft";
                      return (
                        <tr key={item.broadcast_id}>
                          <td className={styles.indexCol}>{(page - 1) * pageSize + index + 1}</td>
                          <td>
                            <button className={styles.titleCell} type="button" onClick={() => openBroadcast(item)}>
                              <span className={styles.rowIcon} data-category={item.category || "general"}>
                                <Icon size={17} aria-hidden="true" />
                              </span>
                              <span className={styles.rowCopy}>
                                <strong>{item.title || "Untitled broadcast"}</strong>
                                <span>{snippet(item.message) || "No message"}</span>
                              </span>
                            </button>
                          </td>
                          <td>
                            <span className={styles.audiencePill}>
                              <UsersRound size={14} aria-hidden="true" />
                              {item.scope === "class" ? classLabel(item.class_id, classes) : scopeLabel(item.scope)}
                            </span>
                          </td>
                          <td>
                            <span className={styles.mutedValue} title="Recipient counts are not recorded for broadcasts">—</span>
                          </td>
                          <td className={styles.dateCell}>
                            {stamp.date}
                            {stamp.time && <span>{stamp.time}</span>}
                          </td>
                          <td className={styles.dateCell}>
                            {published.date}
                            {published.time && <span>{published.time}</span>}
                          </td>
                          <td>
                            <span className={styles.statusPill} data-status={item.publication_status}>
                              {labelForStatus(item.publication_status)}
                            </span>
                          </td>
                          <td className={styles.actionCol}>
                            <div className={styles.rowActions} data-row-menu="true">
                              {isOwn && isDraft ? (
                                <button
                                  className={styles.editButton}
                                  type="button"
                                  onClick={() => navigate(`/teacher/broadcast?edit=${item.broadcast_id}`)}
                                >
                                  <Pencil size={15} aria-hidden="true" /> Edit
                                </button>
                              ) : (
                                <button className={styles.viewButton} type="button" onClick={() => openBroadcast(item)}>
                                  <Eye size={15} aria-hidden="true" /> View
                                </button>
                              )}
                              <button
                                className={styles.menuToggle}
                                type="button"
                                aria-label={`More actions for ${item.title || "broadcast"}`}
                                aria-haspopup="menu"
                                aria-expanded={menuId === item.broadcast_id}
                                onClick={(event) => {
                                  if (menuId === item.broadcast_id) {
                                    closeMenu();
                                  } else {
                                    setMenuId(item.broadcast_id);
                                    setMenuAnchor(event.currentTarget);
                                  }
                                }}
                              >
                                <MoreHorizontal size={17} aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {activeMenu && menuAnchor && createPortal(
                <div
                  ref={menuRef}
                  className={styles.menuPortal}
                  style={{ ...menuStyle, width: 216, minWidth: 216 }}
                  role="menu"
                  onKeyDown={onMenuKeyDown}
                >
                  <button role="menuitem" type="button" onClick={() => openBroadcast(activeMenu)}>
                    <Eye size={15} aria-hidden="true" /> View Details
                  </button>
                  <button role="menuitem" type="button" onClick={() => openBroadcast(activeMenu, "audience")}>
                    <UsersRound size={15} aria-hidden="true" /> View Recipients
                  </button>
                  <button role="menuitem" type="button" onClick={() => openBroadcast(activeMenu, "delivery")}>
                    <Send size={15} aria-hidden="true" /> View Delivery Info
                  </button>
                  {activeMenuIsOwnDraft && (
                    <>
                      <button
                        role="menuitem"
                        type="button"
                        onClick={() => { closeMenu(); navigate(`/teacher/broadcast?edit=${activeMenu.broadcast_id}`); }}
                      >
                        <Pencil size={15} aria-hidden="true" /> Edit Draft
                      </button>
                      <button
                        role="menuitem"
                        type="button"
                        onClick={() => { closeMenu(); setDeleteTarget(activeMenu); }}
                      >
                        <Trash2 size={15} aria-hidden="true" /> Delete Draft
                      </button>
                    </>
                  )}
                  <button
                    role="menuitem"
                    type="button"
                    disabled={!asArray(activeMenu.attachments).length}
                    onClick={() => { closeMenu(); downloadAll(activeMenu); }}
                  >
                    <Download size={15} aria-hidden="true" /> Download Attachments
                  </button>
                </div>,
                document.body,
              )}
              <Pagination
                page={page}
                setPage={setPage}
                pageCount={pageCount}
                total={total}
                start={start}
                end={end}
                pageSize={pageSize}
                pageSizeOptions={PAGE_SIZE_OPTIONS}
                onPageSizeChange={setPageSize}
                label="broadcasts"
                alwaysShow
              />
            </>
          ) : (
            <div className={styles.state}>
              <Empty
                icon={<Megaphone size={24} />}
                title={activeTab === "drafts" ? "No drafts" : activeTab === "received" ? "No received broadcasts" : "No broadcasts found"}
                description={activeTab === "drafts"
                  ? "Save an announcement as a draft to continue it later."
                  : "Broadcasts that match your permissions and filters will appear here."}
              >
                {activeTab !== "received" && (
                  <button className="btn primary" type="button" onClick={() => navigate("/teacher/broadcast")}>
                    Create a broadcast
                  </button>
                )}
              </Empty>
            </div>
          )}
        </section>
      </div>

      {selected && (
        <RightDrawer open
          title="Broadcast Details"
          icon={<Megaphone size={19} />}
          onClose={closeDrawer}
          footer={selectedIsOwnDraft ? (
            <>
              <button className="btn danger" type="button" onClick={() => setDeleteTarget(selected)}>
                <Trash2 size={15} /> Delete draft
              </button>
              <button
                className="btn primary"
                type="button"
                onClick={() => navigate(`/teacher/broadcast?edit=${selected.broadcast_id}`)}
              >
                <Pencil size={15} /> Continue editing
              </button>
            </>
          ) : (
            <button className="btn ghost" type="button" onClick={closeDrawer}>Close</button>
          )}
        >
          <div className={styles.detail}>
            <div className={styles.detailHero}>
              <span className={styles.detailHeroIcon} data-category={selected.category || "general"}>
                <SelectedIcon size={27} aria-hidden="true" />
              </span>
              <div className={styles.detailHeroCopy}>
                <h3>{selected.title || "Untitled broadcast"}</h3>
                <div className={styles.detailTags}>
                  <span className={styles.statusPill} data-status={selected.publication_status}>
                    {labelForStatus(selected.publication_status)}
                  </span>
                  <span className={styles.categoryPill} data-category={selected.category || "general"}>
                    {titleCase(selected.category)}
                  </span>
                  {selected.published_at && (
                    <span className={styles.detailStamp}>
                      <CalendarDays size={14} aria-hidden="true" />
                      Published on {formatDateParts(selected.published_at).date}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <section className={styles.messageCard}>
              <h4>Message</h4>
              <p>{plainMessage(selected.message) || "This broadcast has no message."}</p>
            </section>

            <div className={styles.metaGrid}>
              <div className={styles.metaCard}>
                <span>Sender</span>
                <strong>{selected.sender_name || "Unknown sender"}</strong>
                {selected.role_name && <small>{selected.role_name}</small>}
              </div>
              <div className={styles.metaCard}>
                <span>Created On</span>
                <strong>{selectedCreated.date}</strong>
                <small>{selectedCreated.time || "Time unavailable"}</small>
              </div>
              <div className={styles.metaCard}>
                <span>Published On</span>
                <strong>{selectedPublished.date}</strong>
                <small>{selected.published_at ? selectedPublished.time : "Not published"}</small>
              </div>
            </div>

            {selectedFiles.length > 0 && (
              <section className={styles.detailSection}>
                <header className={styles.sectionHeading}>
                  <h4>Attachments ({selectedFiles.length})</h4>
                  <button className={styles.downloadAll} type="button" onClick={() => downloadAll(selected)}>
                    <Download size={15} aria-hidden="true" /> Download All
                  </button>
                </header>
                <div className={styles.attachmentList}>
                  {selectedFiles.map((file) => (
                    <div className={styles.attachmentItem} key={file.attachment_id}>
                      <span className={styles.fileIcon}><FileText size={17} aria-hidden="true" /></span>
                      <span className={styles.fileCopy}>
                        <strong>{file.original_name}</strong>
                        <small>{formatBytes(file.size_bytes)}</small>
                      </span>
                      <button
                        type="button"
                        className={styles.fileDownload}
                        aria-label={`Download ${file.original_name}`}
                        onClick={() => downloadAttachment(selected, file)}
                      >
                        <Download size={16} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className={styles.detailSection} ref={audienceRef} tabIndex={-1}>
              <header className={styles.sectionHeading}>
                <h4>Audience Information</h4>
              </header>
              <div className={styles.audienceGrid}>
                <div className={styles.audienceCard}>
                  <UsersRound size={18} aria-hidden="true" />
                  <span>Recipient type</span>
                  <strong>{scopeLabel(selected.scope)}</strong>
                </div>
                <div className={styles.audienceCard}>
                  <UsersRound size={18} aria-hidden="true" />
                  <span>Selected classes</span>
                  <strong>{selectedClasses || "—"}</strong>
                </div>
                <div className={styles.audienceCard} data-muted="true">
                  <UsersRound size={18} aria-hidden="true" />
                  <span>Total recipients</span>
                  <strong>—</strong>
                  <small>Not tracked</small>
                </div>
              </div>
            </section>

            <section className={styles.detailSection} ref={deliveryRef} tabIndex={-1}>
              <header className={styles.sectionHeading}>
                <h4>Delivery Information</h4>
                <span className={styles.unavailableTag}>Not tracked</span>
              </header>
              <div className={styles.deliveryGrid}>
                <div data-tone="blue"><Send size={18} aria-hidden="true" /><span>Notifications created</span><strong>—</strong></div>
                <div data-tone="green"><CircleCheck size={18} aria-hidden="true" /><span>Delivered</span><strong>—</strong></div>
                <div data-tone="purple"><Eye size={18} aria-hidden="true" /><span>Read</span><strong>—</strong></div>
                <div data-tone="amber"><Clock3 size={18} aria-hidden="true" /><span>Unread</span><strong>—</strong></div>
              </div>
              <p className={styles.deliveryNote}>
                Recipient-level delivery, read receipts and open rates are not recorded for broadcasts, so no
                delivery totals are shown.
              </p>
            </section>
          </div>
        </RightDrawer>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this draft?"
        message="This draft will be removed from your broadcast list. Published broadcasts cannot be deleted by teachers."
        confirmLabel={busy ? "Deleting…" : "Delete draft"}
        onCancel={() => !busy && setDeleteTarget(null)}
        onConfirm={removeDraft}
      />
    </TeacherShell>
  );
}

function formatBytes(size) {
  return Number(size) < 1024 * 1024
    ? `${Math.max(1, Math.round(Number(size) / 1024))} KB`
    : `${(Number(size) / (1024 * 1024)).toFixed(1)} MB`;
}
