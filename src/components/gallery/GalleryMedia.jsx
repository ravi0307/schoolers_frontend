import { useEffect, useState } from "react";
import { ImageOff, RotateCcw } from "lucide-react";
import client from "../../api/client";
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
  const [displaySrc, setDisplaySrc] = useState(src || "");

  useEffect(() => {
    let active = true;
    let objectUrl = null;
    setFailed(!src);
    setDisplaySrc(src || "");
    if (!src || !/^\/api\/v1\/media\/\d+\/file(?:\?|$)/.test(src)) {
      return () => {};
    }
    setDisplaySrc("");
    client.get(src.replace(/^\/api\/v1/, ""), { responseType: "blob" })
      .then(({ data }) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(data);
        setDisplaySrc(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, retryKey]);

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
        src={displaySrc}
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
      src={displaySrc}
      alt={alt || "Gallery media"}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
