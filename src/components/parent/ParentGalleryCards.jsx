import { useEffect, useState } from "react";
import {
  CalendarDays,
  Camera,
  ChevronRight,
  Download,
  Flag,
  Images,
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
          <Images size={compact ? 22 : 28} aria-hidden="true" />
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
        <div className={styles.kindRow}>
          <span className={styles.kindLabel}>
            {item.media_kind === "video" ? (
              <Video size={14} aria-hidden="true" />
            ) : (
              <Camera size={14} aria-hidden="true" />
            )}
            {item.media_kind === "video" ? "Video" : "Photo"}
          </span>
          {item.category_name && <span className={styles.category}>{item.category_name}</span>}
        </div>
        <h3 className={styles.cardTitle}>{item.title}</h3>
        <p className={styles.cardMeta}>
          {[item.album_title, formatDate(item.event_date || item.published_at)]
            .filter(Boolean)
            .join(" · ") || "Shared with parents"}
        </p>
        <div className={styles.cardActions}>
          <button type="button" className={styles.textButton} onClick={() => onOpen(item.media_id)}>
            View details
          </button>
          {item.allow_download && (
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => onDownload(item)}
              disabled={busy}
              aria-label={`Download ${item.title}`}
              title="Download"
            >
              <Download size={16} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => onReport(item)}
            aria-label={`Report ${item.title}`}
            title="Report a concern"
          >
            <Flag size={16} aria-hidden="true" />
          </button>
        </div>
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
        <span className={styles.albumCount}>{album.media_count} items</span>
      </button>
      <div className={styles.cardBody}>
        <div className={styles.kindRow}>
          <span className={styles.kindLabel}>
            <Images size={14} aria-hidden="true" /> Album
          </span>
          {album.category_name && <span className={styles.category}>{album.category_name}</span>}
        </div>
        <h3 className={styles.cardTitle}>{album.title}</h3>
        <p className={styles.albumCounts}>
          <Camera size={14} aria-hidden="true" /> {album.photo_count} photos
          <span className={styles.countDivider} aria-hidden="true">·</span>
          <Video size={14} aria-hidden="true" /> {album.video_count} videos
        </p>
        <p className={styles.cardMeta}>
          <CalendarDays size={13} aria-hidden="true" />
          {formatDate(album.event_date || album.published_at) || "School album"}
        </p>
      </div>
    </article>
  );
}

export function ActivityCard({ activity, onOpen }) {
  const item = activity.media;
  return (
    <article className={styles.activityRow}>
      <MediaPreview item={item} onOpen={onOpen} compact />
      <div className={styles.activityInfo}>
        <div className={styles.kindRow}>
          <span className={styles.kindLabel}>
            <CalendarDays size={14} aria-hidden="true" /> Child activity
          </span>
          {activity.album?.title && <span className={styles.category}>{activity.album.title}</span>}
        </div>
        <h3 className={styles.cardTitle}>{item.title}</h3>
        <p className={styles.cardMeta}>
          {formatDate(activity.event_date || item.published_at) || "Shared with your family"}
        </p>
      </div>
      <span className={styles.activityCounts}>
        <Camera size={14} aria-hidden="true" /> {activity.album?.photo_count ?? 0}
        <span className={styles.countDivider} aria-hidden="true">·</span>
        <Video size={14} aria-hidden="true" /> {activity.album?.video_count ?? 0}
      </span>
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
