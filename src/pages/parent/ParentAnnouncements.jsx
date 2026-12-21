import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Download, Megaphone, RotateCcw, Search } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import Pagination from "../../components/ui/Pagination";
import EmptyState from "../../components/ui/EmptyState";
import { ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import RightDrawer from "../../components/ui/RightDrawer";
import { useParentContext } from "../../context/ParentContext";
import { useToast } from "../../context/ToastContext";
import { useApi } from "../../hooks/useApi";
import * as communicationApi from "../../api/communication";
import { apiErrorMessage } from "../../api/client";
import {
  PAGE_SIZE_OPTIONS,
  attachmentSize,
  buildParentQuery,
  categoryLabel,
  formatDateTime,
  pageBounds,
  plainText,
  priorityTone,
} from "../../utils/parentCommunication";
import comm from "../../components/parent/Communication.module.css";

const EMPTY_FILTERS = {
  search: "",
  category: "",
  priority: "",
  read_status: "",
  sort: "newest",
};

const CATEGORIES = [
  "general",
  "academic",
  "events",
  "holidays",
  "transport",
  "administration",
];

export default function ParentAnnouncements() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const { selectedChildId } = useParentContext();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [openId, setOpenId] = useState(() => location.state?.openId ?? null);
  const [acknowledging, setAcknowledging] = useState(false);
  const [downloading, setDownloading] = useState(null);

  const query = useMemo(
    () => buildParentQuery({ ...filters, page, page_size: pageSize }, selectedChildId),
    [filters, page, pageSize, selectedChildId],
  );

  const {
    data: result,
    loading,
    error,
    refetch,
  } = useApi(() => communicationApi.parentAnnouncements(query), [query]);

  const detailQuery = useMemo(
    () => buildParentQuery({}, selectedChildId),
    [selectedChildId],
  );
  const {
    data: detail,
    loading: detailLoading,
    error: detailError,
    refetch: refetchDetail,
  } = useApi(
    () =>
      openId != null
        ? communicationApi.parentAnnouncementDetail(openId, detailQuery)
        : Promise.resolve(null),
    [openId, detailQuery],
  );

  const bounds = pageBounds(result, pageSize);
  const items = result?.items || [];
  const needsAcknowledgement =
    Boolean(detail?.acknowledgement_required) && !detail?.acknowledged_at;

  useEffect(() => {
    setPage(1);
  }, [selectedChildId]);

  useEffect(() => {
    const requestedId = location.state?.openId;
    if (requestedId != null) setOpenId(requestedId);
  }, [location.key, location.state?.openId]);

  useEffect(() => {
    const reportedPages = Number(result?.total_pages);
    if (Number.isFinite(reportedPages) && page > Math.max(1, reportedPages)) {
      setPage(Math.max(1, reportedPages));
    } else if (result && Number(result.total) === 0 && page > 1) {
      setPage(1);
    }
  }, [page, result]);

  const pager = (
    <Card className={comm.pagerCard}>
      <Pagination
        page={bounds.page}
        setPage={setPage}
        pageCount={Math.max(1, Number(result?.total_pages) || 1)}
        total={bounds.total}
        start={bounds.start}
        end={bounds.end}
        pageSize={pageSize}
        pageSizeOptions={PAGE_SIZE_OPTIONS}
        onPageSizeChange={(size) => {
          setPage(1);
          setPageSize(size);
        }}
        label="announcements"
      />
    </Card>
  );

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
    setFilters(EMPTY_FILTERS);
  }

  const download = useCallback(
    async (attachment) => {
      if (openId == null) return;
      setDownloading(attachment.attachment_id);
      try {
        await communicationApi.downloadParentAttachment(
          openId,
          attachment.attachment_id,
          attachment.original_name,
          detailQuery,
        );
      } catch (err) {
        toast(apiErrorMessage(err));
      } finally {
        setDownloading(null);
      }
    },
    [openId, detailQuery, toast],
  );

  async function acknowledge() {
    if (openId == null) return;
    setAcknowledging(true);
    try {
      await communicationApi.acknowledgeParentAnnouncement(openId);
      toast("Acknowledgement recorded");
      refetchDetail();
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setAcknowledging(false);
    }
  }

  const drawerFooter = (
    <>
      <Button variant="outline" onClick={() => setOpenId(null)}>Close</Button>
      {needsAcknowledgement && (
        <Button variant="primary" loading={acknowledging} onClick={acknowledge}>
          Acknowledge
        </Button>
      )}
    </>
  );

  return (
    <main className={comm.page}>
      <PageHeader
        title="School Announcements"
        subtitle="Official updates, circulars and important information from your school."
        action={
          <Button
            variant="outline"
            onClick={() => navigate("/parent/communication")}
          >
            Communication overview
          </Button>
        }
      />

      <Card className={comm.filterBar}>
        <div className={comm.filterField}>
          <label className={comm.filterLabel} htmlFor="announcement-search">Search</label>
          <div className={comm.searchRow}>
            <Input
              id="announcement-search"
              value={searchInput}
              placeholder="Search announcements"
              onChange={(event) => setSearchInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") commitSearch();
              }}
            />
            <Button variant="outline" onClick={commitSearch} aria-label="Apply search">
              <Search size={16} aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div className={comm.filterField}>
          <label className={comm.filterLabel} htmlFor="announcement-category">Category</label>
          <Select
            id="announcement-category"
            value={filters.category}
            onChange={(event) => updateFilter("category", event.target.value)}
          >
            <option value="">All categories</option>
            {CATEGORIES.map((value) => (
              <option key={value} value={value}>{categoryLabel(value)}</option>
            ))}
          </Select>
        </div>
        <div className={comm.filterField}>
          <label className={comm.filterLabel} htmlFor="announcement-priority">Priority</label>
          <Select
            id="announcement-priority"
            value={filters.priority}
            onChange={(event) => updateFilter("priority", event.target.value)}
          >
            <option value="">All priorities</option>
            <option value="normal">Normal</option>
            <option value="important">Important</option>
            <option value="urgent">Urgent</option>
          </Select>
        </div>
        <div className={comm.filterField}>
          <label className={comm.filterLabel} htmlFor="announcement-status">Status</label>
          <Select
            id="announcement-status"
            value={filters.read_status}
            onChange={(event) => updateFilter("read_status", event.target.value)}
          >
            <option value="">All</option>
            <option value="unread">Action needed</option>
            <option value="read">Acknowledged</option>
          </Select>
        </div>
        <div className={comm.filterField}>
          <label className={comm.filterLabel} htmlFor="announcement-sort">Sort</label>
          <Select
            id="announcement-sort"
            value={filters.sort}
            onChange={(event) => updateFilter("sort", event.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </Select>
        </div>
        <Button variant="outline" onClick={resetFilters}>
          <RotateCcw size={15} aria-hidden="true" />
          Reset
        </Button>
      </Card>

      {error && <ErrorBanner message={error} />}

      {loading ? (
        <Spinner label="Loading announcements" />
      ) : items.length === 0 ? (
        <>
          <EmptyState>No announcements match these filters.</EmptyState>
          {bounds.page > 1 && pager}
        </>
      ) : (
        <div className={comm.list}>
          {items.map((item) => (
            <Card key={item.broadcast_id} className={comm.item}>
              <button
                type="button"
                data-drawer-return-focus
                className={comm.itemButton}
                onClick={() => setOpenId(item.broadcast_id)}
                aria-label={`Open announcement: ${item.title}`}
              >
                <span className={comm.itemIcon} aria-hidden="true"><Megaphone /></span>
                <span className={comm.itemBody}>
                  <span className={comm.itemTitleRow}>
                    <b className={comm.itemTitle}>{item.title}</b>
                    <Pill tone={priorityTone(item.priority)}>{item.priority}</Pill>
                  </span>
                  <span className={comm.itemDescription}>
                    {plainText(item.description || item.message || "")}
                  </span>
                  <span className={comm.itemMeta}>
                    {categoryLabel(item.category)} · {item.publisher} ·{" "}
                    {formatDateTime(item.published_at)}
                    {item.child_name ? ` · ${item.child_name}` : ""}
                  </span>
                </span>
                <span className={comm.itemFlags}>
                  {item.attachment_indicator && (
                    <span className={comm.flag} title="Has attachments">
                      <Download size={15} aria-hidden="true" />
                      <span className={comm.srOnly}>Has attachments</span>
                    </span>
                  )}
                  {item.acknowledgement_required && (
                    <Pill tone={item.acknowledged_at ? "ok" : "warn"}>
                      {item.acknowledged_at ? "Acknowledged" : "Action needed"}
                    </Pill>
                  )}
                </span>
              </button>
            </Card>
          ))}
          {pager}
        </div>
      )}

      {openId != null && (
        <RightDrawer open
          title={detail?.title || "Announcement"}
          description={
            detail
              ? `School announcement · ${categoryLabel(detail.category)} · ${detail.publisher}`
              : "School announcement"
          }
          closeLabel="Close details"
          onClose={() => setOpenId(null)}
          footer={drawerFooter}
        >
          {detailLoading ? (
            <Spinner label="Loading announcement" />
          ) : detailError ? (
            <ErrorBanner message={detailError} />
          ) : detail ? (
            <>
              <section className={comm.drawerSection}>
                <div className={comm.badgeRow}>
                  <Pill tone={priorityTone(detail.priority)}>{detail.priority}</Pill>
                  {detail.child_name && <Pill tone="info">{detail.child_name}</Pill>}
                </div>
                <p className={comm.drawerText}>{plainText(detail.description || detail.message || "")}</p>
              </section>
              <section className={comm.drawerSection}>
                <h3 className={comm.drawerHeading}>Details</h3>
                <dl className={comm.definition}>
                  <dt>Published</dt>
                  <dd>{formatDateTime(detail.published_at) || "Not yet published"}</dd>
                  <dt>Expires</dt>
                  <dd>{formatDateTime(detail.expires_at) || "No expiry"}</dd>
                  <dt>Audience</dt>
                  <dd>
                    {detail.scope === "class"
                      ? `Class ${detail.class_id}`
                      : detail.scope === "route"
                        ? `Transport route ${detail.route_id}`
                        : detail.scope === "school"
                          ? "Whole school"
                          : detail.scope}
                  </dd>
                  <dt>Acknowledgement</dt>
                  <dd>
                    {detail.acknowledgement_required
                      ? detail.acknowledged_at
                        ? `Acknowledged ${formatDateTime(detail.acknowledged_at)}`
                        : "Required — use the button below"
                      : "Not required"}
                  </dd>
                </dl>
              </section>
              {detail.attachments?.length > 0 && (
                <section className={comm.drawerSection}>
                  <h3 className={comm.drawerHeading}>Attachments</h3>
                  <ul className={comm.attachmentList}>
                    {detail.attachments.map((attachment) => (
                      <li key={attachment.attachment_id} className={comm.attachment}>
                        <span className={comm.attachmentInfo}>
                          <b>{attachment.original_name}</b>
                          <small>{attachmentSize(attachment.size_bytes)} · {attachment.content_type}</small>
                        </span>
                        <Button
                          variant="outline"
                          loading={downloading === attachment.attachment_id}
                          onClick={() => download(attachment)}
                        >
                          <Download size={15} aria-hidden="true" />
                          Download
                        </Button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          ) : (
            <EmptyState>This announcement is no longer available.</EmptyState>
          )}
        </RightDrawer>
      )}
    </main>
  );
}
