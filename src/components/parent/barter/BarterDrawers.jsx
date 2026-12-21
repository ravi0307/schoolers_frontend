import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  BadgeCheck,
  Bookmark,
  CalendarDays,
  ImagePlus,
  IndianRupee,
  MapPin,
  MessageCircle,
  Plus,
  ShieldCheck,
  Tag as TagIcon,
  Trash2,
  UserRound,
} from "lucide-react";
import RightDrawer from "../../ui/RightDrawer";
import Button from "../../ui/Button";
import FormField from "../../ui/FormField";
import { ErrorBanner, Spinner } from "../../ui/Primitives";
import { useApi } from "../../../hooks/useApi";
import * as barterApi from "../../../api/barter";
import {
  CATEGORIES,
  CONDITIONS,
  LISTING_TYPES,
  REPORT_REASONS,
  conditionLabel,
  formFromListing,
  formatDateTime,
  formatPrice,
  formatRelativeDate,
  listingActions,
  requestPayload,
  requestTypeLabel,
  schoolLabel,
  statusLabel,
  statusTone,
  toListingPayload,
  validateListingForm,
} from "../../../utils/parentBarter";
import {
  BarterImage,
  DetailField,
  Section,
  Tag,
  TypeTag,
} from "./BarterShared";
import styles from "./Barter.module.css";

function Footer({ children }) {
  return <div className={styles.drawerFooter}>{children}</div>;
}

export function ListingDetailsDrawer({
  listingId,
  initial,
  myListings = [],
  myListingsLoading = false,
  myListingsError = null,
  onRetryMyListings,
  onClose,
  onAction,
  onFavourite,
  onReport,
  onInquiry,
  favouriteBusy,
  favouriteVersion = 0,
}) {
  const { data, loading, error } = useApi(
    () => barterApi.getBarterListing(listingId),
    [listingId, favouriteVersion],
    { clearOnChange: true, clearOnError: true },
  );
  const listing = data || initial;
  const [selectedImage, setSelectedImage] = useState(0);
  const [exchangeId, setExchangeId] = useState("");
  const actions = listingActions(listing);

  useEffect(() => setSelectedImage(0), [listingId]);
  useEffect(() => {
    if (!exchangeId && myListings.length) setExchangeId(String(myListings[0].listing_id));
  }, [exchangeId, myListings]);

  const images = listing?.images || [];
  const activeImage = images[selectedImage] || images[0];
  const categoryName =
    CATEGORIES.find((item) => item.value === listing?.category)?.label ||
    conditionLabel(listing?.category);
  const sellerName = listing?.seller_name || listing?.listed_by || "Parent";
  const sellerInitials = sellerName
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

  return (
    <RightDrawer open
      title="Item Details"
      description={listing ? schoolLabel(listing.school_name) : "Loading listing"}
      onClose={onClose}
      footer={
        <Footer>
          {!listing?.is_own && (
            <Button
              variant="outline"
              onClick={() => onFavourite?.(listing)}
              disabled={favouriteBusy || loading || Boolean(error) || !listing}
              aria-pressed={Boolean(listing?.is_favourite)}
            >
              <Bookmark size={14} fill={listing?.is_favourite ? "currentColor" : "none"} aria-hidden="true" />
              {listing?.is_favourite ? "Saved" : "Save Listing"}
            </Button>
          )}
          {!listing?.is_own && (
            <Button variant="subtle" onClick={() => onReport?.(listing)}>Report Listing</Button>
          )}
          {!listing?.is_own && listing?.listing_type === "exchange" && (
            <div className={styles.exchangePicker}>
              <label className={styles.formField} style={{ minWidth: "11rem" }}>
                <span className={styles.formLabel}>Your listing to exchange</span>
                <select
                  className={styles.formSelect}
                  value={exchangeId}
                  onChange={(event) => setExchangeId(event.target.value)}
                  aria-label="Select one of my listings"
                  disabled={myListingsLoading || Boolean(myListingsError)}
                >
                  <option value="">
                    {myListingsLoading
                      ? "Loading your listings…"
                      : myListingsError
                        ? "Inventory unavailable"
                        : "Select a listing"}
                  </option>
                  {myListings.map((item) => (
                    <option key={item.listing_id} value={item.listing_id}>{item.title}</option>
                  ))}
                </select>
              </label>
              {myListingsLoading && (
                <p className={styles.exchangeHint} role="status">Loading your exchange listings…</p>
              )}
              {myListingsError && (
                <div className={styles.exchangeError} role="alert">
                  <span>{myListingsError}</span>
                  <Button variant="outline" onClick={onRetryMyListings}>Retry</Button>
                </div>
              )}
            </div>
          )}
          {actions.map((action) => (
            <Button
              key={action.key}
              variant="outline"
              disabled={
                action.key === "propose" &&
                (!exchangeId || myListingsLoading || Boolean(myListingsError))
              }
              onClick={() => onAction?.(listing, action.key, { exchange_listing_id: exchangeId })}
            >
              {action.label}
            </Button>
          ))}
          {!listing?.is_own && (
            <Button variant="primary" disabled={!listing} onClick={() => onInquiry?.(listing)}>
              <MessageCircle size={14} aria-hidden="true" /> Contact Seller
            </Button>
          )}
          {listing?.is_own && (
            <Button variant="primary" onClick={onClose}>Close</Button>
          )}
        </Footer>
      }
    >
      {loading && !listing && <Spinner label="Loading item details" />}
      <ErrorBanner message={error} />
      {listing && (
        <>
          <div className={styles.detailHero}>
            <div className={styles.detailMedia}>
              {activeImage ? (
                <BarterImage
                  imageId={activeImage.image_id}
                  alt={listing.title}
                  className={styles.detailImage}
                />
              ) : (
                <BarterImage alt={listing.title} className={styles.detailImage} />
              )}
              {images.length > 1 && (
                <div className={styles.thumbRow}>
                  {images.map((image, index) => (
                    <BarterImage
                      key={image.image_id}
                      imageId={image.image_id}
                      alt={`${listing.title} photo ${index + 1}`}
                      className={`${styles.thumb} ${index === selectedImage ? styles.isPrimary : ""}`.trim()}
                      onClick={() => setSelectedImage(index)}
                      ariaLabel={`Show photo ${index + 1} for ${listing.title}`}
                      pressed={index === selectedImage}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className={styles.detailSummary}>
              <strong className={styles.sectionTitle}>{listing.title}</strong>
              <div className={styles.tagRow}>
                <TypeTag type={listing.listing_type} />
                <Tag tone={statusTone(listing.status)}>{statusLabel(listing.status)}</Tag>
              </div>
              <div className={styles.detailInfoList}>
                <div className={styles.detailInfoRow}>
                  <TagIcon size={16} aria-hidden="true" />
                  <span>Category: <strong>{categoryName}</strong></span>
                </div>
                <div className={styles.detailInfoRow}>
                  <BadgeCheck size={16} aria-hidden="true" />
                  <span>Condition: <strong>{conditionLabel(listing.condition)}</strong></span>
                </div>
                <div className={styles.detailInfoRow}>
                  <CalendarDays size={16} aria-hidden="true" />
                  <span>Posted: <strong>{formatRelativeDate(listing.created_at)}</strong></span>
                </div>
                <div className={styles.detailInfoRow}>
                  <IndianRupee size={16} aria-hidden="true" />
                  <span>Price: <strong>{formatPrice(listing)}</strong></span>
                </div>
                {listing.pickup_location && (
                  <div className={styles.detailInfoRow}>
                    <MapPin size={16} aria-hidden="true" />
                    <span>Pickup: <strong>{listing.pickup_location}</strong></span>
                  </div>
                )}
              </div>
              {listing.description && (
                <div>
                  <h4 className={styles.sectionHeading}>Description</h4>
                  <p className={styles.sectionHint}>{listing.description}</p>
                </div>
              )}
              {listing.exchange_item && <p className={styles.sectionHint}>Expected item: {listing.exchange_item}</p>}
              {listing.exchange_preferences && <p className={styles.sectionHint}>Preferences: {listing.exchange_preferences}</p>}
            </div>
          </div>

          <Section title="Seller information" icon={<UserRound size={14} aria-hidden="true" />} hint="Only display names are shared. Contact details are never shown publicly.">
            <div className={styles.sellerCard}>
              <span className={styles.sellerAvatar} aria-hidden="true">{sellerInitials}</span>
              <div className={styles.sellerMeta}>
                <strong>{listing.is_own ? "You" : sellerName}</strong>
                <span>{listing.is_own ? "Your listing" : "Parent"} · {schoolLabel(listing.school_name)}</span>
              </div>
            </div>
            <div className={styles.detailGrid}>
              <DetailField label="School"><span><ShieldCheck size={13} aria-hidden="true" /> {schoolLabel(listing.school_name)}</span></DetailField>
              <DetailField label="Availability notes">{listing.availability_notes || "Not specified"}</DetailField>
              {listing.expires_at && <DetailField label="Expires">{formatDateTime(listing.expires_at)}</DetailField>}
            </div>
          </Section>
        </>
      )}
    </RightDrawer>
  );
}

export function ListingFormDrawer({ listing, onClose, onSave, submitting }) {
  const [form, setForm] = useState(() => formFromListing(listing));
  const [errors, setErrors] = useState({});
  const [uploading, setUploading] = useState(false);
  // Only local previews are owned by this form. Server-fetched images are
  // cleaned up by BarterImage, so their URLs must not be revoked here.
  const ownedPreviews = useRef(new Set());
  // A pending upload that completes after this form is reset or unmounted must
  // not create blob URLs that no later cleanup can revoke.
  const uploadGeneration = useRef(0);

  useEffect(() => {
    setForm(formFromListing(listing));
    setErrors({});
    setUploading(false);
  }, [listing]);

  useEffect(() => () => {
    uploadGeneration.current += 1;
    for (const url of ownedPreviews.current) URL.revokeObjectURL(url);
    ownedPreviews.current.clear();
  }, [listing]);

  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  async function handleFiles(event) {
    const input = event.target;
    const files = Array.from(input.files || []);
    if (!files.length) return;
    if (form.images.length + files.length > 8) {
      setErrors((current) => ({ ...current, images: "A listing can have at most 8 images" }));
      input.value = "";
      return;
    }
    setErrors((current) => ({ ...current, images: "" }));
    setUploading(true);
    const generation = uploadGeneration.current;
    const isCurrent = () => generation === uploadGeneration.current;
    try {
      const uploaded = await barterApi.uploadBarterImages(files);
      if (!isCurrent()) return;
      const previews = uploaded.map((image, index) => ({
        image_id: image.image_id,
        file_url: image.file_url,
        preview: URL.createObjectURL(files[index]),
        primary: false,
      }));
      for (const image of previews) ownedPreviews.current.add(image.preview);
      setForm((current) => ({
        ...current,
        images: [
          ...current.images,
          ...previews.map((image, index) => ({
            ...image,
            primary: current.images.length === 0 && index === 0,
          })),
        ],
      }));
    } catch (err) {
      if (isCurrent()) {
        setErrors((current) => ({ ...current, images: err?.message || "Could not upload images" }));
      }
    } finally {
      input.value = "";
      if (isCurrent()) setUploading(false);
    }
  }

  function makePrimary(index) {
    setForm((current) => {
      const images = [...current.images];
      const [chosen] = images.splice(index, 1);
      return { ...current, images: [{ ...chosen, primary: true }, ...images.map((item) => ({ ...item, primary: false }))] };
    });
  }

  function removeImage(index) {
    setErrors((current) => ({ ...current, images: "" }));
    setForm((current) => {
      const target = current.images[index];
      if (target?.preview?.startsWith?.("blob:")) {
        URL.revokeObjectURL(target.preview);
        ownedPreviews.current.delete(target.preview);
      }
      const images = current.images.filter((_, i) => i !== index).map((item, i) => ({ ...item, primary: i === 0 }));
      return { ...current, images };
    });
  }

  function submit(status) {
    if (uploading) {
      setErrors((current) => ({ ...current, images: "Wait for images to finish uploading" }));
      return;
    }
    if (errors.images) return;
    const found = validateListingForm(form, status !== "draft");
    setErrors(found);
    if (Object.keys(found).length) return;
    onSave?.(toListingPayload(form, status), status);
  }

  // Editing a non-draft listing keeps its current status. Only a new or draft
  // listing is published; a reserved listing stays reserved when saved.
  const primaryStatus = listing && listing.status !== "draft" ? listing.status : "active";
  const saveDisabled = submitting || uploading || Boolean(errors.images);

  return (
    <RightDrawer open
      title={listing ? "Edit Listing" : "Create a Listing"}
      description="Share an item with parents in your school only"
      onClose={onClose}
      footer={
        <Footer>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          {(!listing || ["draft", "active"].includes(listing.status)) && (
            <Button variant="outline" disabled={saveDisabled} onClick={() => submit("draft")}>Save as Draft</Button>
          )}
          <Button
            variant="primary"
            disabled={saveDisabled}
            loading={submitting}
            onClick={() => submit(primaryStatus)}
          >
            {listing && listing.status !== "draft" ? "Save Changes" : "Publish Listing"}
          </Button>
        </Footer>
      }
    >
      <Section title="Item Information" icon={<TagIcon size={14} aria-hidden="true" />}>
        <p className="sr-only">Create a Listing</p>
        <FormField id="barter-item-title" label="Item Title" required error={errors.title}>
          <input id="barter-item-title" className={styles.formInput} value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Grade III Maths textbook" />
        </FormField>
        <div className={styles.formGrid}>
          <FormField id="barter-category" label="Category" required error={errors.category}>
            <select id="barter-category" className={styles.formSelect} value={form.category} onChange={(e) => set("category", e.target.value)}>
              <option value="">Select category</option>
              {CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </FormField>
          <FormField id="barter-condition" label="Item Condition" required error={errors.condition}>
            <select id="barter-condition" className={styles.formSelect} value={form.condition} onChange={(e) => set("condition", e.target.value)}>
              <option value="">Select condition</option>
              {CONDITIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </FormField>
        </div>
        <FormField id="barter-listing-type" label="Listing Type" required error={errors.listing_type}>
          <div className={styles.typeChoices} role="radiogroup" aria-label="Listing Type">
            {LISTING_TYPES.map((item) => (
              <label
                key={item.value}
                className={`${styles.typeChoice} ${form.listing_type === item.value ? styles.isSelected : ""}`.trim()}
              >
                <input
                  type="radio"
                  name="barter-listing-type"
                  value={item.value}
                  checked={form.listing_type === item.value}
                  onChange={() => set("listing_type", item.value)}
                />
                {item.label}
              </label>
            ))}
          </div>
        </FormField>
        <FormField id="barter-description" label="Description" hint="Accurately describe the item and its condition.">
          <textarea id="barter-description" className={styles.formTextarea} value={form.description} onChange={(e) => set("description", e.target.value)} />
        </FormField>
      </Section>

      {form.listing_type === "sale" && (
        <Section title="Pricing" icon={<IndianRupee size={14} aria-hidden="true" />}>
          <FormField id="barter-price" label="Asking Price" required error={errors.price_amount}>
            <input id="barter-price" type="number" min="0" step="0.01" className={styles.formInput} value={form.price_amount} onChange={(e) => set("price_amount", e.target.value)} placeholder="₹0" />
          </FormField>
          <label className={styles.toggleRow}>
            <input type="checkbox" checked={form.negotiable} onChange={(e) => set("negotiable", e.target.checked)} />
            Negotiable price
          </label>
        </Section>
      )}

      {form.listing_type === "exchange" && (
        <Section title="Exchange preferences" icon={<ArrowLeftRight size={14} aria-hidden="true" />}>
          <FormField id="barter-exchange-item" label="Expected Exchange Item" error={errors.exchange_item}>
            <input id="barter-exchange-item" className={styles.formInput} value={form.exchange_item} onChange={(e) => set("exchange_item", e.target.value)} placeholder="e.g. Class IV science book" />
          </FormField>
          <FormField id="barter-exchange-preferences" label="Exchange Preferences">
            <textarea id="barter-exchange-preferences" className={styles.formTextarea} value={form.exchange_preferences} onChange={(e) => set("exchange_preferences", e.target.value)} />
          </FormField>
        </Section>
      )}

      <Section title="Upload Images" icon={<ImagePlus size={14} aria-hidden="true" />} hint="Up to 8 genuine photos. Choose a primary image; the first image is used on the card.">
        <input
          id="barter-image-upload"
          className="sr-only"
          type="file"
          accept="image/*" multiple disabled={uploading} onChange={handleFiles} aria-label="Upload listing images"
        />
        {uploading && <p className={styles.sectionHint} role="status">Uploading images… saving is paused until they finish.</p>}
        {errors.images && (
          <div className={styles.imageErrorRow}>
            <p className={styles.formError} role="alert">{errors.images}</p>
            <button
              type="button"
              className={styles.tinyButton}
              onClick={() => setErrors((current) => ({ ...current, images: "" }))}
              aria-label="Dismiss photo error"
            >
              Dismiss
            </button>
          </div>
        )}
        <div className={styles.imageGrid}>
          {form.images.map((image, index) => (
            <div key={`${image.image_id}-${index}`} className={`${styles.imageTile} ${image.primary ? styles.isPrimary : ""}`.trim()}>
              {image.preview?.startsWith?.("blob:") ? (
                <img src={image.preview} alt={`Uploaded image ${index + 1}`} />
              ) : (
                <BarterImage imageId={image.image_id} alt={`Uploaded image ${index + 1}`} />
              )}
              <div className={styles.imageTools}>
                <button type="button" className={`${styles.tinyButton} ${image.primary ? styles.isActive : ""}`.trim()} onClick={() => makePrimary(index)}>
                  {image.primary ? "Primary" : "Make primary"}
                </button>
                <button type="button" className={styles.tinyButton} onClick={() => removeImage(index)} aria-label={`Remove image ${index + 1}`}>
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
          {form.images.length < 8 && (
            <label className={styles.imageUpsell} htmlFor="barter-image-upload" title="Add images">
              <Plus size={22} aria-hidden="true" />
            </label>
          )}
        </div>
      </Section>

      <Section title="Pickup information" icon={<MapPin size={14} aria-hidden="true" />} hint="Use a school pickup point — no home address is required.">
        <div className={styles.formGrid}>
          <FormField id="barter-pickup" label="Preferred school pickup location">
            <input id="barter-pickup" className={styles.formInput} value={form.pickup_location} onChange={(e) => set("pickup_location", e.target.value)} placeholder="e.g. School gate" />
          </FormField>
          <FormField id="barter-availability" label="Availability notes">
            <input id="barter-availability" className={styles.formInput} value={form.availability_notes} onChange={(e) => set("availability_notes", e.target.value)} placeholder="e.g. After school on weekdays" />
          </FormField>
        </div>
      </Section>
    </RightDrawer>
  );
}

export function RequestDrawer({ listing, action, myListings = [], initialExchangeId, onClose, onSubmit, submitting }) {
  const [price, setPrice] = useState(String(listing?.price_amount ?? ""));
  const [exchangeId, setExchangeId] = useState(String(initialExchangeId || ""));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialExchangeId) setExchangeId(String(initialExchangeId));
  }, [initialExchangeId]);
  useEffect(() => {
    if (myListings.length && !exchangeId) setExchangeId(String(myListings[0].listing_id));
  }, [exchangeId, myListings]);

  const needsPrice = action === "offer" || action === "purchase";
  const needsExchange = action === "propose";

  function submit() {
    if (needsPrice && (!price || Number(price) < 0 || !Number.isFinite(Number(price)))) {
      setError("Enter a valid offered price");
      return;
    }
    if (needsExchange && !exchangeId) {
      setError("Select one of your listings to exchange");
      return;
    }
    setError("");
    onSubmit?.(requestPayload(listing, action, { price, exchange_listing_id: exchangeId, message }));
  }

  return (
    <RightDrawer open
      title={requestTypeLabel(action)}
      description={listing?.title}
      onClose={onClose}
      footer={
        <Footer>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={submitting} onClick={submit}>Send Request</Button>
        </Footer>
      }
    >
      <ErrorBanner message={error} />
      <Section title="Request details">
        <p className={styles.sectionHint}>
          {listing?.listing_type === "exchange"
            ? "Propose one of your active listings in exchange. Only same-school listings can be used."
            : "The seller will see your display name and message, never your phone number or email."}
        </p>
        {needsPrice && (
          <FormField id="barter-offer-price" label="Offered Price" required>
            <input id="barter-offer-price" type="number" min="0" step="0.01" className={styles.formInput} value={price} onChange={(e) => setPrice(e.target.value)} />
          </FormField>
        )}
        {needsExchange && (
          <FormField id="barter-exchange-choice" label="Select one of My Listings" required>
            <select id="barter-exchange-choice" className={styles.formSelect} value={exchangeId} onChange={(e) => setExchangeId(e.target.value)}>
              <option value="">Select a listing</option>
              {myListings.map((item) => <option key={item.listing_id} value={item.listing_id}>{item.title}</option>)}
            </select>
          </FormField>
        )}
        <FormField id="barter-request-message" label="Message" hint="Optional — keep it polite and school-related.">
          <textarea id="barter-request-message" className={styles.formTextarea} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} />
        </FormField>
      </Section>
    </RightDrawer>
  );
}

export function InquiryDrawer({ listing, inquiry, currentUserId, onClose, onSubmit, onReply, onCloseInquiry, submitting, replyVersion = 0 }) {
  const [body, setBody] = useState("");
  const isThread = Boolean(inquiry);

  useEffect(() => {
    setBody("");
  }, [inquiry?.inquiry_id, replyVersion]);

  return (
    <RightDrawer open
      title={isThread ? "Parent Conversation" : "Contact Seller"}
      description={isThread ? inquiry.item_title : listing?.title}
      onClose={onClose}
      footer={
        <Footer>
          <Button variant="outline" onClick={onClose}>Close</Button>
          {isThread && inquiry.status === "open" && (
            <Button variant="outline" disabled={submitting} onClick={() => onCloseInquiry?.(inquiry)}>Close Inquiry</Button>
          )}
          <Button
            variant="primary"
            loading={submitting}
            disabled={!body.trim() || submitting || (isThread && inquiry.status !== "open")}
            onClick={() => (isThread ? onReply?.(inquiry, body) : onSubmit?.(listing, body))}
          >
            {isThread ? "Send Reply" : "Send Inquiry"}
          </Button>
        </Footer>
      }
    >
      {isThread ? (
        <>
          <Section title="Conversation" hint={`With ${inquiry.other_parent_name} — both parents are in the same school.`}>
            <div className={styles.thread}>
              {(inquiry.messages || []).map((message, index) => {
                const mine = message.author_user_id === currentUserId;
                const author = mine ? "You" : inquiry.other_parent_name;
                const avatar = (author || "Parent")
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((word) => word[0])
                  .join("")
                  .toUpperCase();
                return (
                  <div key={`${message.created_at}-${index}`} className={`${styles.messageRow} ${mine ? styles.isMine : ""}`.trim()}>
                    <span className={styles.messageAvatar} aria-hidden="true">{avatar}</span>
                    <div className={styles.messageBody}>
                      <span className={styles.messageAuthor}>{author}</span>
                      <div className={`${styles.message} ${mine ? styles.isMine : ""}`.trim()}>
                        {message.body}
                        <small>{formatDateTime(message.created_at)}</small>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Section>
          {inquiry.status === "open" ? (
            <FormField id="barter-reply" label="Reply">
              <textarea id="barter-reply" className={styles.formTextarea} value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} disabled={submitting} />
            </FormField>
          ) : (
            <div className={styles.notice}>This inquiry is closed. Open a new inquiry from the listing if needed.</div>
          )}
        </>
      ) : (
        <Section title="Send an inquiry">
          <p className={styles.sectionHint}>
            Your display name is shared with the seller. Phone numbers and email addresses are never sent automatically.
          </p>
          <FormField id="barter-inquiry-body" label="Message" required>
            <textarea id="barter-inquiry-body" className={styles.formTextarea} value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} placeholder="Is this item still available?" />
          </FormField>
        </Section>
      )}
    </RightDrawer>
  );
}

export function ReportDrawer({ listing, onClose, onSubmit, submitting }) {
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");

  function submit() {
    if (!reason) {
      setError("Choose a reason");
      return;
    }
    setError("");
    onSubmit?.(listing, { listing_id: listing.listing_id, reason, details: details.trim() || null });
  }

  return (
    <RightDrawer open
      title="Report Listing"
      description={listing?.title}
      onClose={onClose}
      footer={
        <Footer>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={submitting} onClick={submit}>Submit Report</Button>
        </Footer>
      }
    >
      <ErrorBanner message={error} />
      <Section title="Why are you reporting this listing?">
        <FormField id="barter-report-reason" label="Reason" required>
          <select id="barter-report-reason" className={styles.formSelect} value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">Select a reason</option>
            {REPORT_REASONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </FormField>
        <FormField id="barter-report-details" label="Details">
          <textarea id="barter-report-details" className={styles.formTextarea} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={2000} />
        </FormField>
        <div className={styles.notice}>
          Reports go to your school administrator. Schoolers provides the platform and does not guarantee private transactions between parents.
        </div>
      </Section>
    </RightDrawer>
  );
}

export function TransactionDrawer({ transactionId, initial, onClose, onConfirm, submitting }) {
  const { data, loading, error } = useApi(
    () => barterApi.getBarterTransaction(transactionId),
    [transactionId],
  );
  const transaction = data || initial;
  const canConfirm = transaction && transaction.status !== "completed" && (
    (transaction.my_role === "seller" && !transaction.seller_confirmed_at) ||
    (transaction.my_role === "buyer" && !transaction.buyer_confirmed_at)
  );

  return (
    <RightDrawer open
      title="Transaction Details"
      description={transaction ? `${requestTypeLabel(transaction.transaction_type)} · ${statusLabel(transaction.status)}` : "Loading transaction"}
      onClose={onClose}
      footer={
        <Footer>
          <Button variant="outline" onClick={onClose}>Close</Button>
          {canConfirm && (
            <Button
              variant="primary"
              loading={submitting}
              onClick={() => onConfirm?.(transaction, transaction.my_role)}
            >
              {transaction.my_role === "seller" ? "Confirm Handover" : "Confirm Receipt"}
            </Button>
          )}
        </Footer>
      }
    >
      {loading && !transaction && <Spinner label="Loading transaction" />}
      <ErrorBanner message={error} />
      {transaction && (
        <Section title="Exchange record">
          <div className={styles.detailGrid}>
            <DetailField label="Item">{transaction.item_title}</DetailField>
            <DetailField label="Type">{requestTypeLabel(transaction.transaction_type)}</DetailField>
            <DetailField label="Other parent"><span><UserRound size={13} aria-hidden="true" /> {transaction.other_parent_name}</span></DetailField>
            <DetailField label="Your role">{transaction.my_role === "seller" ? "Seller" : "Buyer / Recipient"}</DetailField>
            <DetailField label="Final price">{transaction.final_price === null || transaction.final_price === undefined ? "—" : `₹${Number(transaction.final_price).toLocaleString("en-IN")}`}</DetailField>
            <DetailField label="Created"><span><CalendarDays size={13} aria-hidden="true" /> {formatDateTime(transaction.created_at)}</span></DetailField>
            <DetailField label="Seller confirmation">{formatDateTime(transaction.seller_confirmed_at)}</DetailField>
            <DetailField label="Buyer confirmation">{formatDateTime(transaction.buyer_confirmed_at)}</DetailField>
            <DetailField label="Completed">{formatDateTime(transaction.completed_at)}</DetailField>
            <DetailField label="Status"><Tag tone={statusTone(transaction.status)}>{statusLabel(transaction.status)}</Tag></DetailField>
          </div>
          <div className={styles.notice}>
            History is retained even after a listing is withdrawn or completed. Both parties confirm completion where applicable.
          </div>
        </Section>
      )}
    </RightDrawer>
  );
}

export function RequestDetailDrawer({ request, onClose, onRespond, submitting }) {
  const [counter, setCounter] = useState(String(request?.counter_price ?? request?.offered_price ?? ""));
  const isReceived = request?.direction === "received";
  const active = ["pending", "countered"].includes(request?.status);
  const canAcceptCounteroffer = active && !isReceived && request?.status === "countered";

  return (
    <RightDrawer open
      title="Request Details"
      description={request?.item_title}
      onClose={onClose}
      footer={
        <Footer>
          <Button variant="outline" onClick={onClose}>Close</Button>
          {active && isReceived && (
            <>
              <Button variant="outline" disabled={submitting} onClick={() => onRespond?.(request, "reject")}>Reject</Button>
              <Button variant="outline" disabled={submitting} onClick={() => onRespond?.(request, "counter", { counter_price: Number(counter) })}>Counter Offer</Button>
              <Button variant="primary" disabled={submitting} onClick={() => onRespond?.(request, "accept")}>Accept</Button>
            </>
          )}
          {active && !isReceived && (
            <>
              {canAcceptCounteroffer && (
                <Button variant="primary" disabled={submitting} onClick={() => onRespond?.(request, "accept")}>Accept Counteroffer</Button>
              )}
              <Button variant="outline" disabled={submitting} onClick={() => onRespond?.(request, "withdraw")}>Withdraw Request</Button>
            </>
          )}
        </Footer>
      }
    >
      <Section title="Request">
        <div className={styles.detailGrid}>
          <DetailField label="Item">{request?.item_title}</DetailField>
          <DetailField label="Type">{requestTypeLabel(request?.request_type)}</DetailField>
          <DetailField label={isReceived ? "Interested parent" : "Seller"}>{isReceived ? request?.requester_name : request?.seller_name}</DetailField>
          <DetailField label="Requested">{formatDateTime(request?.created_at)}</DetailField>
          <DetailField label="Offered price">{request?.offered_price === null || request?.offered_price === undefined ? "—" : `₹${Number(request.offered_price).toLocaleString("en-IN")}`}</DetailField>
          <DetailField label="Counter price">{request?.counter_price === null || request?.counter_price === undefined ? "—" : `₹${Number(request.counter_price).toLocaleString("en-IN")}`}</DetailField>
          <DetailField label="Exchange item">{request?.exchange_item_title || "—"}</DetailField>
          <DetailField label="Status"><Tag tone={statusTone(request?.status)}>{statusLabel(request?.status)}</Tag></DetailField>
        </div>
        {request?.message && <p className={styles.sectionHint}>Message: {request.message}</p>}
        {active && isReceived && (
          <FormField id="barter-counter-price" label="Counter offer price">
            <input id="barter-counter-price" type="number" min="1" step="0.01" className={styles.formInput} value={counter} onChange={(e) => setCounter(e.target.value)} />
          </FormField>
        )}
        <p className={styles.sectionHint}>Latest update: {request?.latest_update || statusLabel(request?.status)}</p>
      </Section>
    </RightDrawer>
  );
}
