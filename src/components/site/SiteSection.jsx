import { useEffect, useRef, useState } from "react";
import { ArrowRight, CalendarDays, Check, Mail, MapPin, Phone, Quote } from "lucide-react";
import { sanitizeRichText } from "../ui/richText";
import {
  normalizeWebsiteBuilderNodes,
  orderedWebsiteSections,
  websiteSectionLabel,
} from "../../utils/websiteBuilder";
import styles from "./SiteSection.module.css";

function EditableText({
  as: Tag = "div",
  value = "",
  className = "",
  editable = false,
  multiline = false,
  placeholder = "Add text",
  onCommit,
}) {
  const ref = useRef(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || !editable) return;
    if (document.activeElement === element) return;
    if (element.innerText !== value) element.innerText = value;
  }, [editable, value]);

  if (!editable) {
    if (!String(value || "").trim() && !placeholder) return null;
    return <Tag className={className}>{value}</Tag>;
  }

  return (
    <Tag
      ref={ref}
      className={`${className} ${styles.editable}`}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline={multiline ? "true" : "false"}
      data-placeholder={placeholder}
      spellCheck="false"
      onBlur={(event) => onCommit?.(event.currentTarget.innerText.trim())}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !multiline) {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === "Escape") {
          event.currentTarget.innerText = value;
          event.currentTarget.blur();
        }
      }}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    />
  );
}

function scrollToAnchor(event, anchor) {
  if (!anchor) return;
  const target = document.getElementById(anchor);
  if (!target) return;
  event.preventDefault();
  target.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    block: "start",
  });
}

function SectionContainer({ children, className = "" }) {
  return <div className={`${styles.container} ${className}`}>{children}</div>;
}

function SectionImage({ src, alt, className = "", children }) {
  if (src) return <img className={className} src={src} alt={alt} loading="lazy" />;
  return (
    <div className={`${className} ${styles.imagePlaceholder}`} aria-label={alt || "Image placeholder"} role="img">
      {children || <span>{alt || "Add an image"}</span>}
    </div>
  );
}

export function SiteHeaderSection({ node, settings, schoolName }) {
  const props = node.props || {};
  const links = Array.isArray(props.links) ? props.links : [];
  const brand = settings.logoUrl || settings.schoolName;
  return (
    <SectionContainer className={styles.headerContainer}>
      <a
        className={styles.brand}
        href="#top"
        onClick={(event) => scrollToAnchor(event, "top")}
      >
        {settings.logoUrl ? <img src={settings.logoUrl} alt={`${schoolName} logo`} /> : (
          <span className={styles.brandMark} aria-hidden="true">{String(schoolName || "S").slice(0, 1)}</span>
        )}
        <span>
          <strong>{apiSafeText(schoolName, "School name")}</strong>
          {settings.tagline ? <small>{settings.tagline}</small> : null}
        </span>
      </a>
      <nav className={styles.headerLinks} aria-label="Website navigation">
        {links.map((link) => (
          <a key={link.id} href={`#${link.anchor || link.id}`} onClick={(event) => scrollToAnchor(event, link.anchor || link.id)}>
            {link.label}
          </a>
        ))}
      </nav>
      {props.ctaLabel ? (
        <a className={styles.headerCta} href={`#${props.ctaAnchor || "admissions"}`} onClick={(event) => scrollToAnchor(event, props.ctaAnchor || "admissions")}>
          {props.ctaLabel}
          <ArrowRight size={15} aria-hidden="true" />
        </a>
      ) : null}
      {brand ? null : <span className={styles.srOnly}>{node.title}</span>}
    </SectionContainer>
  );
}

export function SiteHeroSection({ node, editable, onEditField }) {
  const props = node.props || {};
  return (
    <SectionContainer className={`${styles.heroContainer} ${props.align === "center" ? styles.alignCenter : ""}`}>
      <div className={styles.heroCopy}>
        <EditableText
          as="p"
          value={props.eyebrow}
          className={styles.eyebrow}
          editable={editable}
          placeholder="Eyebrow"
          onCommit={(value) => onEditField?.("eyebrow", value)}
        />
        <EditableText
          as="h1"
          value={props.heading}
          className={styles.heroHeading}
          editable={editable}
          placeholder="Headline"
          onCommit={(value) => onEditField?.("heading", value)}
        />
        <EditableText
          as="p"
          value={props.body}
          className={styles.heroBody}
          editable={editable}
          multiline
          placeholder="Intro copy"
          onCommit={(value) => onEditField?.("body", value)}
        />
        <div className={styles.heroActions}>
          {props.primaryCta ? (
            <a className={styles.primaryButton} href={`#${props.primaryAnchor || "admissions"}`} onClick={(event) => scrollToAnchor(event, props.primaryAnchor || "admissions")}>
              {props.primaryCta}
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          ) : null}
          {props.secondaryCta ? (
            <a className={styles.secondaryButton} href={`#${props.secondaryAnchor || "programs"}`} onClick={(event) => scrollToAnchor(event, props.secondaryAnchor || "programs")}>
              {props.secondaryCta}
            </a>
          ) : null}
        </div>
        <div className={styles.heroTrust}>
          <span><Check size={14} aria-hidden="true" /> Caring teachers</span>
          <span><Check size={14} aria-hidden="true" /> Safe campus</span>
          <span><Check size={14} aria-hidden="true" /> Holistic learning</span>
        </div>
      </div>
      <div className={styles.heroVisual} aria-hidden="true">
        {props.imageUrl ? (
          <img src={props.imageUrl} alt="" />
        ) : (
          <div className={styles.heroArtwork}>
            <div className={styles.heroArtworkCard}>
              <span className={styles.heroArtworkBadge}>Since 1998</span>
              <strong>Learning with purpose</strong>
              <p>A community where every child is known and encouraged.</p>
              <div className={styles.heroArtworkBars}>
                <span style={{ width: "82%" }} />
                <span style={{ width: "64%" }} />
                <span style={{ width: "74%" }} />
              </div>
            </div>
            <div className={styles.heroArtworkDot} />
          </div>
        )}
      </div>
    </SectionContainer>
  );
}

export function SiteAboutSection({ node, settings, editable, onEditField }) {
  const props = node.props || {};
  const stats = Array.isArray(props.stats) ? props.stats : [];
  return (
    <SectionContainer className={styles.aboutContainer}>
      <div className={styles.aboutCopy}>
        <EditableText as="p" value={props.eyebrow} className={styles.eyebrow} editable={editable} onCommit={(value) => onEditField?.("eyebrow", value)} />
        <EditableText as="h2" value={props.heading} className={styles.sectionHeading} editable={editable} onCommit={(value) => onEditField?.("heading", value)} />
        <EditableText as="p" value={props.body} className={styles.sectionBody} editable={editable} multiline onCommit={(value) => onEditField?.("body", value)} />
        {stats.length ? (
          <dl className={styles.stats}>
            {stats.map((stat) => (
              <div key={stat.id}>
                <dt>{stat.value}</dt>
                <dd>{stat.label}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      <SectionImage src={props.imageUrl} alt={`${settings.schoolName || "School"} campus`} className={styles.aboutImage}>
        <span className={styles.imageMonogram}>{String(settings.schoolName || "S").slice(0, 1)}</span>
        <span className={styles.imageCaption}>Campus life</span>
      </SectionImage>
    </SectionContainer>
  );
}

export function SiteProgramsSection({ node, editable, onEditField }) {
  const props = node.props || {};
  const items = Array.isArray(props.items) ? props.items : [];
  return (
    <SectionContainer className={styles.stackContainer}>
      <div className={styles.sectionIntro}>
        <EditableText as="p" value={props.eyebrow} className={styles.eyebrow} editable={editable} onCommit={(value) => onEditField?.("eyebrow", value)} />
        <EditableText as="h2" value={props.heading} className={styles.sectionHeading} editable={editable} onCommit={(value) => onEditField?.("heading", value)} />
        <EditableText as="p" value={props.body} className={styles.sectionBody} editable={editable} multiline onCommit={(value) => onEditField?.("body", value)} />
      </div>
      <div className={styles.cardGrid}>
        {items.map((item, index) => (
          <article className={styles.programCard} key={item.id}>
            <span className={styles.programNumber}>{String(index + 1).padStart(2, "0")}</span>
            <h3>{item.title}</h3>
            <p>{item.description}</p>
            <span className={styles.cardLink}>Learn more <ArrowRight size={14} aria-hidden="true" /></span>
          </article>
        ))}
      </div>
    </SectionContainer>
  );
}

export function SiteWhyChooseSection({ node, editable, onEditField }) {
  const props = node.props || {};
  const items = Array.isArray(props.items) ? props.items : [];
  return (
    <SectionContainer className={styles.whyContainer}>
      <div className={styles.sectionIntro}>
        <EditableText as="p" value={props.eyebrow} className={styles.eyebrow} editable={editable} onCommit={(value) => onEditField?.("eyebrow", value)} />
        <EditableText as="h2" value={props.heading} className={styles.sectionHeading} editable={editable} onCommit={(value) => onEditField?.("heading", value)} />
        <EditableText as="p" value={props.body} className={styles.sectionBody} editable={editable} multiline onCommit={(value) => onEditField?.("body", value)} />
      </div>
      <div className={styles.whyGrid}>
        {items.map((item) => (
          <div className={styles.whyItem} key={item.id}>
            <span className={styles.whyIcon}><Check size={17} aria-hidden="true" /></span>
            <div>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </div>
          </div>
        ))}
      </div>
    </SectionContainer>
  );
}

export function SiteFacilitiesSection({ node, editable, onEditField }) {
  const props = node.props || {};
  const images = Array.isArray(props.images) ? props.images : [];
  return (
    <SectionContainer className={styles.stackContainer}>
      <div className={styles.sectionIntro}>
        <EditableText as="p" value={props.eyebrow} className={styles.eyebrow} editable={editable} onCommit={(value) => onEditField?.("eyebrow", value)} />
        <EditableText as="h2" value={props.heading} className={styles.sectionHeading} editable={editable} onCommit={(value) => onEditField?.("heading", value)} />
        <EditableText as="p" value={props.body} className={styles.sectionBody} editable={editable} multiline onCommit={(value) => onEditField?.("body", value)} />
      </div>
      <div className={styles.galleryGrid}>
        {images.map((image, index) => (
          <figure className={`${styles.galleryItem} ${styles[`galleryItem${(index % 4) + 1}`]}`} key={image.id}>
            <SectionImage src={image.url} alt={image.caption || `Facility ${index + 1}`} className={styles.galleryImage}>
              <span className={styles.galleryPlaceholderMark}>0{index + 1}</span>
            </SectionImage>
            <figcaption>{image.caption}</figcaption>
          </figure>
        ))}
      </div>
    </SectionContainer>
  );
}

export function SiteNewsSection({ node, editable, onEditField }) {
  const props = node.props || {};
  const items = Array.isArray(props.items) ? props.items : [];
  return (
    <SectionContainer className={styles.stackContainer}>
      <div className={styles.sectionIntro}>
        <EditableText as="p" value={props.eyebrow} className={styles.eyebrow} editable={editable} onCommit={(value) => onEditField?.("eyebrow", value)} />
        <EditableText as="h2" value={props.heading} className={styles.sectionHeading} editable={editable} onCommit={(value) => onEditField?.("heading", value)} />
        <EditableText as="p" value={props.body} className={styles.sectionBody} editable={editable} multiline onCommit={(value) => onEditField?.("body", value)} />
      </div>
      <div className={styles.newsGrid}>
        {items.map((item) => (
          <article className={styles.newsCard} key={item.id}>
            {item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" /> : (
              <div className={styles.newsDateBadge}>
                <CalendarDays size={16} aria-hidden="true" />
                <strong>{item.date || "News"}</strong>
              </div>
            )}
            <div className={styles.newsCopy}>
              <span className={styles.newsMeta}>{item.date || "School update"}</span>
              <h3>{item.title}</h3>
              <p>{item.summary || item.description}</p>
            </div>
          </article>
        ))}
      </div>
    </SectionContainer>
  );
}

export function SiteTestimonialsSection({ node, testimonials = [], editable, onEditField }) {
  const props = node.props || {};
  return (
    <SectionContainer className={styles.testimonialsContainer}>
      <div className={styles.sectionIntro}>
        <EditableText as="p" value={props.eyebrow} className={styles.eyebrow} editable={editable} onCommit={(value) => onEditField?.("eyebrow", value)} />
        <EditableText as="h2" value={props.heading} className={styles.sectionHeading} editable={editable} onCommit={(value) => onEditField?.("heading", value)} />
        <EditableText as="p" value={props.body} className={styles.sectionBody} editable={editable} multiline onCommit={(value) => onEditField?.("body", value)} />
      </div>
      <div className={styles.testimonialGrid}>
        {testimonials.map((testimonial) => (
          <blockquote className={styles.testimonialCard} key={testimonial.id}>
            <Quote size={22} aria-hidden="true" />
            <p>{testimonial.quote}</p>
            <footer>
              <span className={styles.avatar} aria-hidden="true">{String(testimonial.name || "F").slice(0, 1)}</span>
              <span><strong>{testimonial.name}</strong><small>{testimonial.role}</small></span>
            </footer>
          </blockquote>
        ))}
        {!testimonials.length ? <p className={styles.emptyNote}>Approved family stories will appear here.</p> : null}
      </div>
    </SectionContainer>
  );
}

export function SiteAdmissionsSection({ node, settings, editable, onEditField, onContactSubmit, contactEditable = true }) {
  const props = node.props || {};
  const steps = Array.isArray(props.steps) ? props.steps : [];
  const [contact, setContact] = useState({ name: "", email: "", message: "" });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  async function submit(event) {
    event.preventDefault();
    if (!onContactSubmit || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await onContactSubmit(contact);
      setContact({ name: "", email: "", message: "" });
      setFeedback({ type: "success", message: "Thank you. Your message has been sent to the school." });
    } catch (error) {
      setFeedback({
        type: "error",
        message: error?.response?.data?.detail || error?.message || "Your message could not be sent. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SectionContainer className={styles.admissionsContainer}>
      <div className={styles.admissionsCopy}>
        <EditableText as="p" value={props.eyebrow} className={styles.eyebrow} editable={editable} onCommit={(value) => onEditField?.("eyebrow", value)} />
        <EditableText as="h2" value={props.heading} className={styles.sectionHeading} editable={editable} onCommit={(value) => onEditField?.("heading", value)} />
        <EditableText as="p" value={props.body} className={styles.sectionBody} editable={editable} multiline onCommit={(value) => onEditField?.("body", value)} />
        {steps.length ? (
          <ol className={styles.steps}>
            {steps.map((step, index) => (
              <li key={step.id}>
                <span>{index + 1}</span>
                <div><strong>{step.title}</strong><p>{step.description}</p></div>
              </li>
            ))}
          </ol>
        ) : null}
        <div className={styles.contactLine}>
          {settings.contactEmail ? <a href={`mailto:${settings.contactEmail}`}><Mail size={15} aria-hidden="true" />{settings.contactEmail}</a> : null}
          {settings.contactPhone ? <a href={`tel:${settings.contactPhone}`}><Phone size={15} aria-hidden="true" />{settings.contactPhone}</a> : null}
          {settings.contactAddress ? <span><MapPin size={15} aria-hidden="true" />{settings.contactAddress}</span> : null}
        </div>
      </div>
      {props.showForm !== false ? (
        <form className={styles.contactForm} onSubmit={submit} aria-label="Contact the school">
          <div className={styles.contactFormHeading}>
            <span className={styles.eyebrow}>SEND AN ENQUIRY</span>
            <h3>We would love to hear from you</h3>
          </div>
          <label>
            Your name
            <input
              required
              maxLength={120}
              value={contact.name}
              disabled={!contactEditable || !onContactSubmit}
              onChange={(event) => setContact({ ...contact, name: event.target.value })}
            />
          </label>
          <label>
            Email address
            <input
              required
              type="email"
              maxLength={254}
              value={contact.email}
              disabled={!contactEditable || !onContactSubmit}
              onChange={(event) => setContact({ ...contact, email: event.target.value })}
            />
          </label>
          <label>
            Message
            <textarea
              required
              maxLength={5000}
              rows={3}
              value={contact.message}
              disabled={!contactEditable || !onContactSubmit}
              onChange={(event) => setContact({ ...contact, message: event.target.value })}
            />
          </label>
          <button type="submit" disabled={!onContactSubmit || submitting}>
            {submitting ? "Sending..." : "Submit message"}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
          {feedback ? (
            <p className={`${styles.contactFeedback} ${styles[feedback.type]}`} role={feedback.type === "error" ? "alert" : "status"}>
              {feedback.message}
            </p>
          ) : null}
        </form>
      ) : null}
    </SectionContainer>
  );
}

export function SiteFooterSection({ node, settings, schoolName }) {
  const props = node.props || {};
  const links = Array.isArray(props.links) ? props.links : [];
  return (
    <SectionContainer className={styles.footerContainer}>
      <div className={styles.footerBrand}>
        {settings.logoUrl ? <img src={settings.logoUrl} alt={`${schoolName} logo`} /> : (
          <span className={styles.brandMark} aria-hidden="true">{String(schoolName || "S").slice(0, 1)}</span>
        )}
        <div>
          <strong>{schoolName}</strong>
          <p>{props.description || settings.tagline}</p>
        </div>
      </div>
      <nav className={styles.footerLinks} aria-label="Footer links">
        {links.map((link) => (
          <a key={link.id} href={`#${link.anchor || link.id}`} onClick={(event) => scrollToAnchor(event, link.anchor || link.id)}>{link.label}</a>
        ))}
      </nav>
      <div className={styles.footerMeta}>
        {settings.contactEmail ? <a href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a> : null}
        {settings.contactPhone ? <a href={`tel:${settings.contactPhone}`}>{settings.contactPhone}</a> : null}
        <span>{settings.footerNote || `© ${new Date().getFullYear()} ${schoolName}`}</span>
      </div>
      {!links.length && !props.description ? <span className={styles.srOnly}>{node.title}</span> : null}
    </SectionContainer>
  );
}

export function SiteSchoolIdentitySection({ node, settings, schoolName }) {
  const props = node.props || {};
  const name = props.schoolName || settings.schoolName || schoolName;
  return (
    <SectionContainer className={styles.identityContainer}>
      {props.logoUrl || settings.logoUrl ? <img src={props.logoUrl || settings.logoUrl} alt={`${name} logo`} /> : (
        <div className={styles.identityMark} aria-hidden="true">{String(name || "S").slice(0, 1)}</div>
      )}
      <div>
        <h2>{name}</h2>
        <p>{props.tagline || settings.tagline}</p>
      </div>
    </SectionContainer>
  );
}

export function SiteTextSection({ node, editable, onEditField }) {
  const props = node.props || {};
  if (props.legacyHtml) {
    return (
      <SectionContainer className={styles.textContainer}>
        <div className={styles.richText} dangerouslySetInnerHTML={{ __html: sanitizeRichText(props.legacyHtml, { allowAlignment: true }) }} />
      </SectionContainer>
    );
  }
  return (
    <SectionContainer className={styles.textContainer}>
      <EditableText as="p" value={props.eyebrow} className={styles.eyebrow} editable={editable} onCommit={(value) => onEditField?.("eyebrow", value)} />
      <EditableText as="h2" value={props.heading} className={styles.sectionHeading} editable={editable} onCommit={(value) => onEditField?.("heading", value)} />
      <EditableText as="p" value={props.body} className={styles.sectionBody} editable={editable} multiline onCommit={(value) => onEditField?.("body", value)} />
    </SectionContainer>
  );
}

export function SiteSection({
  node,
  settings = {},
  schoolName = "School",
  testimonials = [],
  editable = false,
  onEditField,
  onContactSubmit,
  mode = "public",
}) {
  const sectionType = node.sectionType || "text";
  const accent = settings.accentColor || "#0f766e";
  const common = { node, settings, schoolName, editable, onEditField, mode };
  const body = (() => {
    switch (sectionType) {
      case "header": return <SiteHeaderSection {...common} />;
      case "hero": return <SiteHeroSection {...common} />;
      case "about": return <SiteAboutSection {...common} />;
      case "programs": return <SiteProgramsSection {...common} />;
      case "why-choose": return <SiteWhyChooseSection {...common} />;
      case "facilities": return <SiteFacilitiesSection {...common} />;
      case "news": return <SiteNewsSection {...common} />;
      case "testimonials": return <SiteTestimonialsSection {...common} testimonials={testimonials} />;
      case "admissions": return <SiteAdmissionsSection {...common} onContactSubmit={onContactSubmit} contactEditable={mode !== "builder"} />;
      case "footer": return <SiteFooterSection {...common} />;
      case "school-identity": return <SiteSchoolIdentitySection {...common} />;
      default: return <SiteTextSection {...common} />;
    }
  })();

  return (
    <section
      id={node.anchorId || node.id}
      className={`${styles.section} ${styles[`type-${sectionType}`] || ""} ${node.visible === false ? styles.hidden : ""}`}
      data-section-type={sectionType}
      style={{ "--site-accent": accent, "--site-overlay": `${Math.min(90, Math.max(0, Number(node.props?.overlay) || 58))}%` }}
      aria-label={`${node.title || websiteSectionLabel(sectionType)} section`}
    >
      {body}
    </section>
  );
}

export default function SiteSectionList({
  nodes = [],
  settings = {},
  schoolName = "School",
  testimonials = [],
  onContactSubmit,
  mode = "public",
}) {
  const sections = orderedWebsiteSections(normalizeWebsiteBuilderNodes(nodes));
  return (
    <div className={styles.list}>
      {sections.map((node) => (
        <SiteSection
          key={node.id}
          node={node}
          settings={{ ...settings, schoolName: settings.schoolName || schoolName }}
          schoolName={schoolName}
          testimonials={testimonials}
          mode={mode}
          onContactSubmit={onContactSubmit}
        />
      ))}
    </div>
  );
}

function apiSafeText(value, fallback) {
  return String(value || "").trim() || fallback;
}
