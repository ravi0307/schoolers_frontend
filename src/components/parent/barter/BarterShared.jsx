import { useEffect, useState } from "react";
import {
  CalendarDays,
  Eye,
  Heart,
  MapPin,
  MessageCircle,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import Card from "../../ui/Card";
import Button from "../../ui/Button";
import { Empty } from "../../ui/Primitives";
import { fetchBarterImage } from "../../../api/barter";
import {
  FALLBACK_IMAGE,
  conditionLabel,
  formatDate,
  formatPrice,
  listingActions,
  schoolLabel,
  statusLabel,
  statusTone,
  typeLabel,
  typeTone,
} from "../../../utils/parentBarter";
import styles from "./Barter.module.css";

export function Tag({ tone = "muted", children }) {
  return <span className={`${styles.tag} ${styles[`tone${tone[0].toUpperCase()}${tone.slice(1)}`] || styles.toneMuted}`}>{children}</span>;
}

export function StatusTag({ status }) {
  return <Tag tone={statusTone(status)}>{statusLabel(status)}</Tag>;
}

export function TypeTag({ type }) {
  return <Tag tone={typeTone(type)}>{typeLabel(type)}</Tag>;
}

/**
 * Barter images are served through an authenticated endpoint, so <img> cannot
 * fetch them directly (it cannot send the Bearer header). Resolve to a blob
 * URL instead, and fall back to the inline placeholder when none exists.
 */
export function BarterImage({
  imageId,
  src,
  alt = "",
  className,
  style,
  onClick,
  ariaLabel,
  pressed,
}) {
  const [url, setUrl] = useState(src || FALLBACK_IMAGE);

  useEffect(() => {
    if (imageId === undefined || imageId === null || imageId === "") {
      setUrl(src || FALLBACK_IMAGE);
      return undefined;
    }
    let objectUrl = null;
    let active = true;
    setUrl(FALLBACK_IMAGE);
    fetchBarterImage(imageId)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active) setUrl(src || FALLBACK_IMAGE);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageId, src]);

  const image = (
    <img
      src={url}
      alt={alt}
      className={onClick ? styles.thumbImage : className}
      style={onClick ? undefined : style}
      loading="lazy"
    />
  );

  if (!onClick) return image;

  return (
    <button
      type="button"
      className={`${styles.thumbButton} ${className || ""}`.trim()}
      style={style}
      onClick={onClick}
      aria-label={ariaLabel || alt}
      aria-pressed={pressed === undefined ? undefined : Boolean(pressed)}
    >
      {image}
    </button>
  );
}

export function SchoolStrip({ schoolName, verified = true }) {
  return (
    <div className={styles.schoolStrip}>
      <div>
        <strong>{schoolLabel(schoolName)}</strong>
        <div className={styles.cardMeta}>
          <span>Only parents linked to this school can see these listings.</span>
        </div>
      </div>
      {verified && (
        <span className={styles.verified}>
          <ShieldCheck size={15} aria-hidden="true" /> Verified school community
        </span>
      )}
    </div>
  );
}

export function SummaryCards({ summary, onNavigate }) {
  const cards = [
    { key: "available", value: summary?.available_items ?? 0, label: "Available Items", view: "marketplace" },
    { key: "mine", value: summary?.my_active_listings ?? 0, label: "My Active Listings", view: "my-listings" },
    { key: "pending", value: summary?.my_pending_requests ?? 0, label: "My Pending Requests", view: "requests" },
    { key: "completed", value: summary?.completed_exchanges ?? 0, label: "Completed Exchanges", view: "history" },
  ];
  return (
    <div className={styles.summaryGrid}>
      {cards.map((card) => (
        <button
          key={card.key}
          type="button"
          className={styles.summaryCard}
          onClick={() => onNavigate?.(card.view)}
        >
          <span className={styles.summaryNumber}>{card.value}</span>
          <span className={styles.summaryLabel}>{card.label}</span>
        </button>
      ))}
    </div>
  );
}

export function TabStrip({ tabs, active, onChange, label = "Barter sections" }) {
  return (
    <div className={styles.viewTabs} role="tablist" aria-label={label}>
      {tabs.map((tab) => {
        const value = typeof tab === "string" ? tab : tab.value;
        const text = typeof tab === "string" ? tab.replace(/^./, (c) => c.toUpperCase()) : tab.label;
        return (
          <button
            key={value}
            type="button"
            role="tab"
            aria-current={active === value}
            aria-selected={active === value}
            className={styles.tabButton}
            onClick={() => onChange(value)}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}

export function ListingCard({ listing, onView, onAction, onFavourite, onInquiry, favouriteBusy }) {
  const actions = listingActions(listing);
  const primary = actions[0];
  const image = listing.images?.[0];
  return (
    <Card className={styles.listingCard}>
      <BarterImage
        imageId={image?.image_id}
        alt={listing.title}
        className={styles.cardImage}
      />
      <div className={styles.cardBody}>
        <div className={styles.cardTop}>
          <TypeTag type={listing.listing_type} />
          <StatusTag status={listing.status} />
        </div>
        <strong className={styles.cardTitle}>{listing.title}</strong>
        <div className={styles.cardPrice}>{formatPrice(listing)}</div>
        {listing.description && <p className={styles.cardDescription}>{listing.description}</p>}
        <div className={styles.cardMeta}>
          <span>{conditionLabel(listing.condition)}</span>
          <span><CalendarDays size={12} aria-hidden="true" /> {formatDate(listing.created_at)}</span>
          <span><UserRound size={12} aria-hidden="true" /> {listing.seller_name || listing.listed_by}</span>
          {listing.pickup_location && <span><MapPin size={12} aria-hidden="true" /> {listing.pickup_location}</span>}
        </div>
        <div className={styles.cardMeta}>
          <span>{schoolLabel(listing.school_name)}</span>
          {listing.views > 0 && <span><Eye size={12} aria-hidden="true" /> {listing.views} views</span>}
        </div>
        <div className={styles.cardActions}>
          <Button variant="outline" onClick={() => onView?.(listing)}>View Details</Button>
          {primary && (
            <Button variant="primary" onClick={() => onAction?.(listing, primary.key)}>
              {primary.label}
            </Button>
          )}
          {!listing.is_own && (
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => onInquiry?.(listing)}
              aria-label="Contact seller"
              title="Contact seller"
            >
              <MessageCircle size={16} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className={`${styles.iconButton} ${listing.is_favourite ? styles.isSaved : ""}`.trim()}
            onClick={() => onFavourite?.(listing)}
            disabled={favouriteBusy}
            aria-label={listing.is_favourite ? "Remove from favourites" : "Save listing"}
            aria-pressed={Boolean(listing.is_favourite)}
            title={listing.is_favourite ? "Saved" : "Save listing"}
          >
            <Heart size={16} fill={listing.is_favourite ? "currentColor" : "none"} aria-hidden="true" />
          </button>
        </div>
      </div>
    </Card>
  );
}

export function ListingGrid({ items, onView, onAction, onFavourite, emptyTitle = "No listings found" }) {
  if (!items?.length) {
    return (
      <div className={styles.emptyWrap}>
        <Empty title={emptyTitle} description="Try changing or clearing your filters." />
      </div>
    );
  }
  return (
    <div className={styles.cardGrid}>
      {items.map((listing) => (
        <ListingCard key={listing.listing_id} listing={listing} onView={onView} onAction={onAction} onFavourite={onFavourite} />
      ))}
    </div>
  );
}

export function DetailField({ label, children }) {
  return (
    <div className={styles.detailItem}>
      <span>{label}</span>
      <strong>{children || "—"}</strong>
    </div>
  );
}

export function Section({ title, hint, children }) {
  return (
    <section className={styles.drawerSection}>
      <div>
        <h4>{title}</h4>
        {hint && <p className={styles.sectionHint}>{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export function ListRow({ title, subtitle, meta, tags, actions }) {
  return (
    <div className={styles.listRow}>
      <div className={styles.listMain}>
        <strong>{title}</strong>
        {subtitle && <small>{subtitle}</small>}
      </div>
      {tags && <div className={styles.tagRow}>{tags}</div>}
      {meta && <div className={styles.listMeta}>{meta}</div>}
      {actions && <div className={styles.listActions}>{actions}</div>}
    </div>
  );
}

