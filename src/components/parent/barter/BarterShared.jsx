import { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  Ban,
  ChevronRight,
  CircleCheck,
  Clock,
  FileText,
  Gift,
  Heart,
  MapPin,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag as TagIcon,
} from "lucide-react";
import Card from "../../ui/Card";
import { Empty } from "../../ui/Primitives";
import { fetchBarterImage } from "../../../api/barter";
import {
  FALLBACK_IMAGE,
  conditionLabel,
  formatPrice,
  formatRelativeDate,
  listingActions,
  schoolLabel,
  statusLabel,
  statusTone,
  typeLabel,
  typeTone,
} from "../../../utils/parentBarter";
import styles from "./Barter.module.css";

const TYPE_ICONS = {
  sale: TagIcon,
  exchange: ArrowLeftRight,
  free: Gift,
};

const STATUS_ICONS = {
  active: ArrowLeftRight,
  completed: CircleCheck,
  pending: Clock,
  reserved: Clock,
  countered: Clock,
  accepted: CircleCheck,
  rejected: Ban,
  draft: FileText,
  withdrawn: Ban,
  expired: Clock,
};

export function Tag({ tone = "muted", children }) {
  return <span className={`${styles.tag} ${styles[`tone${tone[0].toUpperCase()}${tone.slice(1)}`] || styles.toneMuted}`}>{children}</span>;
}

export function StatusTag({ status }) {
  const Icon = STATUS_ICONS[status];
  return (
    <Tag tone={statusTone(status)}>
      {Icon ? <Icon size={12} aria-hidden="true" /> : null}
      {statusLabel(status)}
    </Tag>
  );
}

export function TypeTag({ type }) {
  const Icon = TYPE_ICONS[type];
  return (
    <Tag tone={typeTone(type)}>
      {Icon ? <Icon size={12} aria-hidden="true" /> : null}
      {typeLabel(type)}
    </Tag>
  );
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

/**
 * Compact school capsule shown in the page header. The longer privacy sentence
 * stays in the DOM for screen readers so the marketplace still announces the
 * school-only guarantee without adding visual noise.
 */
export function SchoolStrip({ schoolName, verified = true }) {
  return (
    <div className={styles.schoolStrip}>
      <span className={styles.schoolPillIcon} aria-hidden="true"><Store size={15} /></span>
      <strong>{schoolLabel(schoolName)}</strong>
      <span className="sr-only">Only parents linked to this school can see these listings.</span>
      {verified && (
        <span className={styles.verified} title="Verified school community">
          <ShieldCheck size={15} aria-hidden="true" />
          <span className="sr-only">Verified school community</span>
        </span>
      )}
    </div>
  );
}

const SUMMARY_CARDS = [
  { key: "available", icon: ShoppingBag, label: "Available Items", view: "marketplace" },
  { key: "mine", icon: ArrowLeftRight, label: "My Listings", view: "my-listings" },
  { key: "requests", icon: Heart, label: "My Requests", view: "requests" },
  { key: "completed", icon: CircleCheck, label: "Completed", view: "history" },
];

const SUMMARY_VALUES = {
  available: (summary) => summary?.available_items,
  mine: (summary) => summary?.my_active_listings,
  requests: (summary) => summary?.my_pending_requests,
  completed: (summary) => summary?.completed_exchanges,
};

export function SummaryCards({ summary, onNavigate }) {
  return (
    <div className={styles.summaryGrid}>
      {SUMMARY_CARDS.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.key}
            type="button"
            className={`${styles.summaryCard} ${styles[`summary${card.key[0].toUpperCase()}${card.key.slice(1)}`]}`}
            onClick={() => onNavigate?.(card.view)}
          >
            <span className={styles.summaryIcon} aria-hidden="true"><Icon size={22} /></span>
            <span className={styles.summaryCopy}>
              <span className={styles.summaryNumber}>{SUMMARY_VALUES[card.key](summary) ?? 0}</span>
              <span className={styles.summaryLabel}>{card.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function TabStrip({
  tabs,
  active,
  onChange,
  label = "Barter sections",
  variant = "underline",
  counts = null,
}) {
  const isPills = variant === "pills";
  const isPlain = variant === "plain";
  const rowClass = isPills ? styles.viewTabs : isPlain ? styles.navRow : styles.tabRow;
  const itemClass = isPills ? styles.tabButton : isPlain ? styles.navLink : styles.tabLink;
  return (
    <div
      className={rowClass}
      role="tablist"
      aria-label={label}
    >
      {tabs.map((tab) => {
        const value = typeof tab === "string" ? tab : tab.value;
        const text = typeof tab === "string" ? tab.replace(/^./, (c) => c.toUpperCase()) : tab.label;
        const count = counts?.[value];
        return (
          <button
            key={value}
            type="button"
            role="tab"
            aria-current={active === value}
            aria-selected={active === value}
            className={`${itemClass} ${active === value ? styles.isActive : ""}`.trim()}
            onClick={() => onChange(value)}
          >
            {text}
            {count !== undefined && count !== null ? (
              <span className={styles.tabCount}>{count}</span>
            ) : null}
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
  const listingType = listing.listing_type || "sale";
  const showPrice = listingType === "sale" && listing.price_amount !== null && listing.price_amount !== undefined;
  return (
    <Card className={styles.listingCard}>
      <div className={styles.cardMain}>
        <div className={styles.cardThumbWrap}>
          <BarterImage
            imageId={image?.image_id}
            alt={listing.title}
            className={styles.cardThumb}
          />
        </div>
        <div className={styles.cardInfo}>
          <div className={styles.cardTop}>
            <TypeTag type={listing.listing_type} />
            {listing.status !== "active" && <StatusTag status={listing.status} />}
          </div>
          <strong className={styles.cardTitle}>{listing.title}</strong>
          {listing.condition && (
            <span className={styles.cardCondition}>{conditionLabel(listing.condition)} condition</span>
          )}
          {showPrice && <span className={styles.cardPrice}>{formatPrice(listing)}</span>}
          <span className={styles.cardPosted}>
            <MapPin size={12} aria-hidden="true" /> Posted {formatRelativeDate(listing.created_at)}
          </span>
        </div>
      </div>
      <div className={styles.cardActions}>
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
        {!listing.is_own && (
          <button
            type="button"
            className={`${styles.iconButton} ${styles.cardHoverIcon}`}
            onClick={() => onInquiry?.(listing)}
            aria-label="Contact seller"
            title="Contact seller"
          >
            <MessageCircle size={16} aria-hidden="true" />
          </button>
        )}
        <span className={styles.cardSpacer} />
        {primary && (
          <button
            type="button"
            className={styles.cardPrimary}
            onClick={() => onAction?.(listing, primary.key)}
          >
            {primary.label}
          </button>
        )}
        <button
          type="button"
          className={styles.viewButton}
          onClick={() => onView?.(listing)}
        >
          View Details <ChevronRight size={14} aria-hidden="true" />
        </button>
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

export function Section({ title, hint, children, icon }) {
  return (
    <section className={styles.drawerSection}>
      <div>
        <h4 className={styles.sectionHeading}>
          {icon ? <span className={styles.sectionIcon} aria-hidden="true">{icon}</span> : null}
          {title}
        </h4>
        {hint && <p className={styles.sectionHint}>{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export function ListRow({ leading, title, subtitle, meta, tags, actions, children }) {
  return (
    <div className={styles.listRow}>
      {leading ? <div className={styles.listLeading}>{leading}</div> : null}
      <div className={styles.listMain}>
        <strong>{title}</strong>
        {subtitle && <small>{subtitle}</small>}
        {children}
      </div>
      {tags && <div className={styles.tagRow}>{tags}</div>}
      {meta && <div className={styles.listMeta}>{meta}</div>}
      {actions && <div className={styles.listActions}>{actions}</div>}
    </div>
  );
}
