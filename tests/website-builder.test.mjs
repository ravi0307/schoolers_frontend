import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  DEFAULT_WEBSITE_CANVAS_SIZE,
  DEFAULT_WEBSITE_BACKGROUND,
  MOCK_ACTIVE_TESTIMONIALS,
  MOCK_BANNER_SLIDES,
  MOCK_PENDING_TESTIMONIALS,
  approveQueuedTestimonial,
  collectWebsiteAssets,
  duplicateWebsiteSection,
  moveWebsiteSectionTo,
  reorderWebsiteSections,
  serializeWebsiteBuilderContent,
  setWebsiteNodeProp,
  createDefaultWebsiteNodes,
  createDefaultWebsiteBuilderContent,
  createWebsiteSection,
  normalizeWebsiteBuilderContent,
  normalizeWebsiteCanvasSize,
  normalizeWebsiteSettings,
  normalizeWebsiteBackground,
  normalizeWebsiteBuilderNodes,
  websiteNodeBackgroundColor,
  createSchoolIdentityNode,
  addWebsiteVersion,
  readLocalWebsiteDraft,
  readWebsiteVersionHistory,
  resizeHandleClassName,
  resizeDimensionsTooltip,
  resizeHandleTooltip,
  resizeTooltipPosition,
  contextMenuPosition,
  restoreWebsiteVersionContent,
  transformWebsiteNode,
  websiteDraftStorageKey,
  websiteVersionHistoryStorageKey,
  writeLocalWebsiteDraft,
  writeWebsiteVersionHistory,
} from "../src/utils/websiteBuilder.js";

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("canvas dimensions use defaults and stay inside supported limits", () => {
  assert.deepEqual(normalizeWebsiteCanvasSize(), DEFAULT_WEBSITE_CANVAS_SIZE);
  assert.deepEqual(normalizeWebsiteCanvasSize({ width: 500, height: 9000 }), {
    width: 650,
    height: 5000,
  });
  assert.deepEqual(normalizeWebsiteCanvasSize({ width: 1800, height: 1200 }), {
    width: 1800,
    height: 1200,
  });
});

test("canvas background accepts safe hex and rgba colors and falls back for invalid values", () => {
  assert.equal(normalizeWebsiteBackground(), DEFAULT_WEBSITE_BACKGROUND);
  assert.equal(normalizeWebsiteBackground("#0f766e"), "#0f766e");
  assert.equal(normalizeWebsiteBackground("rgba(15, 118, 110, 0.35)"), "rgba(15, 118, 110, 0.35)");
  assert.equal(normalizeWebsiteBackground("url(javascript:alert(1))"), DEFAULT_WEBSITE_BACKGROUND);
});

test("Div block colors combine their selected color alpha with block opacity", () => {
  assert.equal(websiteNodeBackgroundColor({ backgroundColor: "#0f766e", backgroundOpacity: 0.5 }), "rgba(15, 118, 110, 0.5)");
  assert.equal(websiteNodeBackgroundColor({ backgroundColor: "rgba(15, 118, 110, 0.4)", backgroundOpacity: 0.5 }), "rgba(15, 118, 110, 0.2)");
  assert.equal(websiteNodeBackgroundColor({ backgroundColor: "#0f766e", backgroundOpacity: 1 }), "#0f766e");
});

test("school profile toolkit nodes use valid nested data and canvas-relative dimensions", () => {
  const node = createSchoolIdentityNode({ id: "identity", canvasSize: { width: 900, height: 900 } });
  assert.equal(node.type, "school-identity");
  assert.deepEqual(node.data, {
    schoolName: "Blue Horizon Academy",
    tagline: "A place to learn and grow",
    logoUrl: "",
  });
  assert.equal(node.width, 50);
  assert.equal(node.height, 20);
  assert.equal(node.x + node.width <= 100, true);
  assert.equal(node.y + node.height <= 100, true);
});

test("starter layout is a realistic school site in reading order", () => {
  const sections = createDefaultWebsiteNodes();
  assert.deepEqual(sections.map((node) => node.sectionType), [
    "header", "hero", "about", "programs", "why-choose",
    "facilities", "news", "testimonials", "admissions", "footer",
  ]);
  // Legacy node types are still emitted so older API consumers keep working.
  assert.deepEqual(sections.map((node) => node.type), [
    "header", "banner", "center", "center", "center",
    "center", "center", "testimonials", "contact", "footer",
  ]);
  assert.deepEqual(sections.map((node) => node.order), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.ok(sections.every((node) => node.visible === true));
  assert.equal(sections.find((node) => node.sectionType === "header").props.links.length, 5);
  assert.equal(sections.find((node) => node.sectionType === "footer").props.links.length, 4);
  assert.equal(sections.find((node) => node.sectionType === "programs").props.items.length, 4);
  assert.equal(sections.find((node) => node.sectionType === "why-choose").props.items.length, 4);
  assert.equal(sections.find((node) => node.sectionType === "facilities").props.images.length, 4);
  assert.equal(sections.find((node) => node.sectionType === "news").props.items.length, 3);
  assert.match(sections.find((node) => node.sectionType === "hero").props.heading, /learn, grow and belong/i);
  assert.equal(MOCK_ACTIVE_TESTIMONIALS.length, 2);
  assert.equal(MOCK_PENDING_TESTIMONIALS.length, 3);
  assert.ok(MOCK_BANNER_SLIDES.length >= 2);
});

test("approving a queued testimonial moves it to the live website state", () => {
  const result = approveQueuedTestimonial(MOCK_PENDING_TESTIMONIALS, MOCK_ACTIVE_TESTIMONIALS, "pending-1");
  assert.equal(result.pending.length, 2);
  assert.equal(result.live.length, 3);
  assert.equal(result.live.at(-1).id, "pending-1");
  assert.equal(approveQueuedTestimonial(result.pending, result.live, "unknown").pending, result.pending);
});

test("normalizes coordinates, node types, and anchor ids before rendering", () => {
  const [node] = normalizeWebsiteBuilderNodes([{
    id: "node",
    anchorId: "services <script>",
    type: "invalid",
    x: 140,
    y: -4,
    width: 90,
    height: 90,
    labels: [{ id: "label", text: "Services", anchorId: "services & news" }],
  }]);
  assert.equal(node.type, "center");
  assert.equal(node.x, 92);
  assert.equal(node.y, 0);
  assert.equal(node.width, 8);
  assert.equal(node.height, 90);
  assert.equal(node.anchorId, "servicesscript");
  assert.equal(node.labels[0].anchorId, "servicesnews");
});

test("normalizes school identity content and header/footer presentation variants", () => {
  const [profile, header] = normalizeWebsiteBuilderNodes([
    {
      id: "profile", type: "school-profile", profileName: "Sunrise School",
      profileMotto: "Learn together", profileLogo: "/api/v1/website/uploads/logo.png",
    },
    { id: "header", type: "header", variant: "accented" },
  ]);
  assert.equal(profile.type, "school-identity");
  assert.deepEqual(profile.data, {
    schoolName: "Sunrise School",
    tagline: "Learn together",
    logoUrl: "/api/v1/website/uploads/logo.png",
  });
  assert.equal(header.variant, "accented");
});

test("default canvas begins with editable school copy", () => {
  const sections = createDefaultWebsiteNodes();
  assert.equal(sections.length, 10);
  const hero = sections.find((node) => node.sectionType === "hero");
  assert.ok(hero.props.heading.trim().length > 0);
  assert.match(hero.props.body, /academics|creativity|community/i);
  assert.equal(typeof sections.find((node) => node.sectionType === "about").props.body, "string");
  assert.notEqual(sections.find((node) => node.sectionType === "about").props.body.trim(), "");
  assert.ok(sections.every((node) => node.id.startsWith("site-")));
});

test("sections reorder, move to a target and duplicate without losing content", () => {
  const sections = createDefaultWebsiteNodes();
  const movedUp = reorderWebsiteSections(sections, "site-programs", -1);
  assert.deepEqual(movedUp.map((node) => node.sectionType).slice(2, 5), ["programs", "about", "why-choose"]);
  assert.deepEqual(movedUp.map((node) => node.order), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

  const dropped = moveWebsiteSectionTo(sections, "site-footer", "site-header");
  assert.equal(dropped[0].sectionType, "footer");
  assert.equal(dropped.at(-1).sectionType, "admissions");

  const { nodes, duplicate } = duplicateWebsiteSection(sections, "site-news");
  assert.equal(nodes.length, 11);
  assert.equal(duplicate.sectionType, "news");
  assert.match(duplicate.title, /copy/i);
  assert.notEqual(duplicate.id, "site-news");
  assert.equal(nodes.findIndex((node) => node.id === duplicate.id), nodes.findIndex((node) => node.id === "site-news") + 1);
});

test("section prop updates are immutable and support nested paths", () => {
  const sections = createDefaultWebsiteNodes();
  const hero = sections.find((node) => node.sectionType === "hero");
  const originalHeading = hero.props.heading;
  const updated = setWebsiteNodeProp(hero, "heading", "A new headline");
  assert.equal(updated.props.heading, "A new headline");
  assert.equal(hero.props.heading, originalHeading);
  assert.notEqual(hero.props.heading, updated.props.heading);
  const nested = setWebsiteNodeProp(
    { ...hero, props: { ...hero.props, stats: [{ id: "stat-1", value: "10+" }] } },
    ["stats", 0, "value"],
    "20+",
  );
  assert.equal(nested.props.stats[0].value, "20+");
});

test("builder content serializes settings and section fields for the existing draft API", () => {
  const content = createDefaultWebsiteBuilderContent({ schoolName: "Sunrise School" });
  const customized = {
    ...content,
    settings: { ...content.settings, accentColor: "#0e7490", contactEmail: "hello@sunrise.example" },
    nodes: content.nodes.map((node) => (
      node.sectionType === "hero"
        ? setWebsiteNodeProp(node, "heading", "Learning that lasts")
        : node
    )),
  };
  const payload = serializeWebsiteBuilderContent(customized);
  assert.equal(payload.school_name, "Sunrise School");
  assert.equal(payload.settings.accentColor, "#0e7490");
  assert.equal(payload.settings.contactEmail, "hello@sunrise.example");
  const hero = payload.nodes.find((node) => node.sectionType === "hero");
  assert.equal(hero.props.heading, "Learning that lasts");
  assert.equal(hero.type, "banner");
  assert.equal(typeof hero.order, "number");
  assert.equal(hero.visible, true);
  assert.ok(Array.isArray(payload.pending_testimonials));

  const restored = normalizeWebsiteBuilderContent(payload, { schoolName: "Sunrise School" });
  assert.equal(restored.settings.accentColor, "#0e7490");
  assert.equal(restored.nodes.find((node) => node.sectionType === "hero").props.heading, "Learning that lasts");
});

test("custom sections receive realistic defaults and safe settings fallbacks", () => {
  const section = createWebsiteSection("programs", { schoolName: "Sunrise School", order: 3 });
  assert.equal(section.sectionType, "programs");
  assert.equal(section.type, "center");
  assert.equal(section.order, 3);
  assert.ok(section.props.items.length >= 3);

  const settings = normalizeWebsiteSettings({ accentColor: "url(javascript:alert(1))", logoUrl: "javascript:alert(1)" }, {
    schoolName: "Sunrise School",
  });
  assert.equal(settings.accentColor, "#0f766e");
  assert.equal(settings.logoUrl, "");
  assert.match(settings.footerNote, /Sunrise School/);
});

test("asset collection de-duplicates images used across the site", () => {
  const content = createDefaultWebsiteBuilderContent({ schoolName: "Sunrise School" });
  const nodes = content.nodes.map((node) => {
    if (node.sectionType === "hero") {
      return setWebsiteNodeProp(setWebsiteNodeProp(node, "imageUrl", "/api/v1/website/builder/assets/hero.png"), "heading", "Hero");
    }
    if (node.sectionType === "about") {
      return setWebsiteNodeProp(node, "imageUrl", "/api/v1/website/builder/assets/hero.png");
    }
    return node;
  });
  const assets = collectWebsiteAssets(nodes, { logoUrl: "/api/v1/website/builder/assets/logo.png" });
  const urls = assets.map((asset) => asset.url);
  assert.equal(urls.filter((url) => url.endsWith("hero.png")).length, 1);
  assert.ok(urls.some((url) => url.endsWith("logo.png")));
  assert.ok(assets.every((asset) => asset.url.startsWith("/api/v1/")));
});

test("local storage draft fallback accepts legacy camel-case canvas data per school", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  };
  const sourceDraft = {
    schoolName: "Sunrise School",
    canvasSize: { width: 1400, height: 1500 },
    canvasBackground: "rgba(15, 118, 110, 0.35)",
    nodes: createDefaultWebsiteNodes(),
    testimonials: [],
    pendingTestimonials: [],
  };
  writeLocalWebsiteDraft(storage, 17, sourceDraft);
  const restored = readLocalWebsiteDraft(storage, 17);

  assert.equal(websiteDraftStorageKey(17), "schoolers-website-builder-draft:17");
  assert.equal(restored.school_name, "Sunrise School");
  assert.deepEqual(restored.canvas_size, { width: 1400, height: 1500 });
  assert.equal(restored.canvas_background, "rgba(15, 118, 110, 0.35)");
  assert.equal(restored.nodes.length, sourceDraft.nodes.length);
  assert.equal(readLocalWebsiteDraft(storage, 18), null);
});

test("version deployments are retained and restoring a version does not mutate history", () => {
  const storageValues = new Map();
  const storage = {
    getItem: (key) => storageValues.get(key) || null,
    setItem: (key, value) => storageValues.set(key, value),
  };
  const contentV1 = { school_name: "Sunrise", canvas_size: { width: 1200, height: 1900 }, nodes: [{ id: "old" }], testimonials: [] };
  const contentV2 = { ...contentV1, nodes: [{ id: "new" }] };
  const v1 = addWebsiteVersion({ versions: [], activeVersionId: null }, contentV1, "2026-10-10T09:12:00.000Z");
  const v2 = addWebsiteVersion(v1, contentV2, "2026-10-10T15:42:00.000Z");
  writeWebsiteVersionHistory(storage, 17, v2);
  const saved = readWebsiteVersionHistory(storage, 17);
  const restored = restoreWebsiteVersionContent(saved.versions[1]);
  restored.nodes[0].id = "restored-and-edited";

  assert.equal(websiteVersionHistoryStorageKey(17), "schoolers-website-version-history:17");
  assert.deepEqual(saved.versions.map((version) => version.number), [2, 1]);
  assert.equal(saved.activeVersionId, "website-version-2");
  assert.equal(saved.versions[0].content.nodes[0].id, "new");
  assert.equal(saved.versions[1].content.nodes[0].id, "old");
  assert.equal(restored.nodes[0].id, "restored-and-edited");
  assert.equal(readWebsiteVersionHistory(storage, 18).versions.length, 0);
});

test("canvas nodes resize horizontally and vertically from each edge and corner", () => {
  const node = { x: 20, y: 25, width: 40, height: 30 };
  assert.deepEqual(transformWebsiteNode(node, "e", 10, 0), { x: 20, y: 25, width: 50, height: 30 });
  assert.deepEqual(transformWebsiteNode(node, "w", -10, 0), { x: 10, y: 25, width: 50, height: 30 });
  assert.deepEqual(transformWebsiteNode(node, "s", 0, 10), { x: 20, y: 25, width: 40, height: 40 });
  assert.deepEqual(transformWebsiteNode(node, "n", 0, -10), { x: 20, y: 15, width: 40, height: 40 });
  assert.deepEqual(transformWebsiteNode(node, "se", 10, 10), { x: 20, y: 25, width: 50, height: 40 });
  assert.deepEqual(transformWebsiteNode(node, "nw", -10, -10), { x: 10, y: 15, width: 50, height: 40 });
  assert.deepEqual(transformWebsiteNode(node, "ne", 10, -10), { x: 20, y: 15, width: 50, height: 40 });
  assert.deepEqual(transformWebsiteNode(node, "sw", -10, 10), { x: 10, y: 25, width: 50, height: 40 });
});

test("canvas node resizing respects the minimum size and canvas boundaries", () => {
  const node = { x: 0, y: 0, width: 20, height: 20 };
  assert.deepEqual(transformWebsiteNode(node, "w", -30, 0), { x: 0, y: 0, width: 20, height: 20 });
  assert.deepEqual(transformWebsiteNode(node, "e", 200, 0), { x: 0, y: 0, width: 100, height: 20 });
  assert.deepEqual(transformWebsiteNode(node, "n", 0, -30), { x: 0, y: 0, width: 20, height: 20 });
  assert.deepEqual(transformWebsiteNode(node, "s", 0, 200), { x: 0, y: 0, width: 20, height: 100 });
});

test("resize tooltips describe edge and corner handle intent", () => {
  assert.equal(resizeHandleTooltip("nw"), "Top-Left Resize");
  assert.equal(resizeHandleTooltip("ne"), "Top-Right Resize");
  assert.equal(resizeHandleTooltip("sw"), "Bottom-Left Resize");
  assert.equal(resizeHandleTooltip("se"), "Bottom-Right Resize");
  assert.equal(resizeHandleTooltip("e"), "Stretch horizontally");
  assert.equal(resizeHandleTooltip("w"), "Stretch horizontally");
  assert.equal(resizeHandleTooltip("n"), "Stretch vertically");
  assert.equal(resizeHandleTooltip("s"), "Stretch vertically");
});

test("each resize handle resolves to its CSS module positioning class", () => {
  assert.deepEqual(
    ["nw", "n", "ne", "e", "se", "s", "sw", "w"].map(resizeHandleClassName),
    ["handleNw", "handleN", "handleNe", "handleE", "handleSe", "handleS", "handleSw", "handleW"]
  );
});

test("resize dimension tooltip reports rounded current pixel dimensions", () => {
  assert.equal(resizeDimensionsTooltip(419.6, 179.5), "W: 420px | H: 180px");
});

test("resize tooltip remains outside the active handle edge and inside the viewport", () => {
  const bounds = { left: 100, top: 80, right: 500, bottom: 380 };
  assert.deepEqual(resizeTooltipPosition("e", 500, 180, bounds, 1000, 800), { left: 512, top: 192 });
  assert.deepEqual(resizeTooltipPosition("w", 100, 180, bounds, 1000, 800), { left: 8, top: 192 });
  assert.deepEqual(resizeTooltipPosition("n", 300, 80, bounds, 1000, 800), { left: 312, top: 34 });
  assert.deepEqual(resizeTooltipPosition("s", 300, 380, bounds, 1000, 800), { left: 312, top: 392 });
});

test("context menu position uses its measured size to stay inside the viewport", () => {
  assert.deepEqual(
    contextMenuPosition(980, 760, { width: 200, height: 180 }, 1000, 800),
    { left: 792, top: 612 },
  );
  assert.deepEqual(
    contextMenuPosition(0, 0, { width: 200, height: 180 }, 1000, 800),
    { left: 8, top: 8 },
  );
  assert.deepEqual(
    contextMenuPosition(400, 300, { width: 1200, height: 900 }, 800, 600),
    { left: 8, top: 8 },
  );
});

test("admin builder exposes the redesigned visual editing workflow", () => {
  const app = source("src/App.jsx");
  const shell = source("src/components/layout/AdminShell.jsx");
  const builder = source("src/pages/admin/AdminWebsiteBuilder.jsx");
  const publicCanvas = source("src/components/site/PublicSiteCanvas.jsx");
  const siteSection = source("src/components/site/SiteSection.jsx");
  const publicPage = source("src/pages/PublicWebsite.jsx");
  const api = source("src/api/website.js");

  // Route + navigation stay stable.
  assert.match(app, /path="build-your-site"/);
  assert.match(app, /path="my_website2" element={<Navigate to="\/admin\/build-your-site" replace \/>}/);
  assert.match(shell, /to: "\/admin\/build-your-site", icon: PanelsTopLeft, label: "Build Your Site"/);

  // Three-pane builder shell.
  assert.match(builder, /Build Your Site/);
  assert.match(builder, /sidebarTabs/);
  assert.match(builder, /activeTab === "add"/);
  assert.match(builder, /activeTab === "layers"/);
  assert.match(builder, /activeTab === "assets"/);
  assert.match(builder, /className=\{styles\.properties\}/);
  assert.match(builder, /General website settings/);

  // Device preview modes + undo/redo.
  assert.match(builder, /const DEVICES = \[/);
  assert.match(builder, /id: "desktop"/);
  assert.match(builder, /id: "tablet"/);
  assert.match(builder, /id: "mobile"/);
  assert.match(builder, /useBuilderHistory/);
  assert.match(builder, /aria-label="Undo"/);
  assert.match(builder, /aria-label="Redo"/);

  // Server draft + publish workflow through the existing API contract.
  assert.match(builder, /websiteApi\.getBuilderState\(user\?\.schoolId\)/);
  assert.match(builder, /websiteApi\.saveBuilderDraft\(content\)/);
  assert.match(builder, /const draft = await websiteApi\.saveBuilderDraft\(content\);\s*const site = await websiteApi\.publishBuilderSite\(\)/);
  assert.match(builder, /websiteApi\.publishBuilderSite\(\)/);
  assert.match(builder, /websiteApi\.uploadBuilderAsset/);
  assert.match(api, /client\.put\("\/website\/builder\/draft", content\)/);
  assert.match(api, /client\.post\("\/website\/builder\/publish"\)/);
  assert.match(api, /client\.post\("\/website\/builder\/assets", form\)/);

  // Section management + inline editing + drag reordering.
  assert.match(builder, /addSection\(/);
  assert.match(builder, /removeSection\(/);
  assert.match(builder, /duplicateSection\(/);
  assert.match(builder, /moveSection\(/);
  assert.match(builder, /toggleVisibility\(/);
  assert.match(builder, /onEditField=\{\(field, value\)/);
  assert.match(builder, /draggable/);
  assert.match(builder, /application\/x-schoolers-section/);
  assert.match(builder, /onContextMenu=\{\(event\) => openSectionMenu/);
  assert.match(siteSection, /contentEditable/);
  assert.match(siteSection, /function EditableText/);

  // Preview + server-side version history.
  assert.match(builder, /websiteApi\.getWebsiteVersions\(\)/);
  assert.match(builder, /Version history/);
  assert.match(builder, /restoreWebsiteVersion\(/);
  assert.match(builder, /Previewing an archived published version/);
  assert.match(api, /client\.get\("\/website\/versions"\)/);

  // Testimonial moderation + query response workflow.
  assert.match(builder, /Testimonial approvals/);
  assert.match(builder, /testimonialTab === "pending"/);
  assert.match(builder, /moveTestimonial\(/);
  assert.match(builder, /setTestimonialPreview/);
  assert.match(builder, /websiteApi\.getWebsiteQueries\(\)/);
  assert.match(builder, /query\.message/);
  assert.match(builder, /query\.email/);
  assert.match(builder, /respondToQuery\(/);
  assert.match(builder, /websiteApi\.updateWebsiteQueryStatus/);
  assert.match(builder, /Pagination/);

  // Shared section renderer keeps public rendering consistent with the canvas.
  assert.match(publicCanvas, /SiteSectionList/);
  assert.match(publicCanvas, /hasSectionSchema/);
  assert.match(publicCanvas, /LegacySiteCanvas/);
  assert.doesNotMatch(publicCanvas, /width: `\$\{canvasSize\.width\}px`/);
  assert.match(publicCanvas, /onContactSubmit\(contact\)/);
  assert.match(publicCanvas, /function scrollToSection\(event, anchorId\)/);
  assert.match(publicCanvas, /target\.scrollIntoView\(/);
  assert.match(publicPage, /settings=\{site\.settings\}/);
  assert.match(publicPage, /submitWebsiteQuery\(site\.school_id, payload\)/);
  assert.match(siteSection, /case "header":/);
  assert.match(siteSection, /case "hero":/);
  assert.match(siteSection, /case "about":/);
  assert.match(siteSection, /case "programs":/);
  assert.match(siteSection, /case "why-choose":/);
  assert.match(siteSection, /case "facilities":/);
  assert.match(siteSection, /case "news":/);
  assert.match(siteSection, /case "testimonials":/);
  assert.match(siteSection, /case "admissions":/);
  assert.match(siteSection, /case "footer":/);

  // Legacy page-builder APIs must not come back.
  assert.doesNotMatch(builder, /websiteApi\.upsertPage/);
});

test("legacy multi-page website UI and browser-only persistence are retired", () => {
  const builder = source("src/pages/admin/AdminWebsiteBuilder.jsx");
  const api = source("src/api/website.js");
  const publicPage = source("src/pages/PublicWebsite.jsx");

  assert.doesNotMatch(builder, /writeWebsiteBuilderDraft\(window\.localStorage/);
  assert.doesNotMatch(api, /website\/settings|website\/pages|website\/go-live/);
  assert.match(publicPage, /<PublicSiteCanvas/);
  assert.doesNotMatch(publicPage, /public-site-header/);
  assert.doesNotMatch(publicPage, /PublicSiteView/);
});
