import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  Camera,
  ChevronRight,
  Download,
  Eye,
  Flag,
  Images,
  MoreVertical,
  Play,
  Video,
} from "lucide-react";
import styles from "./ParentGalleryCards.module.css";

function formatDate(value) {
  if (!value) return "";
  const date = new Date(String(value).slice(0, 10).length === 10 ? `${String(value).slice(0, 10)}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatDuration(seconds) {
  const total = Number(seconds);
  if (!Number.isFinite(total) || total <= 0) return "";
  const minutes = Math.floor(total / 60);
  const rest = Math.floor(total % 60);
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

function KindIcon({ kind, size = 14 }) {
  return kind === "video"
    ? <Video size={size} aria-hidden="true" />
    : <Camera size={size} aria-hidden="true" />;
}

function kindLabel(kind) {
  return kind === "video" ? "Video" : "Photo";
}

/** A small overflow menu shared by media and album cards. */
function CardMenu({ label, actions }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!wrapRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const visible = actions.filter(Boolean);
  if (visible.length === 0) return null;

  return (
    <div className={styles.menuWrap} ref={wrapRef}>
      <button
        type="button"
        className={styles.menuButton}
        onClick={() => setOpen((value) => !value)}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <MoreVertical size={18} aria-hidden="true" />
      </button>
      {open && (
        <div className={styles.menuList} role="menu">
          {visible.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              className={styles.menuItem}
              disabled={action.disabled}
              onClick={() => {
                setOpen(false);
                action.onSelect();
              }}
            >
              {action.icon}
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A preview that never exposes a raw storage path and survives expired URLs. */
function MediaPreview({ item, onOpen, compact = false }) {
  const source = item.thumbnail_url || item.preview_url;
  const [failed, setFailed] = useState(!source);

  useEffect(() => {
    setFailed(!source);
  }, [source]);

  const isVideo = item.media_kind === "video";
  return (
    <button
      type="button"
      className={compact ? styles.thumbButton : styles.previewButton}
      onClick={() => onOpen(item.media_id)}
      aria-label={`Open ${item.title || "gallery media"}`}
    >
      {failed ? (
        <span className={styles.previewFallback}>
          <Images size={compact ? 22 : 30} aria-hidden="true" />
          <span>Preview unavailable</span>
        </span>
      ) : isVideo && !item.thumbnail_url ? (
        <video
          className={styles.preview}
          src={source}
          muted
          preload="metadata"
          onError={() => setFailed(true)}
          aria-hidden="true"
        />
      ) : (
        <img
          className={styles.preview}
          src={source}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
        />
      )}
      {isVideo && !failed && (
        <span className={styles.playBadge} aria-hidden="true">
          <Play size={compact ? 14 : 18} fill="currentColor" />
        </span>
      )}
      {isVideo && formatDuration(item.duration_seconds) && (
        <span className={styles.duration}>{formatDuration(item.duration_seconds)}</span>
      )}
    </button>
  );
}

export function MediaCard({ item, onOpen, onDownload, onReport, busy = false }) {
  return (
    <article className={styles.card}>
      <MediaPreview item={item} onOpen={onOpen} />
      <div className={styles.cardBody}>
        <div className={styles.cardTitleRow}>
          <h3 className={styles.cardTitle}>{item.title}</h3>
          <CardMenu
            label={`Actions for ${item.title}`}
            actions={[
              {
                label: "View details",
                icon: <Eye size={15} aria-hidden="true" />,
                onSelect: () => onOpen(item.media_id),
              },
              item.allow_download && {
                label: "Download",
                icon: <Download size={15} aria-hidden="true" />,
                disabled: busy,
                onSelect: () => onDownload(item),
              },
              {
                label: "Report",
                icon: <Flag size={15} aria-hidden="true" />,
                onSelect: () => onReport(item),
              },
            ]}
          />
        </div>
        <div className={styles.metaRow}>
          <span className={styles.metaItem}>
            <KindIcon kind={item.media_kind} />
            {kindLabel(item.media_kind)}
          </span>
          {item.album_title && (
            <span className={styles.metaItem}>
              <Images size={14} aria-hidden="true" />
              {item.album_title}
            </span>
          )}
        </div>
        <p className={styles.cardDate}>
          <CalendarDays size={14} aria-hidden="true" />
          {formatDate(item.event_date || item.published_at) || "Shared with parents"}
        </p>
      </div>
    </article>
  );
}

export function AlbumCard({ album, onOpen }) {
  return (
    <article className={styles.card}>
      <button
        type="button"
        className={styles.previewButton}
        onClick={() => onOpen(album.album_id)}
        aria-label={`Open album ${album.title}`}
      >
        {album.cover_url ? (
          <img className={styles.preview} src={album.cover_url} alt="" loading="lazy" />
        ) : (
          <span className={styles.albumFallback}>
            <Images size={34} aria-hidden="true" />
            <span>School album</span>
          </span>
        )}
      </button>
      <div className={styles.cardBody}>
        <div className={styles.cardTitleRow}>
          <h3 className={styles.cardTitle}>{album.title}</h3>
          <CardMenu
            label={`Actions for ${album.title}`}
            actions={[
              {
                label: "Open album",
                icon: <ChevronRight size={15} aria-hidden="true" />,
                onSelect: () => onOpen(album.album_id),
              },
            ]}
          />
        </div>
        <div className={styles.albumCounts}>
          <span className={styles.countItem}>
            <Camera size={15} aria-hidden="true" /> {album.photo_count}
          </span>
          <span className={styles.countItem}>
            <Video size={15} aria-hidden="true" /> {album.video_count}
          </span>
          {album.category_name && <span className={styles.category}>{album.category_name}</span>}
        </div>
        <p className={styles.cardDate}>
          <CalendarDays size={14} aria-hidden="true" />
          {formatDate(album.event_date || album.published_at) || "School album"}
        </p>
      </div>
    </article>
  );
}

export function ActivityAlbumCard({ group, onOpen }) {
  const album = group.album;
  const date = album?.event_date || group.eventDate;
  return (
    <article className={styles.activityRow}>
      <button
        type="button"
        className={styles.activityCover}
        onClick={() => onOpen(album.album_id)}
        aria-label={`Open album ${album.title}`}
      >
        {album.cover_url ? (
          <img src={album.cover_url} alt="" loading="lazy" />
        ) : (
          <span className={styles.activityCoverFallback}>
            <Images size={24} aria-hidden="true" />
          </span>
        )}
      </button>
      <div className={styles.activityInfo}>
        <h3 className={styles.activityTitle}>{album.title}</h3>
        {album.description && (
          <p className={styles.activityDescription}>{album.description}</p>
        )}
        <div className={styles.activityMetaRow}>
          <span className={styles.countItem}>
            <Camera size={14} aria-hidden="true" /> {album.photo_count}
          </span>
          <span className={styles.countItem}>
            <Video size={14} aria-hidden="true" /> {album.video_count}
          </span>
          <span className={styles.metaItem}>
            <CalendarDays size={14} aria-hidden="true" /> {formatDate(date) || "School album"}
          </span>
        </div>
      </div>
      <span className={styles.activityItems}>{album.media_count} items</span>
      <button
        type="button"
        className={styles.rowButton}
        onClick={() => onOpen(album.album_id)}
        aria-label={`View album ${album.title}`}
      >
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </article>
  );
}

export function ActivityCard({ activity, onOpen }) {
  const item = activity.media;
  return (
    <article className={styles.activityRow}>
      <MediaPreview item={item} onOpen={onOpen} compact />
      <div className={styles.activityInfo}>
        <h3 className={styles.activityTitle}>{item.title}</h3>
        {item.description && (
          <p className={styles.activityDescription}>{item.description}</p>
        )}
        <div className={styles.activityMetaRow}>
          <span className={styles.metaItem}>
            <KindIcon kind={item.media_kind} />
            {kindLabel(item.media_kind)}
          </span>
          <span className={styles.metaItem}>
            <CalendarDays size={14} aria-hidden="true" />
            {formatDate(activity.event_date || item.published_at) || "Shared with your family"}
          </span>
        </div>
      </div>
      <button
        type="button"
        className={styles.rowButton}
        onClick={() => onOpen(item.media_id)}
        aria-label={`Open details for ${item.title}`}
      >
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </article>
  );
}
