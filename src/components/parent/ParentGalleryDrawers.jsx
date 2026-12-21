import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  Flag,
  Images,
  Maximize2,
  ShieldCheck,
  Video,
} from "lucide-react";
import Button from "../ui/Button";
import RightDrawer from "../ui/RightDrawer";
import { ErrorBanner, Spinner } from "../ui/Primitives";
import { REPORT_REASONS } from "../../utils/parentGallery";
import styles from "./ParentGalleryDrawers.module.css";

const REPORT_MAX_LENGTH = 500;

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(String(value).slice(0, 10).length === 10 ? `${String(value).slice(0, 10)}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function durationLabel(seconds) {
  const total = Number(seconds);
  if (!Number.isFinite(total) || total <= 0) return "";
  return `${Math.floor(total / 60)}:${String(Math.floor(total % 60)).padStart(2, "0")}`;
}

function DetailPreview({ media, position, onNavigate }) {
  // The detail view shows the full signed preview; the thumbnail is only a
  // fallback for rows that never received a preview URL.
  const source = media?.preview_url || media?.thumbnail_url;
  const [failed, setFailed] = useState(!source);
  const stageRef = useRef(null);

  useEffect(() => {
    setFailed(!source);
  }, [source, media?.media_id]);

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    } else {
      stageRef.current?.requestFullscreen?.();
    }
  }

  return (
    <div className={styles.previewStage} ref={stageRef}>
      {!source || failed ? (
        <div className={styles.previewFallback}>
          <Images size={34} aria-hidden="true" />
          <span>Preview unavailable</span>
        </div>
      ) : media.media_kind === "video" ? (
        // Keep the player mounted on load errors: the poster still explains
        // what the item is, and a short-lived signed URL can be refreshed by
        // reopening.
        <video
          className={styles.preview}
          src={source}
          poster={media.thumbnail_url}
          controls
          preload="metadata"
          aria-label={media.title}
        />
      ) : (
        <img
          className={styles.preview}
          src={source}
          alt={media.title}
          onError={() => setFailed(true)}
        />
      )}
      {position && (
        <span className={styles.stagePosition} aria-label={`Media ${position}`}>
          {position}
        </span>
      )}
      {onNavigate && (
        <>
          <button
            type="button"
            className={`${styles.stageNav} ${styles.stagePrev}`}
            onClick={() => onNavigate(-1)}
            aria-label="Previous media"
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`${styles.stageNav} ${styles.stageNext}`}
            onClick={() => onNavigate(1)}
            aria-label="Next media"
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </>
      )}
      <button
        type="button"
        className={styles.stageFullscreen}
        onClick={toggleFullscreen}
        aria-label="View full screen"
      >
        <Maximize2 size={17} aria-hidden="true" />
      </button>
    </div>
  );
}

export function MediaDetailsDrawer({
  media,
  loading,
  error,
  busy,
  schoolName,
  position,
  onNavigate,
  onClose,
  onDownload,
  onReport,
}) {
  const footer = (
    <>
      {media?.allow_download && (
        <Button variant="primary" loading={busy} onClick={() => onDownload(media)}>
          <Camera size={16} aria-hidden="true" /> Download
        </Button>
      )}
      <Button variant="outline" onClick={() => onReport(media)}>
        <Flag size={16} aria-hidden="true" /> Report
      </Button>
      <Button variant="ghost" onClick={onClose}>Close</Button>
    </>
  );

  return (
    <RightDrawer open
      title="Media Details"
      icon={media?.media_kind === "video" ? <Video size={18} /> : <Images size={18} />}
      onClose={onClose}
      footer={footer}
    >
      {loading && <Spinner label="Loading media..." />}
      <ErrorBanner message={error} />
      {media && (
        <div className={styles.details}>
          <DetailPreview media={media} position={position} onNavigate={onNavigate} />
          <div className={styles.mediaHeading}>
            <h3 className={styles.mediaTitle}>{media.title}</h3>
            <div className={styles.badges}>
              <span className={styles.badge}>
                {media.media_kind === "video" ? (
                  <Video size={14} aria-hidden="true" />
                ) : (
                  <Camera size={14} aria-hidden="true" />
                )}
                {media.media_kind === "video" ? "Video" : "Photo"}
              </span>
              {media.album_title && (
                <span className={styles.badge}><Images size={14} aria-hidden="true" /> {media.album_title}</span>
              )}
              {media.category_name && <span className={styles.badgeSoft}>{media.category_name}</span>}
            </div>
          </div>
          <dl className={styles.meta}>
            <div>
              <dt><CalendarDays size={14} aria-hidden="true" /> Event date</dt>
              <dd>{formatDate(media.event_date)}</dd>
            </div>
            <div>
              <dt><CalendarDays size={14} aria-hidden="true" /> Published on</dt>
              <dd>{formatDateTime(media.published_at)}</dd>
            </div>
            {media.duration_seconds > 0 && (
              <div>
                <dt><Video size={14} aria-hidden="true" /> Duration</dt>
                <dd>{durationLabel(media.duration_seconds)}</dd>
              </div>
            )}
            <div>
              <dt><ShieldCheck size={14} aria-hidden="true" /> School</dt>
              <dd>{schoolName || "Your school"}</dd>
            </div>
          </dl>
          <section className={styles.descriptionBlock}>
            <h3 className={styles.blockTitle}>Description</h3>
            <p className={styles.description}>
              {media.description || "No description was provided for this item."}
            </p>
          </section>
          <p className={styles.note}>
            <ShieldCheck size={15} aria-hidden="true" />
            Published for parents by your school. Downloads are available only when the school allows them.
          </p>
        </div>
      )}
    </RightDrawer>
  );
}

export function ReportDrawer({ media, busy, error, onClose, onSubmit }) {
  const [reason, setReason] = useState(REPORT_REASONS[0].value);
  const [description, setDescription] = useState("");
  // A video's preview URL points at the player, not at an image. Only use a
  // signed photo URL here; videos fall back to the icon unless they have a
  // real poster/thumbnail.
  const reportSource = media?.media_kind === "video"
    ? media?.thumbnail_url
    : (media?.thumbnail_url || media?.preview_url);

  useEffect(() => {
    setReason(REPORT_REASONS[0].value);
    setDescription("");
  }, [media?.media_id]);

  const footer = (
    <>
      <Button variant="outline" onClick={onClose}>Cancel</Button>
      <Button
        variant="primary"
        loading={busy}
        onClick={() => onSubmit({ reason, description: description.trim() || null })}
      >
        Submit Report
      </Button>
    </>
  );

  return (
    <RightDrawer open
      title="Report Media"
      icon={<Flag size={18} />}
      onClose={onClose}
      footer={footer}
    >
      <ErrorBanner message={error} />
      <div className={styles.reportForm}>
        {media && (
          <div className={styles.reportTarget}>
            {reportSource ? (
              <img src={reportSource} alt="" />
            ) : (
              <span
                className={styles.reportThumbFallback}
                role="img"
                aria-label="Report preview unavailable"
              >
                <Images size={20} aria-hidden="true" />
              </span>
            )}
            <span className={styles.reportTargetCopy}>
              <strong>{media.title}</strong>
              <small>{media.album_title ? `Album: ${media.album_title}` : "School gallery"}</small>
            </span>
          </div>
        )}
        <label className={styles.field} htmlFor="gallery-report-reason">
          <span>Report Reason <em aria-hidden="true">*</em></span>
          <select
            id="gallery-report-reason"
            className={styles.control}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          >
            {REPORT_REASONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <label className={styles.field} htmlFor="gallery-report-description">
          <span>Additional Details</span>
          <textarea
            id="gallery-report-description"
            className={styles.textarea}
            rows={5}
            maxLength={REPORT_MAX_LENGTH}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Add a short explanation for the school"
          />
        </label>
        <span className={styles.counter}>{description.length}/{REPORT_MAX_LENGTH}</span>
        <p className={styles.note}>
          <ShieldCheck size={15} aria-hidden="true" />
          Your report will be reviewed by the school administration. You will be notified about the action taken.
        </p>
      </div>
    </RightDrawer>
  );
}
