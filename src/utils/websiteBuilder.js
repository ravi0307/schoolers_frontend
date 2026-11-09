export const DEFAULT_WEBSITE_CANVAS_SIZE = Object.freeze({ width: 1200, height: 1900 });
export const DEFAULT_WEBSITE_BACKGROUND = "#ffffff";
export const WEBSITE_BACKGROUND_PRESETS = Object.freeze([
  "#ffffff", "#f8fafc", "#f0f4f8", "#ecfeff", "#eff6ff",
  "#f0fdf4", "#fff7ed", "#fdf2f8", "#1e293b", "#0f172a",
]);
export const WEBSITE_CANVAS_LIMITS = Object.freeze({
  minWidth: 650,
  maxWidth: 5000,
  minHeight: 560,
  maxHeight: 5000,
});
export const WEBSITE_VERSION_HISTORY_PREFIX = "schoolers-website-version-history:";
export const WEBSITE_DRAFT_PREFIX = "schoolers-website-builder-draft:";

export const DEFAULT_SITE_ACCENT = "#0f766e";

/** Section types that make up the redesigned stacked website canvas. */
export const WEBSITE_SECTION_TYPES = Object.freeze([
  "header",
  "hero",
  "about",
  "programs",
  "why-choose",
  "facilities",
  "news",
  "testimonials",
  "admissions",
  "footer",
  "school-identity",
  "text",
]);

/**
 * Catalogue shown in the "Add elements" sidebar. `type` is the legacy node
 * type accepted by the API; `sectionType` is the richer presentation type the
 * new renderer understands. Keeping both means drafts saved before this
 * redesign keep loading without a backend migration.
 */
export const WEBSITE_SECTION_LIBRARY = Object.freeze([
  { sectionType: "hero", type: "banner", label: "Hero banner", description: "Headline, intro and calls to action", group: "Layout", icon: "hero" },
  { sectionType: "header", type: "header", label: "Navigation header", description: "Brand, menu links and an apply button", group: "Layout", icon: "header" },
  { sectionType: "footer", type: "footer", label: "Footer", description: "Contact details and quick links", group: "Layout", icon: "footer" },
  { sectionType: "about", type: "center", label: "About the school", description: "Story, mission and key numbers", group: "Content", icon: "about" },
  { sectionType: "programs", type: "center", label: "Programs", description: "Grade levels and learning pathways", group: "Content", icon: "programs" },
  { sectionType: "why-choose", type: "center", label: "Why choose us", description: "Reasons families pick your school", group: "Content", icon: "why" },
  { sectionType: "facilities", type: "center", label: "Facilities gallery", description: "Campus spaces and photo gallery", group: "Content", icon: "facilities" },
  { sectionType: "news", type: "center", label: "News & events", description: "Latest updates and dates", group: "Content", icon: "news" },
  { sectionType: "testimonials", type: "testimonials", label: "Testimonials", description: "Approved family stories", group: "Content", icon: "testimonials" },
  { sectionType: "admissions", type: "contact", label: "Admissions & contact", description: "Enquiry steps and contact form", group: "Content", icon: "admissions" },
  { sectionType: "text", type: "center", label: "Text block", description: "Free-form rich text section", group: "Content", icon: "text" },
  { sectionType: "school-identity", type: "school-identity", label: "School profile", description: "Logo, school name and motto", group: "Content", icon: "profile" },
]);

const LEGACY_SECTION_TYPES = Object.freeze({
  header: "header",
  footer: "footer",
  banner: "hero",
  testimonial: "testimonials",
  testimonials: "testimonials",
  contact: "admissions",
  "school-profile": "school-identity",
  "school-identity": "school-identity",
  center: "text",
});

const SECTION_TYPE_SET = new Set(WEBSITE_SECTION_TYPES);

export const MOCK_BANNER_SLIDES = Object.freeze([
  {
    id: "banner-slide-1",
    imageUrl: "https://images.unsplash.com/photo-1580582932707-520aed937b7b?auto=format&fit=crop&w=1800&q=85",
    title: "A bright beginning for every learner",
    subtitle: "Curiosity, confidence and community—every day at Sunrise School.",
  },
  {
    id: "banner-slide-2",
    imageUrl: "https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1800&q=85",
    title: "Learning that opens new possibilities",
    subtitle: "A caring environment where every student can find their spark.",
  },
]);
export const MOCK_ACTIVE_TESTIMONIALS = Object.freeze([
  { id: "live-1", name: "Divya Shah", role: "Parent", quote: "A warm, thoughtful school where our child feels seen and supported." },
  { id: "live-2", name: "Rohan Das", role: "Alumnus", quote: "The teachers helped me discover what I love and gave me the confidence to pursue it." },
]);

export const MOCK_PENDING_TESTIMONIALS = Object.freeze([
  { id: "pending-1", name: "Ananya Rao", role: "Parent of Grade 4 student", quote: "The teachers make learning joyful. Our daughter comes home excited to share what she discovered." },
  { id: "pending-2", name: "Karthik Menon", role: "Parent of Grade 2 student", quote: "We have seen our son become more confident, independent, and curious since joining Sunrise." },
  { id: "pending-3", name: "Meera Iyer", role: "School alumna", quote: "The supportive teachers and friendships I found here still inspire me today." },
]);

const SECTION_DEFAULT_PROPS = Object.freeze({
  header: () => ({
    links: [
      { id: "nav-about", label: "About", anchor: "about" },
      { id: "nav-programs", label: "Programs", anchor: "programs" },
      { id: "nav-campus", label: "Campus", anchor: "facilities" },
      { id: "nav-admissions", label: "Admissions", anchor: "admissions" },
      { id: "nav-contact", label: "Contact", anchor: "admissions" },
    ],
    ctaLabel: "Apply now",
    ctaAnchor: "admissions",
  }),
  hero: () => ({
    eyebrow: "WELCOME TO OUR SCHOOL",
    heading: "A place to learn, grow and belong",
    body: "We combine strong academics with creativity, care and community so every child can discover what they are capable of.",
    primaryCta: "Book a campus visit",
    primaryAnchor: "admissions",
    secondaryCta: "Explore programs",
    secondaryAnchor: "programs",
    imageUrl: "",
    overlay: 58,
    align: "left",
  }),
  about: () => ({
    eyebrow: "ABOUT OUR SCHOOL",
    heading: "Known, encouraged and inspired every day",
    body: "Our classrooms are warm, purposeful places where children are encouraged to ask questions, try new things and grow in confidence. Teachers know every learner by name and work in partnership with families.",
    imageUrl: "",
    stats: [
      { id: "stat-1", value: "25+", label: "Years of learning" },
      { id: "stat-2", value: "1:12", label: "Teacher to student" },
      { id: "stat-3", value: "30+", label: "Clubs and activities" },
    ],
  }),
  programs: () => ({
    eyebrow: "LEARNING PATHWAYS",
    heading: "A programme for every stage",
    body: "From the first day of pre-primary to senior school, our curriculum builds strong foundations and gives students room to explore.",
    items: [
      { id: "program-1", title: "Pre-primary", description: "Play-led learning that builds curiosity, language and confidence." },
      { id: "program-2", title: "Primary school", description: "Strong literacy and numeracy foundations with hands-on discovery." },
      { id: "program-3", title: "Middle school", description: "Project work, critical thinking and a widening choice of subjects." },
      { id: "program-4", title: "Senior school", description: "Focused pathways, mentoring and preparation for life beyond school." },
    ],
  }),
  "why-choose": () => ({
    eyebrow: "WHY FAMILIES CHOOSE US",
    heading: "Small enough to know every child",
    body: "The details that make a school feel like a community.",
    items: [
      { id: "why-1", title: "Caring teachers", description: "Experienced educators who notice, encourage and challenge each learner." },
      { id: "why-2", title: "Small class sizes", description: "More attention, more participation and stronger relationships." },
      { id: "why-3", title: "Holistic learning", description: "Sport, music, art and service sit alongside academic excellence." },
      { id: "why-4", title: "Safe campus", description: "Secure access, trained staff and a calm, welcoming environment." },
    ],
  }),
  facilities: () => ({
    eyebrow: "OUR CAMPUS",
    heading: "Spaces built for discovery",
    body: "Bright classrooms, specialist labs and generous outdoor spaces give students room to learn by doing.",
    images: [
      { id: "facility-1", url: "", caption: "Library and reading room" },
      { id: "facility-2", url: "", caption: "Science and innovation labs" },
      { id: "facility-3", url: "", caption: "Sports ground and courts" },
      { id: "facility-4", url: "", caption: "Arts and music studios" },
    ],
  }),
  news: () => ({
    eyebrow: "NEWS & EVENTS",
    heading: "What is happening on campus",
    body: "Keep families up to date with school life, achievements and upcoming dates.",
    items: [
      { id: "news-1", date: "12 Nov", title: "Open house for prospective families", summary: "Meet our teachers, tour the campus and ask questions about admissions." },
      { id: "news-2", date: "21 Nov", title: "Annual science and innovation fair", summary: "Students share experiments, prototypes and ideas with the school community." },
      { id: "news-3", date: "05 Dec", title: "Winter concert and art showcase", summary: "An evening of music, theatre and student artwork in the main hall." },
    ],
  }),
  testimonials: () => ({
    eyebrow: "OUR COMMUNITY",
    heading: "Families say it best",
    body: "Stories from parents, students and alumni.",
  }),
  admissions: () => ({
    eyebrow: "ADMISSIONS",
    heading: "Come and see our school",
    body: "Tell us a little about your family and our admissions team will help you with the next step.",
    steps: [
      { id: "step-1", title: "Enquire", description: "Share your details and the grade you are interested in." },
      { id: "step-2", title: "Visit", description: "Tour the campus and meet the teachers who will work with your child." },
      { id: "step-3", title: "Apply", description: "Complete the application and submit the required documents." },
    ],
    showForm: true,
  }),
  footer: () => ({
    description: "Learning together, growing with purpose.",
    links: [
      { id: "footer-about", label: "About", anchor: "about" },
      { id: "footer-programs", label: "Programs", anchor: "programs" },
      { id: "footer-admissions", label: "Admissions", anchor: "admissions" },
      { id: "footer-contact", label: "Contact", anchor: "admissions" },
    ],
  }),
  "school-identity": () => ({
    schoolName: "",
    tagline: "A place to learn and grow",
    logoUrl: "",
  }),
  text: () => ({
    eyebrow: "",
    heading: "Your new section",
    body: "Click to edit this content and make it your own.",
    align: "left",
  }),
});

function sectionMeta(sectionType) {
  return WEBSITE_SECTION_LIBRARY.find((item) => item.sectionType === sectionType) || null;
}

export function isWebsiteSectionType(value) {
  return SECTION_TYPE_SET.has(value);
}

export function inferWebsiteSectionType(node) {
  if (!node || typeof node !== "object") return "text";
  if (isWebsiteSectionType(node.sectionType)) return node.sectionType;
  const mapped = LEGACY_SECTION_TYPES[node.type];
  if (mapped && mapped !== "text") return mapped;
  if (node.type === "center") {
    const haystack = `${node.title || ""} ${node.anchorId || ""}`.toLowerCase();
    if (/about|welcome|story/.test(haystack)) return "about";
    if (/program|learning|curriculum/.test(haystack)) return "programs";
    if (/why|choose|benefit/.test(haystack)) return "why-choose";
    if (/facilit|gallery|campus/.test(haystack)) return "facilities";
    if (/news|event/.test(haystack)) return "news";
    if (/admission|contact|enquir/.test(haystack)) return "admissions";
    if (/testimonial|review/.test(haystack)) return "testimonials";
  }
  return "text";
}

export function websiteSectionLabel(sectionType) {
  return sectionMeta(sectionType)?.label || "Section";
}

export function approveQueuedTestimonial(pending, live, id) {
  const testimonial = pending.find((item) => item.id === id);
  if (!testimonial) return { pending, live };
  return {
    pending: pending.filter((item) => item.id !== id),
    live: [...live, testimonial],
  };
}

export function normalizeWebsiteCanvasSize(size = {}) {
  return {
    width: clampNumber(
      size.width,
      WEBSITE_CANVAS_LIMITS.minWidth,
      WEBSITE_CANVAS_LIMITS.maxWidth,
      DEFAULT_WEBSITE_CANVAS_SIZE.width
    ),
    height: clampNumber(
      size.height,
      WEBSITE_CANVAS_LIMITS.minHeight,
      WEBSITE_CANVAS_LIMITS.maxHeight,
      DEFAULT_WEBSITE_CANVAS_SIZE.height
    ),
  };
}

export function websiteDraftStorageKey(schoolId) {
  return `${WEBSITE_DRAFT_PREFIX}${String(schoolId || "default").replace(/[^a-zA-Z0-9_-]/g, "") || "default"}`;
}

export function websiteVersionHistoryStorageKey(schoolId) {
  return `${WEBSITE_VERSION_HISTORY_PREFIX}${String(schoolId || "default").replace(/[^a-zA-Z0-9_-]/g, "") || "default"}`;
}

export function readLocalWebsiteDraft(storage, schoolId) {
  const raw = storage.getItem(websiteDraftStorageKey(schoolId));
  if (!raw) return null;
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.nodes)) {
    throw new Error("The local website draft has an unsupported format.");
  }
  return {
    school_name: parsed.school_name || parsed.schoolName || "School website",
    canvas_size: normalizeWebsiteCanvasSize(parsed.canvas_size || parsed.canvasSize),
    canvas_background: normalizeWebsiteBackground(parsed.canvas_background || parsed.canvasBackground),
    settings: normalizeWebsiteSettings(parsed.settings),
    nodes: normalizeWebsiteBuilderNodes(parsed.nodes),
    testimonials: Array.isArray(parsed.testimonials) ? parsed.testimonials : [],
    pending_testimonials: Array.isArray(parsed.pending_testimonials)
      ? parsed.pending_testimonials
      : Array.isArray(parsed.pendingTestimonials) ? parsed.pendingTestimonials : [],
    rejected_testimonials: Array.isArray(parsed.rejected_testimonials) ? parsed.rejected_testimonials : [],
  };
}

export function writeLocalWebsiteDraft(storage, schoolId, draft) {
  storage.setItem(websiteDraftStorageKey(schoolId), JSON.stringify({
    ...draft,
    canvas_size: normalizeWebsiteCanvasSize(draft.canvas_size || draft.canvasSize),
    canvas_background: normalizeWebsiteBackground(draft.canvas_background || draft.canvasBackground),
    nodes: normalizeWebsiteBuilderNodes(draft.nodes),
  }));
}

export function readWebsiteVersionHistory(storage, schoolId) {
  const raw = storage.getItem(websiteVersionHistoryStorageKey(schoolId));
  if (!raw) return { versions: [], activeVersionId: null };
  const parsed = JSON.parse(raw);
  if (!parsed || !Array.isArray(parsed.versions)) {
    throw new Error("The saved website version history has an unsupported format.");
  }
  return {
    versions: parsed.versions.filter((version) =>
      version && typeof version.id === "string" && Number.isInteger(version.number) &&
      version.content && Array.isArray(version.content.nodes)
    ),
    activeVersionId: typeof parsed.activeVersionId === "string" ? parsed.activeVersionId : null,
  };
}

export function writeWebsiteVersionHistory(storage, schoolId, history) {
  storage.setItem(websiteVersionHistoryStorageKey(schoolId), JSON.stringify({
    versions: history.versions,
    activeVersionId: history.activeVersionId,
  }));
}

export function addWebsiteVersion(history, content, deployedAt = new Date().toISOString()) {
  const number = Math.max(0, ...history.versions.map((version) => version.number)) + 1;
  const version = {
    id: `website-version-${number}`,
    number,
    deployedAt,
    content: structuredClone(content),
  };
  return {
    versions: [version, ...history.versions],
    activeVersionId: version.id,
  };
}

export function restoreWebsiteVersionContent(version) {
  return structuredClone(version.content);
}

export function transformWebsiteNode(node, mode, dx, dy) {
  const next = { x: node.x, y: node.y, width: node.width, height: node.height };
  if (mode === "move") {
    next.x = clampNumber(node.x + dx, 0, 100 - node.width, node.x);
    next.y = clampNumber(node.y + dy, 0, 100 - node.height, node.y);
    return next;
  }

  if (mode.includes("e")) {
    next.width = clampNumber(node.width + dx, 12, 100 - node.x, node.width);
  }
  if (mode.includes("w")) {
    const right = node.x + node.width;
    next.x = clampNumber(node.x + dx, 0, right - 12, node.x);
    next.width = right - next.x;
  }
  if (mode.includes("s")) {
    next.height = clampNumber(node.height + dy, 10, 100 - node.y, node.height);
  }
  if (mode.includes("n")) {
    const bottom = node.y + node.height;
    next.y = clampNumber(node.y + dy, 0, bottom - 10, node.y);
    next.height = bottom - next.y;
  }
  return next;
}

export function resizeHandleTooltip(mode) {
  const cornerLabels = {
    nw: "Top-Left Resize",
    ne: "Top-Right Resize",
    sw: "Bottom-Left Resize",
    se: "Bottom-Right Resize",
  };
  if (cornerLabels[mode]) return cornerLabels[mode];
  return mode === "e" || mode === "w"
    ? "Stretch horizontally"
    : "Stretch vertically";
}

export function resizeHandleClassName(mode) {
  return `handle${mode[0]?.toUpperCase() || ""}${mode.slice(1)}`;
}

export function resizeDimensionsTooltip(width, height) {
  return `W: ${Math.round(width)}px | H: ${Math.round(height)}px`;
}

export function resizeTooltipPosition(mode, clientX, clientY, bounds, viewportWidth, viewportHeight) {
  const tooltipWidth = 178;
  const tooltipHeight = 34;
  const gap = 12;
  let left = mode.includes("w") ? clientX - tooltipWidth - gap : clientX + gap;
  let top = mode.includes("n") ? clientY - tooltipHeight - gap : clientY + gap;

  if (mode === "e") left = bounds.right + gap;
  if (mode === "w") left = bounds.left - tooltipWidth - gap;
  if (mode === "n") top = bounds.top - tooltipHeight - gap;
  if (mode === "s") top = bounds.bottom + gap;

  return {
    left: Math.max(8, Math.min(left, viewportWidth - tooltipWidth - 8)),
    top: Math.max(8, Math.min(top, viewportHeight - tooltipHeight - 8)),
  };
}

export function contextMenuPosition(clientX, clientY, menuRect, viewportWidth, viewportHeight, padding = 8) {
  const width = Math.max(0, Number(menuRect?.width) || 0);
  const height = Math.max(0, Number(menuRect?.height) || 0);
  const maxLeft = Math.max(padding, viewportWidth - width - padding);
  const maxTop = Math.max(padding, viewportHeight - height - padding);
  return {
    left: Math.max(padding, Math.min(Number(clientX) || 0, maxLeft)),
    top: Math.max(padding, Math.min(Number(clientY) || 0, maxTop)),
  };
}

function nextSectionOrder(nodes) {
  return nodes.reduce((highest, node) => Math.max(highest, Number(node.order) || 0), -1) + 1;
}

function makeSectionId(sectionType = "section") {
  return `${sectionType}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`.slice(0, 100);
}

export function createWebsiteSection(sectionType = "text", { schoolName = "Your School", order = 0, id } = {}) {
  const meta = sectionMeta(sectionType) || sectionMeta("text");
  const props = buildDefaultSectionProps(meta.sectionType, schoolName);
  return {
    id: id || makeSectionId(meta.sectionType),
    anchorId: meta.sectionType === "header" ? "top" : meta.sectionType,
    type: meta.type,
    sectionType: meta.sectionType,
    title: meta.label,
    order: Number.isFinite(Number(order)) ? Number(order) : 0,
    visible: true,
    variant: "minimal",
    x: 0,
    y: Math.min(92, Math.max(0, Number(order) || 0) * 9),
    width: 100,
    height: meta.sectionType === "footer" ? 8 : 10,
    html: "",
    boxBgColor: null,
    backgroundColor: "#ffffff",
    backgroundOpacity: 1,
    data: meta.sectionType === "school-identity" ? {
      schoolName,
      tagline: "A place to learn and grow",
      logoUrl: "",
    } : undefined,
    slides: [],
    labels: [],
    props,
  };
}

function buildDefaultSectionProps(sectionType, schoolName) {
  const factory = SECTION_DEFAULT_PROPS[sectionType] || SECTION_DEFAULT_PROPS.text;
  const props = factory();
  if (sectionType === "hero") {
    props.eyebrow = `WELCOME TO ${String(schoolName || "our school").toUpperCase()}`;
  }
  if (sectionType === "header") {
    props.ctaLabel = "Apply now";
  }
  return structuredClone(props);
}

export function createDefaultWebsiteSections({ schoolName = "Blue Horizon Academy" } = {}) {
  const order = ["header", "hero", "about", "programs", "why-choose", "facilities", "news", "testimonials", "admissions", "footer"];
  return order.map((sectionType, index) => createWebsiteSection(sectionType, {
    schoolName,
    order: index,
    id: `site-${sectionType}`,
  }));
}

/**
 * Kept as the public name older callers/tests used. The redesigned builder
 * ships a realistic, section-based starter site rather than an absolute canvas.
 */
export function createDefaultWebsiteNodes(options = {}) {
  return createDefaultWebsiteSections(options);
}

export function createDefaultWebsiteSettings({ schoolName = "Blue Horizon Academy", tagline = "A place to learn and grow", logoUrl = "" } = {}) {
  return {
    tagline,
    logoUrl,
    accentColor: DEFAULT_SITE_ACCENT,
    contactEmail: "",
    contactPhone: "",
    contactAddress: "",
    footerNote: `© ${new Date().getFullYear()} ${schoolName}. All rights reserved.`,
  };
}

export function normalizeWebsiteSettings(settings = {}, { schoolName = "Your School", tagline = "A place to learn and grow", logoUrl = "" } = {}) {
  const source = settings && typeof settings === "object" ? settings : {};
  return {
    tagline: limitText(source.tagline, 240, tagline),
    logoUrl: normalizeWebsiteImageUrl(source.logoUrl || logoUrl),
    accentColor: isWebsiteColor(source.accentColor) ? source.accentColor : DEFAULT_SITE_ACCENT,
    contactEmail: limitText(source.contactEmail, 254, ""),
    contactPhone: limitText(source.contactPhone, 40, ""),
    contactAddress: limitText(source.contactAddress, 240, ""),
    footerNote: limitText(source.footerNote, 240, `© ${new Date().getFullYear()} ${schoolName}. All rights reserved.`),
  };
}

export function normalizeWebsiteBackground(value) {
  if (typeof value !== "string") return DEFAULT_WEBSITE_BACKGROUND;
  const color = value.trim();
  if (/^#[0-9a-f]{3,8}$/i.test(color)) return color;
  if (/^rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i.test(color)) {
    return color;
  }
  return DEFAULT_WEBSITE_BACKGROUND;
}

export function websiteNodeBackgroundColor(node) {
  const color = normalizeWebsiteBackground(node?.backgroundColor);
  const opacity = clampNumber(node?.backgroundOpacity, 0, 1, 1);
  if (opacity === 1) return color;
  const hex = color.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (hex) {
    const digits = hex[1].length <= 4
      ? [...hex[1]].map((digit) => digit + digit).join("")
      : hex[1];
    const red = Number.parseInt(digits.slice(0, 2), 16);
    const green = Number.parseInt(digits.slice(2, 4), 16);
    const blue = Number.parseInt(digits.slice(4, 6), 16);
    const colorOpacity = digits.length === 8 ? Number.parseInt(digits.slice(6, 8), 16) / 255 : 1;
    return `rgba(${red}, ${green}, ${blue}, ${colorOpacity * opacity})`;
  }
  const rgb = color.match(/^rgba?\(\s*([\d.]+%?)\s*,\s*([\d.]+%?)\s*,\s*([\d.]+%?)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (!rgb) return color;
  const channels = rgb.slice(1, 4).map((channel) => (
    channel.endsWith("%")
      ? Math.round(Number.parseFloat(channel) * 2.55)
      : Number.parseFloat(channel)
  ));
  const colorOpacity = rgb[4] === undefined ? 1 : Number(rgb[4]);
  return `rgba(${channels.join(", ")}, ${colorOpacity * opacity})`;
}

export function createSchoolIdentityNode({
  id,
  x = 40,
  y = 60,
  schoolName = "Blue Horizon Academy",
  canvasSize = DEFAULT_WEBSITE_CANVAS_SIZE,
} = {}) {
  const size = normalizeWebsiteCanvasSize(canvasSize);
  const width = Math.min(100, (450 / size.width) * 100);
  const height = Math.min(100, (180 / size.height) * 100);
  return {
    id: id || `school-profile-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`,
    anchorId: "",
    type: "school-identity",
    sectionType: "school-identity",
    title: "School Profile Info Block",
    order: 0,
    visible: true,
    x: clampNumber(x, 0, 100 - width, 40),
    y: clampNumber(y, 0, 100 - height, 60),
    width,
    height,
    data: {
      schoolName: typeof schoolName === "string" && schoolName.trim() ? schoolName.trim().slice(0, 120) : "Blue Horizon Academy",
      tagline: "A place to learn and grow",
      logoUrl: "",
    },
    props: {
      schoolName: typeof schoolName === "string" && schoolName.trim() ? schoolName.trim().slice(0, 120) : "Blue Horizon Academy",
      tagline: "A place to learn and grow",
      logoUrl: "",
    },
    html: "",
    slides: [],
    labels: [],
  };
}

export function normalizeWebsiteImageUrl(value) {
  if (typeof value !== "string") return "";
  const url = value.trim();
  if (/^https?:\/\/[^\s"'<>\\]+$/i.test(url)) return url.slice(0, 2000);
  if (/^\/(?!\/)[^\s"'<>\\]*$/.test(url)) return url.slice(0, 2000);
  if (/^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(url)) return url;
  return "";
}

export function normalizeWebsiteBuilderNodes(nodes) {
  if (!Array.isArray(nodes)) return [];
  return nodes
    .filter((node) => node && typeof node.id === "string" && typeof node.type === "string")
    .map((node, index) => {
      const x = clampNumber(node.x, 0, 92, 2);
      const y = clampNumber(node.y, 0, 92, 2);
      const nodeType = ["header", "footer", "testimonial", "testimonials", "banner", "contact", "center", "school-profile", "school-identity"].includes(node.type)
        ? node.type === "school-profile" ? "school-identity" : node.type
        : "center";
      const sectionType = inferWebsiteSectionType({ ...node, type: nodeType });
      const props = normalizeSectionProps(sectionType, node);
      return {
        id: node.id.slice(0, 100),
        anchorId: typeof node.anchorId === "string" ? node.anchorId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) : "",
        type: nodeType,
        sectionType,
        title: typeof node.title === "string" ? node.title.slice(0, 120) : websiteSectionLabel(sectionType),
        order: Number.isFinite(Number(node.order)) ? Number(node.order) : index,
        visible: node.visible !== false,
        variant: ["minimal", "centered", "accented"].includes(node.variant) ? node.variant : "minimal",
        boxBgColor: typeof node.boxBgColor === "string" && node.boxBgColor.trim()
          ? normalizeWebsiteBackground(node.boxBgColor)
          : null,
        backgroundColor: normalizeWebsiteBackground(node.backgroundColor),
        backgroundOpacity: clampNumber(node.backgroundOpacity, 0, 1, 1),
        data: nodeType === "school-identity" ? {
          schoolName: typeof node.data?.schoolName === "string"
            ? node.data.schoolName.slice(0, 120)
            : typeof node.profileName === "string" ? node.profileName.slice(0, 120) : "Blue Horizon Academy",
          tagline: typeof node.data?.tagline === "string"
            ? node.data.tagline.slice(0, 240)
            : typeof node.profileMotto === "string" ? node.profileMotto.slice(0, 240) : "A place to learn and grow",
          logoUrl: normalizeWebsiteImageUrl(node.data?.logoUrl || node.profileLogo),
        } : undefined,
        x,
        y,
        width: clampNumber(node.width, 8, 100 - x, 40),
        height: clampNumber(node.height, 8, 100 - y, 20),
        html: typeof node.html === "string" ? node.html : "",
        slides: Array.isArray(node.slides) ? node.slides.filter((slide) => slide && typeof slide.imageUrl === "string").map((slide) => ({
          id: typeof slide.id === "string" ? slide.id.slice(0, 100) : "banner-slide",
          imageUrl: normalizeWebsiteImageUrl(slide.imageUrl),
          title: typeof slide.title === "string" ? slide.title.slice(0, 200) : "",
          subtitle: typeof slide.subtitle === "string" ? slide.subtitle.slice(0, 500) : "",
        })) : [],
        labels: Array.isArray(node.labels)
          ? node.labels.filter((label) => label && typeof label.id === "string").map((label) => ({
              id: label.id.slice(0, 100),
              text: typeof label.text === "string" ? label.text.slice(0, 80) : "",
              anchorId: typeof label.anchorId === "string" ? label.anchorId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) : "",
              editing: !!label.editing,
            }))
          : [],
        props,
      };
    });
}

function normalizeSectionProps(sectionType, node) {
  const defaults = SECTION_DEFAULT_PROPS[sectionType]
    ? SECTION_DEFAULT_PROPS[sectionType]()
    : SECTION_DEFAULT_PROPS.text();
  const source = node.props && typeof node.props === "object" && !Array.isArray(node.props) ? node.props : {};
  const props = { ...defaults, ...source };

  if (node.type === "header" && Array.isArray(node.labels) && node.labels.length && !Array.isArray(source.links)) {
    props.links = node.labels
      .filter((label) => label && typeof label.text === "string" && label.text.trim())
      .map((label, index) => ({
        id: typeof label.id === "string" ? label.id : `nav-${index}`,
        label: label.text.slice(0, 80),
        anchor: typeof label.anchorId === "string" ? label.anchorId : "",
      }));
  }
  if (node.type === "footer" && Array.isArray(node.labels) && node.labels.length && !Array.isArray(source.links)) {
    props.links = node.labels
      .filter((label) => label && typeof label.text === "string" && label.text.trim())
      .map((label, index) => ({
        id: typeof label.id === "string" ? label.id : `footer-${index}`,
        label: label.text.slice(0, 80),
        anchor: typeof label.anchorId === "string" ? label.anchorId : "",
      }));
  }
  if (sectionType === "hero") {
    const slide = Array.isArray(node.slides) ? node.slides[0] : null;
    if (slide && !source.heading) props.heading = slide.title || props.heading;
    if (slide && !source.body) props.body = slide.subtitle || props.body;
    if (slide?.imageUrl && !source.imageUrl) props.imageUrl = slide.imageUrl;
  }
  if (sectionType === "school-identity") {
    props.schoolName = props.schoolName || node.data?.schoolName || "";
    props.tagline = props.tagline || node.data?.tagline || "A place to learn and grow";
    props.logoUrl = props.logoUrl || node.data?.logoUrl || "";
  }
  if (node.html && !source.body && ["text", "about", "admissions"].includes(sectionType)) {
    props.legacyHtml = node.html;
  }
  return sanitizeSectionProps(sectionType, props);
}

function sanitizeSectionProps(sectionType, props) {
  const safe = { ...props };
  if (Array.isArray(safe.links)) {
    safe.links = safe.links.filter((link) => link && typeof link.label === "string" && link.label.trim()).map((link, index) => ({
      id: typeof link.id === "string" ? link.id.slice(0, 100) : `link-${index}`,
      label: link.label.slice(0, 80),
      anchor: typeof link.anchor === "string" ? link.anchor.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) : "",
    }));
  }
  if (Array.isArray(safe.items)) {
    safe.items = safe.items.filter((item) => item && typeof item === "object").map((item, index) => ({
      ...item,
      id: typeof item.id === "string" ? item.id.slice(0, 100) : `item-${index}`,
      title: limitText(item.title, 160, ""),
      description: limitText(item.description || item.summary, 500, ""),
      summary: limitText(item.summary, 500, ""),
      date: limitText(item.date, 40, ""),
      imageUrl: normalizeWebsiteImageUrl(item.imageUrl),
    }));
  }
  if (Array.isArray(safe.stats)) {
    safe.stats = safe.stats.filter((stat) => stat && typeof stat === "object").map((stat, index) => ({
      id: typeof stat.id === "string" ? stat.id.slice(0, 100) : `stat-${index}`,
      value: limitText(stat.value, 40, ""),
      label: limitText(stat.label, 80, ""),
    }));
  }
  if (Array.isArray(safe.images)) {
    safe.images = safe.images.filter((image) => image && typeof image === "object").map((image, index) => ({
      id: typeof image.id === "string" ? image.id.slice(0, 100) : `image-${index}`,
      url: normalizeWebsiteImageUrl(image.url),
      caption: limitText(image.caption, 160, ""),
    }));
  }
  if (Array.isArray(safe.steps)) {
    safe.steps = safe.steps.filter((step) => step && typeof step === "object").map((step, index) => ({
      id: typeof step.id === "string" ? step.id.slice(0, 100) : `step-${index}`,
      title: limitText(step.title, 120, ""),
      description: limitText(step.description, 400, ""),
    }));
  }
  ["eyebrow", "heading", "body", "primaryCta", "secondaryCta", "ctaLabel", "description", "email", "phone", "address", "footerNote", "schoolName", "tagline", "logoUrl"].forEach((field) => {
    if (typeof safe[field] === "string") {
      const max = ["body", "description"].includes(field) ? 2000 : field === "logoUrl" ? 2000 : 240;
      safe[field] = safe[field].slice(0, max);
    }
  });
  if (typeof safe.imageUrl === "string") safe.imageUrl = normalizeWebsiteImageUrl(safe.imageUrl);
  if (typeof safe.align !== "string" || !["left", "center"].includes(safe.align)) safe.align = "left";
  safe.overlay = clampNumber(safe.overlay, 0, 90, 58);
  safe.showForm = safe.showForm !== false;
  if (!SECTION_DEFAULT_PROPS[sectionType]) safe.heading = safe.heading || "Your new section";
  return safe;
}

export function orderedWebsiteSections(nodes, { includeHidden = false } = {}) {
  return normalizeWebsiteBuilderNodes(nodes)
    .filter((node) => includeHidden || node.visible !== false)
    .sort((first, second) => first.order - second.order || first.y - second.y || first.x - second.x);
}

export function reorderWebsiteSections(nodes, id, delta) {
  const ordered = normalizeWebsiteBuilderNodes(nodes).sort((first, second) => first.order - second.order);
  const index = ordered.findIndex((node) => node.id === id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= ordered.length) return nodes;
  const [moved] = ordered.splice(index, 1);
  ordered.splice(target, 0, moved);
  return renumberSections(ordered);
}

export function moveWebsiteSectionTo(nodes, id, targetId) {
  const ordered = normalizeWebsiteBuilderNodes(nodes).sort((first, second) => first.order - second.order);
  const index = ordered.findIndex((node) => node.id === id);
  const target = ordered.findIndex((node) => node.id === targetId);
  if (index < 0 || target < 0 || index === target) return nodes;
  const [moved] = ordered.splice(index, 1);
  ordered.splice(target, 0, moved);
  return renumberSections(ordered);
}

function renumberSections(nodes) {
  return nodes.map((node, index) => ({
    ...node,
    order: index,
    y: Math.min(92, index * 9),
  }));
}

export function duplicateWebsiteSection(nodes, id) {
  const ordered = normalizeWebsiteBuilderNodes(nodes).sort((first, second) => first.order - second.order);
  const index = ordered.findIndex((node) => node.id === id);
  if (index < 0) return { nodes, duplicate: null };
  const source = ordered[index];
  const usedAnchors = new Set(ordered.map((node) => node.anchorId).filter(Boolean));
  const baseAnchor = `${source.anchorId || source.sectionType}-copy`.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 72) || "section-copy";
  let anchorId = baseAnchor;
  let suffix = 2;
  while (usedAnchors.has(anchorId)) {
    anchorId = `${baseAnchor}-${suffix}`.slice(0, 80);
    suffix += 1;
  }
  const duplicate = {
    ...structuredClone(source),
    id: makeSectionId(source.sectionType),
    title: `${source.title} copy`.slice(0, 120),
    anchorId,
    order: index + 1,
  };
  ordered.splice(index + 1, 0, duplicate);
  return { nodes: renumberSections(ordered), duplicate };
}

export function setWebsiteNodeProp(node, path, value) {
  const keys = Array.isArray(path) ? path : String(path).split(".");
  const props = structuredClone(node.props || {});
  let cursor = props;
  keys.slice(0, -1).forEach((key) => {
    if (cursor[key] === undefined || cursor[key] === null || typeof cursor[key] !== "object") {
      cursor[key] = {};
    }
    cursor = cursor[key];
  });
  const last = keys.at(-1);
  if (last !== undefined) cursor[last] = value;
  return { ...node, props };
}

export function collectWebsiteAssets(nodes, settings = {}) {
  const assets = [];
  const seen = new Set();
  const push = (url, label, kind, nodeId, field) => {
    const normalized = normalizeWebsiteImageUrl(url);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    assets.push({ url: normalized, label: label || "Website image", kind, nodeId, field });
  };
  push(settings.logoUrl, "School logo", "brand", null, "logoUrl");
  normalizeWebsiteBuilderNodes(nodes).forEach((node) => {
    if (node.sectionType === "hero") {
      push(node.props?.imageUrl, node.props?.heading || "Hero image", "hero", node.id, "imageUrl");
      (node.slides || []).forEach((slide, index) => push(slide.imageUrl, slide.title || `Hero slide ${index + 1}`, "hero", node.id, `slides.${index}`));
    }
    if (node.sectionType === "about") push(node.props?.imageUrl, "About image", "about", node.id, "imageUrl");
    if (node.sectionType === "facilities") {
      (node.props?.images || []).forEach((image, index) => push(image.url, image.caption || `Facility ${index + 1}`, "facilities", node.id, `images.${index}`));
    }
    if (node.sectionType === "news") {
      (node.props?.items || []).forEach((item, index) => push(item.imageUrl, item.title || `News ${index + 1}`, "news", node.id, `items.${index}`));
    }
    if (node.sectionType === "school-identity") {
      push(node.props?.logoUrl || node.data?.logoUrl, "Profile logo", "brand", node.id, "logoUrl");
    }
  });
  return assets;
}

export function normalizeWebsiteBuilderContent(content, { schoolName = "Your School", tagline = "A place to learn and grow", logoUrl = "" } = {}) {
  const draft = content && typeof content === "object" ? content : {};
  return {
    schoolName: limitText(draft.school_name || draft.schoolName, 150, schoolName || "School website") || "School website",
    canvasSize: normalizeWebsiteCanvasSize(draft.canvas_size || draft.canvasSize),
    canvasBackground: normalizeWebsiteBackground(draft.canvas_background || draft.canvasBackground),
    settings: normalizeWebsiteSettings(draft.settings, { schoolName, tagline, logoUrl }),
    nodes: normalizeWebsiteBuilderNodes(draft.nodes),
    testimonials: Array.isArray(draft.testimonials) ? draft.testimonials : [],
    pendingTestimonials: Array.isArray(draft.pending_testimonials)
      ? draft.pending_testimonials
      : Array.isArray(draft.pendingTestimonials) ? draft.pendingTestimonials : [],
    rejectedTestimonials: Array.isArray(draft.rejected_testimonials)
      ? draft.rejected_testimonials
      : Array.isArray(draft.rejectedTestimonials) ? draft.rejectedTestimonials : [],
  };
}

export function createDefaultWebsiteBuilderContent({ schoolName = "Blue Horizon Academy", tagline = "A place to learn and grow", logoUrl = "" } = {}) {
  return {
    schoolName,
    canvasSize: DEFAULT_WEBSITE_CANVAS_SIZE,
    canvasBackground: DEFAULT_WEBSITE_BACKGROUND,
    settings: createDefaultWebsiteSettings({ schoolName, tagline, logoUrl }),
    nodes: createDefaultWebsiteSections({ schoolName }),
    testimonials: MOCK_ACTIVE_TESTIMONIALS.map((item) => ({ ...item })),
    pendingTestimonials: MOCK_PENDING_TESTIMONIALS.map((item) => ({ ...item })),
    rejectedTestimonials: [],
  };
}

export function serializeWebsiteBuilderContent(content, options = {}) {
  const normalized = normalizeWebsiteBuilderContent(content, options);
  return {
    school_name: normalized.schoolName,
    canvas_size: normalized.canvasSize,
    canvas_background: normalized.canvasBackground,
    settings: normalized.settings,
    nodes: orderedWebsiteSections(normalized.nodes, { includeHidden: true }).map((node) => ({
      ...node,
      props: sanitizeSectionProps(node.sectionType, node.props || {}),
    })),
    testimonials: normalized.testimonials,
    pending_testimonials: normalized.pendingTestimonials,
    rejected_testimonials: normalized.rejectedTestimonials,
  };
}

export function isWebsiteColor(value) {
  return typeof value === "string" && (
    /^#[0-9a-f]{3,8}$/i.test(value.trim())
    || /^rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i.test(value.trim())
  );
}

export function websiteSectionAnchorOptions(nodes) {
  return orderedWebsiteSections(nodes, { includeHidden: true })
    .filter((node) => node.sectionType !== "header")
    .map((node) => ({ value: node.anchorId || node.id, label: node.title || websiteSectionLabel(node.sectionType) }));
}

export function nextWebsiteSectionOrder(nodes) {
  return nextSectionOrder(normalizeWebsiteBuilderNodes(nodes));
}

function limitText(value, max, fallback) {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : fallback;
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}
