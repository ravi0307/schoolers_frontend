import { useEffect, useState } from "react";
import { ImageOff, RotateCcw } from "lucide-react";
import styles from "./GalleryMedia.module.css";

export default function GalleryMedia({
  src,
  alt,
  kind = "image",
  className = "",
  compact = false,
  onDuration,
}) {
  const [failed, setFailed] = useState(!src);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    setFailed(!src);
  }, [src]);

  const mediaClassName = [className, styles.media].filter(Boolean).join(" ");
  if (failed) {
    return (
      <span
        className={[className, styles.fallback, compact ? styles.compactFallback : ""]
          .filter(Boolean)
          .join(" ")}
        role="img"
        aria-label={`${alt || "Media"} preview unavailable`}
      >
        <ImageOff aria-hidden="true" size={compact ? 18 : 28} />
        {!compact && <span>Preview unavailable</span>}
        {!compact && src && (
          <button
            type="button"
            className={styles.retry}
            onClick={(event) => {
              event.stopPropagation();
              setFailed(false);
              setRetryKey((n) => n + 1);
            }}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Retry
          </button>
        )}
      </span>
    );
  }

  if (kind === "video") {
    return (
      <video
        key={retryKey}
        className={mediaClassName}
        src={src}
        muted
        preload="metadata"
        onError={() => setFailed(true)}
        onLoadedMetadata={(event) => {
          const duration = event.currentTarget.duration;
          if (Number.isFinite(duration) && onDuration) onDuration(duration);
        }}
        aria-label={alt}
      />
    );
  }

  return (
    <img
      key={retryKey}
      className={mediaClassName}
      src={src}
      alt={alt || "Gallery media"}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
