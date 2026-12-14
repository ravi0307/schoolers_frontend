import { useEffect, useRef, useState } from "react";
import { ImageOff, RotateCcw } from "lucide-react";
import client from "../../api/client";
import styles from "./GalleryMedia.module.css";

// Protected file URLs need the session's bearer token, so they are fetched as
// authenticated blobs rather than handed to a native <img>/<video> element.
const PROTECTED_URL = /^\/api\/v1\/media\/\d+\/file(?:\?|$)/;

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
  const [displaySrc, setDisplaySrc] = useState(src && !PROTECTED_URL.test(src) ? src : "");
  const [visible, setVisible] = useState(false);
  const holderRef = useRef(null);

  // Defer the authenticated fetch until the tile is near the viewport. A grid
  // of protected media would otherwise download every full file on mount.
  useEffect(() => {
    const node = holderRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setFailed(!src);
    if (!src) {
      setDisplaySrc("");
      return;
    }
    if (!PROTECTED_URL.test(src)) {
      setDisplaySrc(src);
      return;
    }
    setDisplaySrc("");
    if (!visible) return;
    let objectUrl = null;
    // Aborting on cleanup stops an obsolete download instead of letting it
    // finish in the background after the src changes or the tile unmounts.
    const controller = new AbortController();
    client.get(src.replace(/^\/api\/v1/, ""), { responseType: "blob", signal: controller.signal })
      .then(({ data }) => {
        objectUrl = URL.createObjectURL(data);
        setDisplaySrc(objectUrl);
      })
      .catch((err) => {
        // Aborted requests resolve through here; they are not failures.
        if (err && (err.name === "CanceledError" || err.name === "AbortError" || err.code === "ERR_CANCELED")) return;
        setFailed(true);
      });
    // Cleanup revokes the object URL as soon as this src is replaced.
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, retryKey, visible]);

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
        ref={holderRef}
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
      ref={holderRef}
      className={mediaClassName}
      src={displaySrc}
      alt={alt || "Gallery media"}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
