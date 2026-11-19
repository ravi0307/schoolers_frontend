import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Copy,
  Eye,
  GraduationCap,
  Info,
  Megaphone,
  MoreVertical,
  Route as RouteIcon,
  Search,
  Send,
  Users,
  X,
} from "lucide-react";
import PilotShell from "../../components/layout/PilotShell";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import { ErrorBanner, Spinner } from "../../components/ui/Primitives";
import { useAuth } from "../../context/AuthContext";
import { useApi } from "../../hooks/useApi";
import * as communicationApi from "../../api/communication";
import { useToast } from "../../context/ToastContext";
import { apiErrorMessage } from "../../api/client";
import styles from "./PilotBroadcast.module.css";

const MESSAGE_LIMIT = 500;
const TITLE_LIMIT = 80;
const RECENT_LIMIT = 8;
const EMPTY_BROADCASTS = [];

const AUDIENCE_OPTIONS = [
  { value: "all", label: "All Recipients" },
  { value: "school", label: "School-wide" },
  { value: "route", label: "Routes" },
  { value: "pilot", label: "Pilots" },
];

const PERIOD_OPTIONS = [
  { value: "month", label: "This Month" },
  { value: "week", label: "This Week" },
  { value: "all", label: "All Time" },
];

function plainText(value = "") {
  return String(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function createdAtOf(item) {
  return item.created_at || item.createdAt || item.created || item.timestamp || null;
}

function formatTimestamp(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = date.toLocaleString("en-GB", { month: "short" });
  const year = date.getFullYear();
  const meridiem = date.getHours() >= 12 ? "PM" : "AM";
  const hours = String(date.getHours() % 12 || 12).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day} ${month} ${year}, ${hours}:${minutes} ${meridiem}`;
}

function audienceOf(scope) {
  if (scope === "class") return { label: "Class update", tone: styles.toneClass, pill: styles.pillClass };
  if (scope === "route") return { label: "Transport route", tone: styles.toneRoute, pill: styles.pillRoute };
  if (scope === "pilot") return { label: "Pilots", tone: styles.tonePilot, pill: styles.pillPilot };
  return { label: "School-wide", tone: styles.toneSchool, pill: styles.pillSchool };
}

function iconFor(scope) {
  if (scope === "class") return GraduationCap;
  if (scope === "route") return RouteIcon;
  if (scope === "pilot") return Users;
  return Megaphone;
}

// New broadcasts save the title as the first line of the message so the
// existing broadcast API keeps working unchanged. Older messages do not have
// that line, so fall back to their first sentence.
function splitBroadcast(item) {
  const raw = String(item.message || "");
  const lines = raw.split(/\r?\n/).map((line) => plainText(line)).filter(Boolean);
  if (lines.length > 1) {
    return { title: lines[0], body: lines.slice(1).join(" ") };
  }
  const text = plainText(raw);
  if (!text) return { title: "Broadcast", body: "" };
  const sentence = text.match(/^(.{3,68}?[.!?])\s+(.+)$/);
  if (sentence) {
    return { title: sentence[1].replace(/[.!?]+$/, ""), body: sentence[2] };
  }
  if (text.length > 68) {
    return { title: `${text.slice(0, 65).trimEnd()}…`, body: text, generatedTitle: true };
  }
  return { title: text, body: "" };
}

function withinPeriod(value, period) {
  if (period === "all") return true;
  if (!value) return true;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return true;
  const now = new Date();
  if (period === "week") {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return date >= start;
  }
  return date >= new Date(now.getFullYear(), now.getMonth(), 1);
}

function matchesAudience(item, audience) {
  return audience === "all" || item.scope === audience || (!item.scope && audience === "school");
}

export default function PilotBroadcast() {
  const { user } = useAuth();
  const toast = useToast();

  const { data: broadcasts, loading: broadcastsLoading, error: broadcastsError, refetch: refetchBroadcasts } = useApi(
    () => communicationApi.listBroadcasts(),
    []
  );

  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [query, setQuery] = useState("");
  const [audience, setAudience] = useState("all");
  const [period, setPeriod] = useState("all");
  const [openMenu, setOpenMenu] = useState(null);
  const [viewing, setViewing] = useState(null);

  const allBroadcasts = Array.isArray(broadcasts) ? broadcasts : EMPTY_BROADCASTS;

  useEffect(() => {
    if (openMenu == null) return undefined;
    function handlePointerDown(event) {
      if (event.target instanceof Element && event.target.closest("[data-broadcast-menu]")) return;
      setOpenMenu(null);
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") setOpenMenu(null);
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return [...allBroadcasts]
      .filter((item) => matchesAudience(item, audience))
      .filter((item) => withinPeriod(createdAtOf(item), period))
      .filter((item) => {
        if (!search) return true;
        const { title: itemTitle, body } = splitBroadcast(item);
        return `${itemTitle} ${body} ${item.sender_name || ""} ${item.role_name || ""}`
          .toLowerCase()
          .includes(search);
      })
      .sort((left, right) => new Date(createdAtOf(right) || 0) - new Date(createdAtOf(left) || 0));
  }, [allBroadcasts, audience, period, query]);

  const visible = filtered.slice(0, RECENT_LIMIT);
  const filtersActive = query.trim() !== "" || audience !== "all" || period !== "all";

  async function sendBroadcast(event) {
    event.preventDefault();
    const cleanTitle = title.trim();
    const cleanMessage = message.trim();
    if (!cleanTitle) {
      toast("Enter a title");
      return;
    }
    if (!cleanMessage) {
      toast("Enter a message");
      return;
    }

    setSendingBroadcast(true);
    try {
      await communicationApi.createBroadcast({
        scope: "school",
        role_name: "Pilot",
        sender_name: user?.name || user?.username || "Pilot",
        message: `${cleanTitle}\n\n${cleanMessage}`,
      });
      toast("Broadcast sent to the school community");
      setTitle("");
      setMessage("");
      refetchBroadcasts();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSendingBroadcast(false);
    }
  }

  function clearForm() {
    setTitle("");
    setMessage("");
  }

  function resetFilters() {
    setQuery("");
    setAudience("all");
    setPeriod("all");
  }

  function openDetails(item) {
    setOpenMenu(null);
    setViewing(item);
  }

  async function copyBroadcast(item) {
    const { title: itemTitle, body, generatedTitle } = splitBroadcast(item);
    setOpenMenu(null);
    try {
      await navigator.clipboard.writeText(generatedTitle ? item.message : body ? `${itemTitle}\n\n${body}` : itemTitle);
      toast("Broadcast copied");
    } catch {
      toast("Could not copy the broadcast");
    }
  }

  return (
    <PilotShell>
      <main className={styles.page}>
        <PageHeader
          title="Broadcast"
          subtitle="Send important updates to the school administration and relevant users."
        />

        <section className={styles.card} aria-labelledby="compose-broadcast-title">
          <h2 id="compose-broadcast-title" className={styles.cardTitle}>Compose Broadcast</h2>
          <form className={styles.composeForm} onSubmit={sendBroadcast}>
            <div className={styles.composeRow}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="broadcast-title">
                  Title <span className={styles.required} aria-hidden="true">*</span>
                </label>
                <input
                  id="broadcast-title"
                  className={styles.input}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={TITLE_LIMIT}
                  placeholder="Change in Pickup Time"
                  aria-required="true"
                />
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="broadcast-recipients">
                  Recipients
                  <span
                    className={styles.info}
                    title="School-wide broadcasts reach every admin, teacher, pilot and family in the school."
                    aria-label="School-wide broadcasts reach every admin, teacher, pilot and family in the school."
                  >
                    <Info size={13} aria-hidden="true" />
                  </span>
                </label>
                <select id="broadcast-recipients" className={styles.select} defaultValue="school">
                  <option value="school">School-wide</option>
                </select>
              </div>
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="broadcast-message">
                Message <span className={styles.required} aria-hidden="true">*</span>
              </label>
              <textarea
                id="broadcast-message"
                className={styles.textarea}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                maxLength={MESSAGE_LIMIT}
                rows={4}
                placeholder="Tomorrow's pickup will start 10 minutes earlier due to road work near Market Circle."
                aria-required="true"
              />
              <div className={`${styles.counter} ${message.length >= MESSAGE_LIMIT ? styles.counterFull : ""}`}>
                {message.length} / {MESSAGE_LIMIT}
              </div>
            </div>

            <div className={styles.composeActions}>
              <button type="button" className={styles.secondaryAction} onClick={clearForm}>
                Clear
              </button>
              <button type="submit" className={styles.primaryAction} disabled={sendingBroadcast}>
                {sendingBroadcast ? "Sending..." : (
                  <>
                    <Send size={15} aria-hidden="true" />
                    Send Broadcast
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        <section className={styles.card} aria-labelledby="recent-broadcasts-title">
          <div className={styles.cardHeader}>
            <h2 id="recent-broadcasts-title" className={styles.cardTitle}>Recent Broadcasts</h2>
            <div className={styles.filters}>
              <div className={styles.searchWrap}>
                <Search className={styles.searchIcon} size={15} aria-hidden="true" />
                <input
                  className={styles.search}
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search broadcasts..."
                  aria-label="Search broadcasts"
                />
              </div>
              <select
                className={styles.filterSelect}
                value={audience}
                onChange={(event) => setAudience(event.target.value)}
                aria-label="Filter by recipient"
              >
                {AUDIENCE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              <span className={styles.periodWrap}>
                <CalendarDays className={styles.periodIcon} size={15} aria-hidden="true" />
                <select
                  className={`${styles.filterSelect} ${styles.periodSelect}`}
                  value={period}
                  onChange={(event) => setPeriod(event.target.value)}
                  aria-label="Filter by date"
                >
                  {PERIOD_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </span>
            </div>
          </div>

          {broadcastsLoading ? (
            <div className={styles.state}><Spinner label="Loading broadcasts..." /></div>
          ) : broadcastsError ? (
            <ErrorBanner message={broadcastsError} />
          ) : visible.length ? (
            <>
              <ul className={styles.list}>
                {visible.map((item) => {
                  const { title: itemTitle, body } = splitBroadcast(item);
                  const itemAudience = audienceOf(item.scope);
                  const Icon = iconFor(item.scope);
                  const key = item.broadcast_id;
                  const timestamp = formatTimestamp(createdAtOf(item));
                  return (
                    <li key={key} className={styles.row}>
                      <span className={`${styles.iconTile} ${itemAudience.tone}`} aria-hidden="true">
                        <Icon size={17} />
                      </span>
                      <div className={styles.rowText}>
                        <span className={styles.rowTitle}>{itemTitle}</span>
                        <p className={styles.rowBody}>{body || item.sender_name || item.role_name || "School"}</p>
                      </div>
                      <div className={styles.rowMeta}>
                        <span className={`${styles.audiencePill} ${itemAudience.pill}`}>{itemAudience.label}</span>
                        <time className={styles.time} dateTime={createdAtOf(item) || undefined}>{timestamp}</time>
                      </div>
                      <div className={styles.menuWrap} data-broadcast-menu>
                        <button
                          type="button"
                          className={styles.menuButton}
                          onClick={() => setOpenMenu(openMenu === key ? null : key)}
                          aria-label={`Actions for ${itemTitle}`}
                          aria-haspopup="menu"
                          aria-expanded={openMenu === key}
                        >
                          <MoreVertical size={16} aria-hidden="true" />
                        </button>
                        {openMenu === key && (
                          <div className={styles.menu} role="menu">
                            <button type="button" role="menuitem" onClick={() => openDetails(item)}>
                              <Eye size={14} aria-hidden="true" /> View details
                            </button>
                            <button type="button" role="menuitem" onClick={() => copyBroadcast(item)}>
                              <Copy size={14} aria-hidden="true" /> Copy message
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {filtered.length > visible.length && (
                <p className={styles.listFooter}>
                  Showing latest {visible.length} of {filtered.length} broadcasts.
                </p>
              )}
            </>
          ) : (
            <div className={styles.state}>
              <Megaphone size={22} className={styles.stateIcon} aria-hidden="true" />
              <p>{allBroadcasts.length ? "No broadcasts match these filters." : "No broadcasts yet."}</p>
              {filtersActive && allBroadcasts.length > 0 && (
                <button type="button" className={styles.linkButton} onClick={resetFilters}>
                  Clear filters
                </button>
              )}
            </div>
          )}
        </section>
      </main>

      {viewing && (() => {
        const { title: itemTitle, body } = splitBroadcast(viewing);
        const itemAudience = audienceOf(viewing.scope);
        const Icon = iconFor(viewing.scope);
        return (
          <Modal
            onClose={() => setViewing(null)}
            titleId="broadcast-detail-title"
            panelClassName={styles.detailPanel}
          >
            <div className={styles.detailHeader}>
              <span className={`${styles.iconTile} ${itemAudience.tone}`} aria-hidden="true">
                <Icon size={17} />
              </span>
              <div className={styles.detailHeading}>
                <h2 id="broadcast-detail-title">{itemTitle}</h2>
                <p>{itemAudience.label} · {formatTimestamp(createdAtOf(viewing))}</p>
              </div>
              <button
                type="button"
                className={styles.detailClose}
                onClick={() => setViewing(null)}
                aria-label="Close broadcast details"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <p className={styles.detailBody}>{body || itemTitle}</p>
            <p className={styles.detailFrom}>
              From <b>{viewing.sender_name || viewing.role_name || "School"}</b>
            </p>
            <div className={styles.detailActions}>
              <button type="button" className={styles.secondaryAction} onClick={() => setViewing(null)}>
                Close
              </button>
              <button type="button" className={styles.primaryAction} onClick={() => copyBroadcast(viewing)}>
                <Copy size={15} aria-hidden="true" /> Copy message
              </button>
            </div>
          </Modal>
        );
      })()}
    </PilotShell>
  );
}
