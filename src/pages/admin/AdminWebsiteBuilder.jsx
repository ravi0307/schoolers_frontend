import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BadgeCheck,
  Bold,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  Clock,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  FolderOpen,
  GraduationCap,
  GripVertical,
  History,
  Image as ImageIcon,
  Images,
  Inbox,
  Info,
  Italic,
  Layers,
  List,
  ListOrdered,
  MessageSquareQuote,
  MessageSquareText,
  Monitor,
  Newspaper,
  PanelBottom,
  PanelTop,
  Pencil,
  Plus,
  Redo2,
  RefreshCw,
  Reply,
  RotateCcw,
  Save,
  School,
  Search,
  Send,
  Settings2,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Type,
  Undo2,
  UploadCloud,
  X,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import PublicSiteCanvas from "../../components/site/PublicSiteCanvas";
import { SiteSection } from "../../components/site/SiteSection";
import { apiErrorMessage, resolveMediaUrl } from "../../api/client";
import * as websiteApi from "../../api/website";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { publicSitePath } from "../../utils/siteFlow";
import { sanitizeRichText } from "../../components/ui/richText";
import {
  DEFAULT_WEBSITE_BACKGROUND,
  DEFAULT_SITE_ACCENT,
  WEBSITE_BACKGROUND_PRESETS,
  WEBSITE_SECTION_LIBRARY,
  collectWebsiteAssets,
  createDefaultWebsiteBuilderContent,
  createWebsiteSection,
  duplicateWebsiteSection,
  moveWebsiteSectionTo,
  normalizeWebsiteBackground,
  normalizeWebsiteBuilderContent,
  orderedWebsiteSections,
  reorderWebsiteSections,
  serializeWebsiteBuilderContent,
  setWebsiteNodeProp,
  websiteSectionAnchorOptions,
  writeLocalWebsiteDraft,
} from "../../utils/websiteBuilder";
import styles from "./AdminWebsiteBuilder.module.css";

const DEVICES = [
  { id: "desktop", label: "Desktop", icon: Monitor },
  { id: "tablet", label: "Tablet", icon: Tablet },
  { id: "mobile", label: "Mobile", icon: Smartphone },
];

const SECTION_ICONS = {
  header: PanelTop,
  hero: Sparkles,
  about: BookOpen,
  programs: GraduationCap,
  "why-choose": BadgeCheck,
  facilities: Images,
  news: Newspaper,
  testimonials: MessageSquareQuote,
  admissions: Send,
  footer: PanelBottom,
  "school-identity": School,
  text: Type,
};

const TESTIMONIAL_BUCKETS = {
  pending: "pendingTestimonials",
  approved: "testimonials",
  rejected: "rejectedTestimonials",
};

const TESTIMONIAL_TABS = [
  { id: "pending", label: "Pending", status: "Awaiting review" },
  { id: "approved", label: "Approved", status: "Live on site" },
  { id: "rejected", label: "Rejected", status: "Not published" },
];

const QUERY_STATUS = {
  open: { label: "Open", tone: "warning" },
  responded: { label: "Responded", tone: "info" },
  resolved: { label: "Resolved", tone: "success" },
};

const PAGE_SIZE = 6;

function makeId(prefix = "item") {
  return `${prefix}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}

function SectionIcon({ type, size = 16 }) {
  const Icon = SECTION_ICONS[type] || Layers;
  return <Icon size={size} aria-hidden="true" />;
}

function useBuilderHistory(initialValue) {
  const [state, setState] = useState(initialValue);
  const stateRef = useRef(initialValue);
  const pastRef = useRef([]);
  const futureRef = useRef([]);
  const lastKeyRef = useRef({ key: null, at: 0 });
  const [, forceRender] = useState(0);

  const update = useCallback((updater, { history = true, key = null } = {}) => {
    const previous = stateRef.current;
    const next = typeof updater === "function" ? updater(previous) : updater;
    if (next === undefined || next === previous) return previous;
    const now = Date.now();
    const coalesce = history && key && lastKeyRef.current.key === key && now - lastKeyRef.current.at < 900;
    if (history && !coalesce) {
      pastRef.current = [...pastRef.current.slice(-59), previous];
      futureRef.current = [];
    }
    if (history && key) lastKeyRef.current = { key, at: now };
    stateRef.current = next;
    setState(next);
    forceRender((value) => value + 1);
    return next;
  }, []);

  const undo = useCallback(() => {
    if (!pastRef.current.length) return;
    const previous = pastRef.current.at(-1);
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [stateRef.current, ...futureRef.current];
    stateRef.current = previous;
    setState(previous);
    forceRender((value) => value + 1);
  }, []);

  const redo = useCallback(() => {
    if (!futureRef.current.length) return;
    const [next, ...rest] = futureRef.current;
    futureRef.current = rest;
    pastRef.current = [...pastRef.current, stateRef.current];
    stateRef.current = next;
    setState(next);
    forceRender((value) => value + 1);
  }, []);

  const reset = useCallback((value) => {
    pastRef.current = [];
    futureRef.current = [];
    lastKeyRef.current = { key: null, at: 0 };
    stateRef.current = value;
    setState(value);
    forceRender((count) => count + 1);
  }, []);

  return {
    state,
    update,
    undo,
    redo,
    reset,
    canUndo: pastRef.current.length > 0,
    canRedo: futureRef.current.length > 0,
  };
}

function paginate(items, page, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const safePage = Math.min(Math.max(1, page), pages);
  return {
    page: safePage,
    pages,
    items: items.slice((safePage - 1) * size, safePage * size),
  };
}

function mergeAssets(primary, extra) {
  const seen = new Set(primary.map((asset) => asset.url));
  const merged = [...primary];
  extra.forEach((asset) => {
    if (!asset?.url || seen.has(asset.url)) return;
    seen.add(asset.url);
    merged.push(asset);
  });
  return merged;
}

function statusBadgeClass(tone) {
  if (tone === "success") return styles.badgeSuccess;
  if (tone === "info") return styles.badgeInfo;
  if (tone === "warning") return styles.badgeWarning;
  return styles.badgeNeutral;
}

export default function AdminWebsiteBuilder() {
  const { user } = useAuth();
  const toast = useToast();
  const history = useBuilderHistory(null);
  const resetHistory = history.reset;
  const document = history.state;

  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [storageError, setStorageError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishedAt, setPublishedAt] = useState(null);
  const [savedDraft, setSavedDraft] = useState(null);
  const [viewMode, setViewMode] = useState("design");
  const [activeTab, setActiveTab] = useState("add");
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [panelTab, setPanelTab] = useState("content");
  const [device, setDevice] = useState("desktop");
  const [previewDevice, setPreviewDevice] = useState("desktop");
  const [showPreview, setShowPreview] = useState(false);
  const [previewDraft, setPreviewDraft] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [versions, setVersions] = useState([]);
  const [activeVersionNumber, setActiveVersionNumber] = useState(null);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionsError, setVersionsError] = useState("");
  const [uploadedAssets, setUploadedAssets] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [addSearch, setAddSearch] = useState("");
  const [contextMenu, setContextMenu] = useState(null);
  const [menuPosition, setMenuPosition] = useState(null);
  const [richEditorNodeId, setRichEditorNodeId] = useState(null);
  const [dragSectionId, setDragSectionId] = useState(null);
  const [dragOverLayerId, setDragOverLayerId] = useState(null);

  const [queries, setQueries] = useState([]);
  const [queriesLoading, setQueriesLoading] = useState(false);
  const [queriesError, setQueriesError] = useState("");
  const [queriesAttempt, setQueriesAttempt] = useState(0);
  const [queryFilter, setQueryFilter] = useState("all");
  const [querySearch, setQuerySearch] = useState("");
  const [queryPage, setQueryPage] = useState(1);
  const [queryDialog, setQueryDialog] = useState(null);

  const [testimonialTab, setTestimonialTab] = useState("pending");
  const [testimonialSearch, setTestimonialSearch] = useState("");
  const [testimonialPage, setTestimonialPage] = useState(1);
  const [testimonialPreview, setTestimonialPreview] = useState(null);

  const canvasViewportRef = useRef(null);
  const contextMenuRef = useRef(null);
  const fileInputRef = useRef(null);

  const schoolNameForSite = user?.schoolName || document?.schoolName || "Your School";
  const normalizedNodes = useMemo(() => (document ? orderedWebsiteSections(document.nodes, { includeHidden: true }) : []), [document]);
  const visibleSections = useMemo(() => normalizedNodes.filter((node) => node.visible !== false), [normalizedNodes]);
  const selectedNode = useMemo(() => normalizedNodes.find((node) => node.id === selectedNodeId) || null, [normalizedNodes, selectedNodeId]);
  const anchors = useMemo(() => (document ? websiteSectionAnchorOptions(document.nodes) : []), [document]);
  const assets = useMemo(() => {
    if (!document) return uploadedAssets;
    return mergeAssets(collectWebsiteAssets(document.nodes, document.settings), uploadedAssets);
  }, [document, uploadedAssets]);

  const loadVersions = useCallback(async () => {
    setVersionsLoading(true);
    setVersionsError("");
    try {
      const data = await websiteApi.getWebsiteVersions();
      setVersions(Array.isArray(data?.versions) ? data.versions : []);
      setActiveVersionNumber(data?.active_version_number ?? null);
    } catch (error) {
      setVersionsError(apiErrorMessage(error));
    } finally {
      setVersionsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    websiteApi.getBuilderState(user?.schoolId).then((state) => {
      if (!active) return;
      const options = {
        schoolName: user?.schoolName || "Your School",
        tagline: "A place to learn and grow",
        logoUrl: "",
      };
      const draft = state.draft;
      const content = draft
        ? normalizeWebsiteBuilderContent(draft, options)
        : createDefaultWebsiteBuilderContent({ schoolName: options.schoolName });
      resetHistory(content);
      setSavedDraft(draft ? {
        savedAt: state.updated_at,
        content,
      } : null);
      setPublishedAt(state.published_at);
      setDirty(!draft);
      setStorageError("");
      setSelectedNodeId(null);
      loadVersions();
    }).catch((error) => {
      if (!active) return;
      setStorageError(apiErrorMessage(error));
      resetHistory(null);
      setSavedDraft(null);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [user?.schoolId, user?.schoolName, loadAttempt, resetHistory, loadVersions]);

  useEffect(() => {
    if (viewMode !== "queries") return undefined;
    let active = true;
    setQueriesLoading(true);
    setQueriesError("");
    websiteApi.getWebsiteQueries().then((result) => {
      if (active) setQueries(Array.isArray(result) ? result : []);
    }).catch((error) => {
      if (active) setQueriesError(apiErrorMessage(error));
    }).finally(() => {
      if (active) setQueriesLoading(false);
    });
    return () => { active = false; };
  }, [viewMode, user?.schoolId, queriesAttempt]);

  useLayoutEffect(() => {
    if (!contextMenu) {
      setMenuPosition(null);
      return undefined;
    }
    const element = contextMenuRef.current;
    if (!element) return undefined;
    const place = () => {
      const rect = element.getBoundingClientRect();
      const padding = 8;
      setMenuPosition({
        left: Math.max(padding, Math.min(contextMenu.viewportX, window.innerWidth - rect.width - padding)),
        top: Math.max(padding, Math.min(contextMenu.viewportY, window.innerHeight - rect.height - padding)),
      });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [contextMenu]);

  useEffect(() => {
    if (!contextMenu) return undefined;
    const close = (event) => {
      if (!contextMenuRef.current?.contains(event.target)) setContextMenu(null);
    };
    const escape = (event) => {
      if (event.key === "Escape") setContextMenu(null);
    };
    const scroll = () => setContextMenu(null);
    window.addEventListener("pointerdown", close);
    window.addEventListener("focusin", close);
    window.addEventListener("keydown", escape);
    window.addEventListener("scroll", scroll, true);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("focusin", close);
      window.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [contextMenu]);

  function commit(updater, options) {
    setDirty(true);
    return history.update(updater, options);
  }

  function patchNode(id, updater, key) {
    commit((current) => ({
      ...current,
      nodes: current.nodes.map((node) => {
        if (node.id !== id) return node;
        return { ...node, ...(typeof updater === "function" ? updater(node) : updater) };
      }),
    }), { key });
  }

  function patchNodeProp(id, path, value, key) {
    patchNode(id, (node) => setWebsiteNodeProp(node, path, value), key || `${id}:${Array.isArray(path) ? path.join(".") : path}`);
  }

  function patchSettings(patch, key) {
    commit((current) => ({
      ...current,
      settings: { ...current.settings, ...patch },
    }), { key });
  }

  function updateCanvasBackground(value) {
    commit((current) => ({
      ...current,
      canvasBackground: normalizeWebsiteBackground(value),
    }), { key: "canvas-background" });
  }

  function insertionIndex(sectionType) {
    if (sectionType === "header") return 0;
    if (sectionType === "footer") return normalizedNodes.length;
    const footerIndex = normalizedNodes.findIndex((node) => node.sectionType === "footer");
    return footerIndex >= 0 ? footerIndex : normalizedNodes.length;
  }

  function addSection(sectionType) {
    if (!document) return;
    const node = createWebsiteSection(sectionType, { schoolName: schoolNameForSite, order: insertionIndex(sectionType) });
    // Section anchors drive in-page navigation, so a newly added section must
    // not steal the anchor used by the starter section of the same type.
    const usedAnchors = new Set(document.nodes.map((item) => item.anchorId).filter(Boolean));
    if (node.anchorId && usedAnchors.has(node.anchorId)) {
      const base = `${node.anchorId}-${normalizedNodes.length + 1}`;
      let candidate = base;
      let suffix = 2;
      while (usedAnchors.has(candidate)) candidate = `${base}-${suffix++}`;
      node.anchorId = candidate.slice(0, 80);
    }
    commit((current) => {
      const ordered = orderedWebsiteSections(current.nodes, { includeHidden: true });
      let index = ordered.length;
      if (sectionType === "header") index = 0;
      else if (sectionType !== "footer") {
        const footerIndex = ordered.findIndex((item) => item.sectionType === "footer");
        if (footerIndex >= 0) index = footerIndex;
      }
      ordered.splice(index, 0, node);
      return {
        ...current,
        nodes: ordered.map((item, itemIndex) => ({ ...item, order: itemIndex, y: Math.min(92, itemIndex * 9) })),
      };
    }, { key: `add:${sectionType}` });
    setSelectedNodeId(node.id);
    setActiveTab("layers");
    setPanelTab("content");
    window.setTimeout(() => {
      elementById(node.anchorId || node.id)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  }

  function removeSection(id) {
    const node = normalizedNodes.find((item) => item.id === id);
    if (!node) return;
    if (!window.confirm(`Remove the “${node.title}” section from this draft?`)) return;
    commit((current) => ({
      ...current,
      nodes: current.nodes.filter((item) => item.id !== id),
    }), { key: `remove:${id}` });
    if (selectedNodeId === id) setSelectedNodeId(null);
  }

  function duplicateSection(id) {
    commit((current) => ({ ...current, nodes: duplicateWebsiteSection(current.nodes, id).nodes }), { key: `duplicate:${id}` });
    const duplicate = duplicateWebsiteSection(document.nodes, id).duplicate;
    if (duplicate) {
      setSelectedNodeId(duplicate.id);
      toast("Section duplicated");
    }
  }

  function moveSection(id, delta) {
    commit((current) => ({ ...current, nodes: reorderWebsiteSections(current.nodes, id, delta) }), { key: `move:${id}:${delta}` });
  }

  function toggleVisibility(id) {
    patchNode(id, (node) => ({ visible: node.visible === false }), `visibility:${id}`);
  }

  function handleLayerDrop(event, targetId) {
    event.preventDefault();
    const sourceId = event.dataTransfer.getData("application/x-schoolers-section") || dragSectionId;
    setDragOverLayerId(null);
    setDragSectionId(null);
    if (!sourceId || sourceId === targetId) return;
    commit((current) => ({ ...current, nodes: moveWebsiteSectionTo(current.nodes, sourceId, targetId) }), { key: `layer-drop:${sourceId}:${targetId}` });
  }

  function openSectionMenu(event, node) {
    event.preventDefault();
    event.stopPropagation();
    setSelectedNodeId(node.id);
    setContextMenu({
      nodeId: node.id,
      sectionType: node.sectionType,
      viewportX: event.clientX,
      viewportY: event.clientY,
    });
  }

  function addNavigationLink(nodeId) {
    const node = normalizedNodes.find((item) => item.id === nodeId);
    if (!node) return;
    const links = Array.isArray(node.props?.links) ? node.props.links : [];
    patchNodeProp(nodeId, "links", [
      ...links,
      { id: makeId("link"), label: "New link", anchor: anchors[0]?.value || "" },
    ], `nav:${nodeId}`);
    setContextMenu(null);
  }

  async function uploadImage(file) {
    const asset = await websiteApi.uploadBuilderAsset(file);
    return resolveMediaUrl(asset.url);
  }

  async function uploadAsset(file, { applyToLogo = false } = {}) {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage(file);
      setUploadedAssets((current) => [...current, { url, label: file.name, kind: "upload" }]);
      if (applyToLogo) {
        patchSettings({ logoUrl: url }, "logo");
        toast("School logo updated");
      } else {
        toast("Image uploaded to assets");
      }
    } catch (error) {
      toast(apiErrorMessage(error));
    } finally {
      setUploading(false);
    }
  }

  async function applyAsset(asset) {
    if (!selectedNode) {
      patchSettings({ logoUrl: asset.url }, "logo");
      toast("Image set as the school logo");
      return;
    }
    if (["hero", "about"].includes(selectedNode.sectionType)) {
      patchNodeProp(selectedNode.id, "imageUrl", asset.url, `${selectedNode.id}:asset`);
      toast("Image applied to the selected section");
      return;
    }
    if (selectedNode.sectionType === "facilities") {
      const images = Array.isArray(selectedNode.props?.images) ? selectedNode.props.images : [];
      patchNodeProp(selectedNode.id, "images", [...images, { id: makeId("facility"), url: asset.url, caption: "Campus facility" }], `${selectedNode.id}:asset`);
      toast("Image added to the facilities gallery");
      return;
    }
    if (selectedNode.sectionType === "news") {
      const items = Array.isArray(selectedNode.props?.items) ? selectedNode.props.items : [];
      if (items.length) {
        patchNodeProp(selectedNode.id, ["items", 0, "imageUrl"], asset.url, `${selectedNode.id}:asset`);
      } else {
        patchNodeProp(selectedNode.id, "items", [{ id: makeId("news"), date: "Today", title: "School update", summary: "", imageUrl: asset.url }], `${selectedNode.id}:asset`);
      }
      toast("Image applied to the first news story");
      return;
    }
    if (selectedNode.sectionType === "school-identity") {
      patchNodeProp(selectedNode.id, "logoUrl", asset.url, `${selectedNode.id}:asset`);
      toast("Image applied to the school profile");
      return;
    }
    toast("Select a section that displays an image first");
  }

  async function copyAssetUrl(url) {
    try {
      await navigator.clipboard.writeText(url);
      toast("Image URL copied");
    } catch {
      toast("Could not copy the image URL");
    }
  }

  function loadSampleSchoolSite() {
    if (!window.confirm("Load the starter school site? This replaces the current draft content in your browser. Save first if you want to keep your changes.")) return;
    const content = createDefaultWebsiteBuilderContent({ schoolName: schoolNameForSite });
    commit(() => content, { key: "starter-site" });
    setSelectedNodeId(null);
    setViewMode("design");
    toast("Starter site loaded. Save the draft to keep it.");
  }

  async function save() {
    if (!document) return;
    setSaving(true);
    try {
      const content = serializeWebsiteBuilderContent(document, {
        schoolName: user?.schoolName || document.schoolName,
        tagline: document.settings?.tagline,
        logoUrl: document.settings?.logoUrl,
      });
      content.nodes = content.nodes.map((node) => ({
        ...node,
        html: sanitizeRichText(node.html, { allowAlignment: true }),
        props: node.props?.legacyHtml
          ? { ...node.props, legacyHtml: sanitizeRichText(node.props.legacyHtml, { allowAlignment: true }) }
          : node.props,
      }));
      const draft = await websiteApi.saveBuilderDraft(content);
      try {
        writeLocalWebsiteDraft(window.localStorage, user?.schoolId, content);
      } catch {
        /* local caching is best-effort; the server draft is authoritative */
      }
      const normalized = normalizeWebsiteBuilderContent(content, {
        schoolName: user?.schoolName || document.schoolName,
        tagline: document.settings?.tagline,
        logoUrl: document.settings?.logoUrl,
      });
      history.update(() => normalized, { history: false });
      setSavedDraft({ savedAt: draft.updated_at, content: normalized });
      setPublishedAt(draft.published_at);
      setDirty(false);
      setStorageError("");
      toast("Website draft saved");
    } catch (error) {
      const message = apiErrorMessage(error);
      setStorageError(message);
      toast(message);
    } finally {
      setSaving(false);
    }
  }

  async function publish() {
    if (!document) return;
    setPublishing(true);
    try {
      const content = serializeWebsiteBuilderContent(document, {
        schoolName: user?.schoolName || document.schoolName,
        tagline: document.settings?.tagline,
        logoUrl: document.settings?.logoUrl,
      });
      const draft = await websiteApi.saveBuilderDraft(content);
      const site = await websiteApi.publishBuilderSite();
      setPublishedAt(site.published_at);
      setSavedDraft({ savedAt: draft.updated_at, content: normalizeWebsiteBuilderContent(content) });
      setDirty(false);
      setStorageError("");
      await loadVersions();
      toast("Website published");
    } catch (error) {
      const message = apiErrorMessage(error);
      setStorageError(message);
      toast(message);
    } finally {
      setPublishing(false);
    }
  }

  function openPreview() {
    setPreviewDevice(device);
    setPreviewDraft(null);
    setShowPreview(true);
  }

  function previewWebsiteVersion(version) {
    setPreviewDraft(version);
    setPreviewDevice(device);
    setShowHistory(false);
    setShowPreview(true);
  }

  function restoreWebsiteVersion(version) {
    if (!window.confirm(`Restore version ${version.version_number} into your draft? The live site stays unchanged until you publish.`)) return;
    const content = normalizeWebsiteBuilderContent(version.content, {
      schoolName: user?.schoolName || document?.schoolName,
      tagline: document?.settings?.tagline,
      logoUrl: document?.settings?.logoUrl,
    });
    commit(() => content, { key: `restore:${version.version_number}` });
    setSelectedNodeId(null);
    setShowHistory(false);
    setDirty(true);
    toast(`Version ${version.version_number} restored to the draft. Save and publish to make it live.`);
  }

  function moveTestimonial(id, from, to) {
    const fromKey = TESTIMONIAL_BUCKETS[from];
    const toKey = TESTIMONIAL_BUCKETS[to];
    commit((current) => {
      const source = Array.isArray(current[fromKey]) ? current[fromKey] : [];
      const item = source.find((entry) => entry.id === id);
      if (!item) return current;
      const target = Array.isArray(current[toKey]) ? current[toKey] : [];
      if (target.some((entry) => entry.id === id)) return current;
      return {
        ...current,
        [fromKey]: source.filter((entry) => entry.id !== id),
        [toKey]: [...target, item],
      };
    }, { key: `testimonial:${id}:${to}` });
  }

  function deleteTestimonial(id, bucket) {
    const key = TESTIMONIAL_BUCKETS[bucket];
    commit((current) => ({
      ...current,
      [key]: (Array.isArray(current[key]) ? current[key] : []).filter((entry) => entry.id !== id),
    }), { key: `testimonial-delete:${id}` });
  }

  async function respondToQuery(query, status, response) {
    const updated = await websiteApi.updateWebsiteQueryStatus(query.query_id, {
      status,
      response: response?.trim() ? response.trim() : null,
    });
    setQueries((current) => current.map((item) => item.query_id === updated.query_id ? updated : item));
    toast(status === "resolved" ? "Query marked as resolved" : "Response saved");
  }

  function openHistory() {
    setShowHistory(true);
    loadVersions();
  }

  const previewContent = useMemo(() => {
    if (!document) return null;
    if (!previewDraft) return document;
    return normalizeWebsiteBuilderContent(previewDraft.content, {
      schoolName: user?.schoolName || document.schoolName,
      tagline: document.settings?.tagline,
      logoUrl: document.settings?.logoUrl,
    });
  }, [document, previewDraft, user?.schoolName]);

  const queryCounts = useMemo(() => queries.reduce((counts, query) => {
    const status = query.review_status || "open";
    counts[status] = (counts[status] || 0) + 1;
    counts.all += 1;
    return counts;
  }, { all: 0, open: 0, responded: 0, resolved: 0 }), [queries]);

  const filteredQueries = useMemo(() => {
    const needle = querySearch.trim().toLowerCase();
    return queries.filter((query) => {
      if (queryFilter !== "all" && (query.review_status || "open") !== queryFilter) return false;
      if (!needle) return true;
      return `${query.name} ${query.email} ${query.message}`.toLowerCase().includes(needle);
    });
  }, [queries, queryFilter, querySearch]);
  const queryPages = paginate(filteredQueries, queryPage);
  useEffect(() => { setQueryPage(1); }, [queryFilter, querySearch]);

  const testimonialItems = useMemo(() => {
    if (!document) return [];
    const key = TESTIMONIAL_BUCKETS[testimonialTab];
    const source = Array.isArray(document[key]) ? document[key] : [];
    const needle = testimonialSearch.trim().toLowerCase();
    if (!needle) return source;
    return source.filter((item) => `${item.name} ${item.role} ${item.quote}`.toLowerCase().includes(needle));
  }, [document, testimonialTab, testimonialSearch]);
  const testimonialPages = paginate(testimonialItems, testimonialPage);
  useEffect(() => { setTestimonialPage(1); }, [testimonialTab, testimonialSearch]);

  const testimonialCounts = useMemo(() => ({
    pending: document?.pendingTestimonials?.length || 0,
    approved: document?.testimonials?.length || 0,
    rejected: document?.rejectedTestimonials?.length || 0,
  }), [document]);

  const addLibrary = useMemo(() => {
    const needle = addSearch.trim().toLowerCase();
    if (!needle) return WEBSITE_SECTION_LIBRARY;
    return WEBSITE_SECTION_LIBRARY.filter((item) => `${item.label} ${item.description} ${item.group}`.toLowerCase().includes(needle));
  }, [addSearch]);

  if (loading) {
    return <AdminShell><div className="card white">Loading website builder…</div></AdminShell>;
  }

  if (!document) {
    return (
      <AdminShell>
        <div className="card white" role="alert">
          <p>Could not load the website builder: {storageError || "Unexpected response"}</p>
          <button type="button" className="btn primary" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>Retry</button>
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell>
      <div className={styles.page}>
        <header className={styles.builderHeader}>
          <div className={styles.builderTitle}>
            <span className={styles.builderLogo} aria-hidden="true"><School size={20} /></span>
            <div>
              <strong>Build Your Site</strong>
              <span>{schoolNameForSite}</span>
            </div>
            <span className={`${styles.stateBadge} ${dirty ? styles.stateDirty : styles.stateSaved}`} aria-live="polite">
              <span aria-hidden="true" />
              {saving ? "Saving…" : publishing ? "Publishing…" : dirty ? "Unsaved changes" : savedDraft ? "All changes saved" : "Not saved yet"}
            </span>
          </div>

          <div className={styles.deviceSwitch} role="group" aria-label="Canvas preview width">
            {DEVICES.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={device === item.id ? styles.deviceActive : ""}
                  aria-pressed={device === item.id}
                  title={`${item.label} preview`}
                  onClick={() => setDevice(item.id)}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className={styles.headerActions}>
            <div className={styles.iconGroup} role="group" aria-label="History controls">
              <button type="button" className={styles.iconButton} title="Undo" aria-label="Undo" disabled={!history.canUndo} onClick={() => { history.undo(); setDirty(true); }}>
                <Undo2 size={17} />
              </button>
              <button type="button" className={styles.iconButton} title="Redo" aria-label="Redo" disabled={!history.canRedo} onClick={() => { history.redo(); setDirty(true); }}>
                <Redo2 size={17} />
              </button>
            </div>
            <button type="button" className="btn ghost" onClick={openHistory}>
              <History size={16} aria-hidden="true" /> History
            </button>
            <button type="button" className="btn ghost" onClick={openPreview}>
              <Eye size={16} aria-hidden="true" /> Preview
            </button>
            <button type="button" className="btn ghost" onClick={save} disabled={saving || !dirty}>
              <Save size={16} aria-hidden="true" /> {saving ? "Saving…" : "Save draft"}
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={publish}
              disabled={publishing || !savedDraft || dirty || Boolean(previewDraft)}
              title={dirty ? "Save the draft before publishing" : "Publish the saved draft"}
            >
              <UploadCloud size={16} aria-hidden="true" /> {publishing ? "Publishing…" : "Publish website"}
            </button>
          </div>
        </header>

        <div className={styles.subBar}>
          <div className={styles.viewTabs} role="tablist" aria-label="Website builder views">
            <button type="button" role="tab" aria-selected={viewMode === "design"} className={viewMode === "design" ? styles.activeView : ""} onClick={() => setViewMode("design")}>
              <Layers size={15} /> Designer
            </button>
            <button type="button" role="tab" aria-selected={viewMode === "moderation"} className={viewMode === "moderation" ? styles.activeView : ""} onClick={() => setViewMode("moderation")}>
              <MessageSquareText size={15} /> Testimonials <span>{testimonialCounts.pending}</span>
            </button>
            <button type="button" role="tab" aria-selected={viewMode === "queries"} className={viewMode === "queries" ? styles.activeView : ""} onClick={() => setViewMode("queries")}>
              <Inbox size={15} /> User queries <span>{queries.length}</span>
            </button>
          </div>
          <div className={styles.subBarMeta}>
            {savedDraft?.savedAt ? <span><Clock size={14} aria-hidden="true" /> Saved {formatDateTime(savedDraft.savedAt)}</span> : <span>Draft not saved yet</span>}
            {publishedAt ? (
              <a href={publicSitePath(schoolNameForSite)} target="_blank" rel="noreferrer">
                <ExternalLink size={14} aria-hidden="true" /> View live site
              </a>
            ) : null}
          </div>
        </div>

        {storageError ? <div className={styles.storageError} role="alert">{storageError}</div> : null}

        {viewMode === "design" ? (
          <div className={styles.workspace}>
            <aside className={styles.sidebar} aria-label="Builder sidebar">
              <div className={styles.sidebarTabs} role="tablist" aria-label="Builder tools">
                <button type="button" role="tab" aria-selected={activeTab === "add"} className={activeTab === "add" ? styles.sidebarTabActive : ""} onClick={() => setActiveTab("add")}>
                  <Plus size={15} /> Add
                </button>
                <button type="button" role="tab" aria-selected={activeTab === "layers"} className={activeTab === "layers" ? styles.sidebarTabActive : ""} onClick={() => setActiveTab("layers")}>
                  <Layers size={15} /> Layers
                </button>
                <button type="button" role="tab" aria-selected={activeTab === "assets"} className={activeTab === "assets" ? styles.sidebarTabActive : ""} onClick={() => setActiveTab("assets")}>
                  <FolderOpen size={15} /> Assets
                </button>
              </div>

              {activeTab === "add" ? (
                <div className={styles.sidebarBody}>
                  <label className={styles.searchBox}>
                    <Search size={15} aria-hidden="true" />
                    <input value={addSearch} onChange={(event) => setAddSearch(event.target.value)} placeholder="Search sections" aria-label="Search sections" />
                  </label>
                  <div className={styles.libraryList}>
                    {addLibrary.map((item) => (
                      <button type="button" key={item.sectionType} className={styles.libraryItem} onClick={() => addSection(item.sectionType)}>
                        <span className={styles.libraryIcon}><SectionIcon type={item.sectionType} /></span>
                        <span><strong>{item.label}</strong><small>{item.description}</small></span>
                        <Plus size={15} aria-hidden="true" />
                      </button>
                    ))}
                    {!addLibrary.length ? <p className={styles.emptyNote}>No sections match “{addSearch}”.</p> : null}
                  </div>
                  <div className={styles.sidebarFooter}>
                    <button type="button" className="btn ghost sm" onClick={loadSampleSchoolSite}>
                      <Sparkles size={14} aria-hidden="true" /> Load starter site
                    </button>
                  </div>
                </div>
              ) : null}

              {activeTab === "layers" ? (
                <div className={styles.sidebarBody}>
                  <div className={styles.layerHeader}>
                    <strong>{normalizedNodes.length} sections</strong>
                    <span>Drag to reorder</span>
                  </div>
                  <div className={styles.layerList}>
                    {normalizedNodes.map((node, index) => (
                      <div
                        key={node.id}
                        data-layer-id={node.id}
                        className={`${styles.layerRow} ${selectedNodeId === node.id ? styles.layerSelected : ""} ${node.visible === false ? styles.layerHidden : ""} ${dragOverLayerId === node.id ? styles.layerDropTarget : ""}`}
                        draggable
                        onDragStart={(event) => {
                          setDragSectionId(node.id);
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData("application/x-schoolers-section", node.id);
                        }}
                        onDragOver={(event) => {
                          event.preventDefault();
                          setDragOverLayerId(node.id);
                        }}
                        onDragLeave={() => setDragOverLayerId((current) => current === node.id ? null : current)}
                        onDrop={(event) => handleLayerDrop(event, node.id)}
                        onDragEnd={() => { setDragSectionId(null); setDragOverLayerId(null); }}
                      >
                        <GripVertical size={14} className={styles.dragHandle} aria-hidden="true" />
                        <button type="button" className={styles.layerMain} onClick={() => { setSelectedNodeId(node.id); setPanelTab("content"); }}>
                          <span className={styles.layerIndex}>{String(index + 1).padStart(2, "0")}</span>
                          <span className={styles.layerName}><SectionIcon type={node.sectionType} size={14} /> {node.title}</span>
                        </button>
                        <div className={styles.layerActions}>
                          <button type="button" title={node.visible === false ? "Show section" : "Hide section"} aria-label={node.visible === false ? `Show ${node.title}` : `Hide ${node.title}`} onClick={() => toggleVisibility(node.id)}>
                            {node.visible === false ? <EyeOff size={13} /> : <Eye size={13} />}
                          </button>
                          <button type="button" title="Move up" aria-label={`Move ${node.title} up`} disabled={index === 0} onClick={() => moveSection(node.id, -1)}><ChevronUp size={13} /></button>
                          <button type="button" title="Move down" aria-label={`Move ${node.title} down`} disabled={index === normalizedNodes.length - 1} onClick={() => moveSection(node.id, 1)}><ChevronDown size={13} /></button>
                          <button type="button" title="Duplicate" aria-label={`Duplicate ${node.title}`} onClick={() => duplicateSection(node.id)}><Copy size={13} /></button>
                          <button type="button" title="Delete" aria-label={`Remove ${node.title}`} onClick={() => removeSection(node.id)}><Trash2 size={13} /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {activeTab === "assets" ? (
                <div className={styles.sidebarBody}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/gif,image/webp"
                    hidden
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      uploadAsset(file);
                    }}
                  />
                  <button type="button" className={`btn primary ${styles.uploadButton}`} onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                    <UploadCloud size={16} aria-hidden="true" /> {uploading ? "Uploading…" : "Upload image"}
                  </button>
                  <p className={styles.assetHint}>Images already used on your site, plus anything you upload here. Select a section first to apply an image directly.</p>
                  <div className={styles.assetList}>
                    {assets.map((asset) => (
                      <article className={styles.assetCard} key={asset.url}>
                        <img src={asset.url} alt={asset.label} loading="lazy" />
                        <div>
                          <strong>{asset.label}</strong>
                          <small>{asset.kind || "image"}</small>
                        </div>
                        <div className={styles.assetActions}>
                          <button type="button" title="Use in selected section" onClick={() => applyAsset(asset)} disabled={!selectedNode && !asset.kind?.startsWith("brand")}>
                            <Check size={13} /> Use
                          </button>
                          <button type="button" title="Set as school logo" onClick={() => patchSettings({ logoUrl: asset.url }, "logo")}>
                            <School size={13} /> Logo
                          </button>
                          <button type="button" title="Copy image URL" onClick={() => copyAssetUrl(asset.url)}><Copy size={13} /></button>
                        </div>
                      </article>
                    ))}
                    {!assets.length ? <p className={styles.emptyNote}>No images yet. Upload one to get started.</p> : null}
                  </div>
                </div>
              ) : null}
            </aside>

            <main className={styles.canvasArea} aria-label="Website canvas">
              <div className={styles.canvasToolbar}>
                <div className={styles.canvasMeta}>
                  <span><SectionIcon type="hero" size={14} /> {visibleSections.length} visible sections</span>
                  <span>{device === "desktop" ? "Desktop" : device === "tablet" ? "Tablet · 768px" : "Mobile · 390px"}</span>
                </div>
                <div className={styles.canvasTips}>
                  <span><Pencil size={13} aria-hidden="true" /> Select a section, then click its text to edit inline</span>
                </div>
              </div>
              <div className={styles.canvasViewport} ref={canvasViewportRef}>
                <div className={`${styles.canvasFrame} ${styles[`frame-${device}`]}`}>
                  <div className={styles.browserBar} aria-hidden="true">
                    <span /><span /><span />
                    <div>{publicSitePath(schoolNameForSite)}</div>
                  </div>
                  <div
                    className={styles.canvas}
                    style={{ backgroundColor: normalizeWebsiteBackground(document.canvasBackground) }}
                    onClick={(event) => {
                      if (event.target === event.currentTarget) setSelectedNodeId(null);
                    }}
                  >
                    {normalizedNodes.map((node) => (
                      <div
                        key={node.id}
                        id={`builder-${node.id}`}
                        data-builder-section
                        data-section-id={node.id}
                        data-section-type={node.sectionType}
                        className={`${styles.sectionWrap} ${selectedNodeId === node.id ? styles.sectionSelected : ""} ${node.visible === false ? styles.sectionHidden : ""}`}
                        onClick={() => { setSelectedNodeId(node.id); setPanelTab("content"); }}
                        onContextMenu={(event) => openSectionMenu(event, node)}
                      >
                        <div className={styles.sectionBoundary} aria-hidden={false}>
                          <span className={styles.sectionTag}><SectionIcon type={node.sectionType} size={13} /> {node.title}</span>
                          <div className={styles.sectionTools}>
                            {node.visible === false ? <span className={styles.hiddenPill}>Hidden</span> : null}
                            <button type="button" title="Move section up" aria-label={`Move ${node.title} up`} onClick={(event) => { event.stopPropagation(); moveSection(node.id, -1); }}><ChevronUp size={13} /></button>
                            <button type="button" title="Move section down" aria-label={`Move ${node.title} down`} onClick={(event) => { event.stopPropagation(); moveSection(node.id, 1); }}><ChevronDown size={13} /></button>
                            <button type="button" title="Duplicate section" aria-label={`Duplicate ${node.title}`} onClick={(event) => { event.stopPropagation(); duplicateSection(node.id); }}><Copy size={13} /></button>
                            <button type="button" title={node.visible === false ? "Show section" : "Hide section"} aria-label={node.visible === false ? `Show ${node.title}` : `Hide ${node.title}`} onClick={(event) => { event.stopPropagation(); toggleVisibility(node.id); }}>
                              {node.visible === false ? <EyeOff size={13} /> : <Eye size={13} />}
                            </button>
                            <button type="button" title="Delete section" aria-label={`Remove ${node.title}`} onClick={(event) => { event.stopPropagation(); removeSection(node.id); }}><Trash2 size={13} /></button>
                          </div>
                        </div>
                        <SiteSection
                          node={{ ...node, visible: true }}
                          settings={{ ...document.settings, schoolName: document.schoolName }}
                          schoolName={document.schoolName}
                          testimonials={document.testimonials}
                          editable={selectedNodeId === node.id}
                          mode="builder"
                          onEditField={(field, value) => patchNodeProp(node.id, field, value, `${node.id}:${field}`)}
                        />
                      </div>
                    ))}
                    {!normalizedNodes.length ? (
                      <div className={styles.emptyCanvas}>
                        <span><Layers size={26} aria-hidden="true" /></span>
                        <h2>Start with a section</h2>
                        <p>Add a hero, about section or programs grid from the sidebar.</p>
                        <button type="button" className="btn primary" onClick={() => addSection("hero")}><Plus size={15} /> Add a hero section</button>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </main>

            <aside className={styles.properties} aria-label="Properties panel">
              <div className={styles.propertiesHeader}>
                <div>
                  <span>{selectedNode ? "Section settings" : "Site settings"}</span>
                  <strong>{selectedNode ? selectedNode.title : "General website settings"}</strong>
                </div>
                {selectedNode ? (
                  <button type="button" className={styles.iconButton} title="Close section settings" aria-label="Close section settings" onClick={() => setSelectedNodeId(null)}>
                    <X size={15} />
                  </button>
                ) : <Settings2 size={16} aria-hidden="true" />}
              </div>
              {selectedNode ? (
                <>
                  <div className={styles.panelTabs} role="tablist" aria-label="Section settings tabs">
                    <button type="button" role="tab" aria-selected={panelTab === "content"} className={panelTab === "content" ? styles.panelTabActive : ""} onClick={() => setPanelTab("content")}>Content</button>
                    <button type="button" role="tab" aria-selected={panelTab === "style"} className={panelTab === "style" ? styles.panelTabActive : ""} onClick={() => setPanelTab("style")}>Style & advanced</button>
                  </div>
                  <div className={styles.propertiesBody}>
                    {panelTab === "content" ? (
                      <SectionContentEditor
                        node={selectedNode}
                        anchors={anchors}
                        onPatch={(path, value) => patchNodeProp(selectedNode.id, path, value)}
                        onUploadImage={uploadImage}
                        onEditRichText={() => setRichEditorNodeId(selectedNode.id)}
                        onOpenTestimonials={() => setViewMode("moderation")}
                      />
                    ) : (
                      <SectionStyleEditor
                        node={selectedNode}
                        onPatch={(patch) => patchNode(selectedNode.id, patch)}
                        onPatchProp={(path, value) => patchNodeProp(selectedNode.id, path, value)}
                        onToggleVisibility={() => toggleVisibility(selectedNode.id)}
                      />
                    )}
                  </div>
                </>
              ) : (
                <div className={styles.propertiesBody}>
                  <SiteSettingsEditor
                    document={document}
                    schoolName={schoolNameForSite}
                    onSettings={(patch, key) => patchSettings(patch, key)}
                    onCanvasBackground={updateCanvasBackground}
                    onUploadLogo={(file) => uploadAsset(file, { applyToLogo: true })}
                    uploading={uploading}
                  />
                </div>
              )}
            </aside>
          </div>
        ) : null}

        {viewMode === "moderation" ? (
          <section className={styles.contentPanel} aria-label="Testimonial approvals">
            <header className={styles.panelHeading}>
              <div>
                <h2>Testimonial approvals</h2>
                <p>Review family stories, approve what appears on the public site and keep rejected quotes for later.</p>
              </div>
              <div className={styles.panelHeadingActions}>
                <label className={styles.searchBox}>
                  <Search size={15} aria-hidden="true" />
                  <input value={testimonialSearch} onChange={(event) => setTestimonialSearch(event.target.value)} placeholder="Search testimonials" aria-label="Search testimonials" />
                </label>
              </div>
            </header>
            <div className={styles.filterTabs} role="tablist" aria-label="Testimonial status">
              {TESTIMONIAL_TABS.map((tab) => (
                <button key={tab.id} type="button" role="tab" aria-selected={testimonialTab === tab.id} className={testimonialTab === tab.id ? styles.filterActive : ""} onClick={() => setTestimonialTab(tab.id)}>
                  {tab.label} <span>{testimonialCounts[tab.id]}</span>
                </button>
              ))}
            </div>
            <div className={styles.testimonialGrid}>
              {testimonialPages.items.map((item) => (
                <article className={styles.testimonialCard} key={item.id}>
                  <header>
                    <span className={`${styles.statusBadge} ${statusBadgeClass(testimonialTab === "pending" ? "warning" : testimonialTab === "approved" ? "success" : "neutral")}`}>
                      {testimonialTab === "pending" ? "Awaiting review" : testimonialTab === "approved" ? "Live on site" : "Not published"}
                    </span>
                    <button type="button" className={styles.iconButton} title="Preview testimonial" aria-label={`Preview testimonial from ${item.name}`} onClick={() => setTestimonialPreview({ ...item, bucket: testimonialTab })}>
                      <Eye size={14} />
                    </button>
                  </header>
                  <blockquote>“{item.quote}”</blockquote>
                  <footer>
                    <span className={styles.testimonialAvatar} aria-hidden="true">{String(item.name || "F").slice(0, 1)}</span>
                    <span><strong>{item.name}</strong><small>{item.role}</small></span>
                  </footer>
                  <div className={styles.cardActions}>
                    {testimonialTab !== "approved" ? <button type="button" className="btn primary sm" onClick={() => moveTestimonial(item.id, testimonialTab, "approved")}><Check size={14} /> Approve</button> : null}
                    {testimonialTab !== "pending" ? <button type="button" className="btn ghost sm" onClick={() => moveTestimonial(item.id, testimonialTab, "pending")}><RotateCcw size={14} /> Move to pending</button> : null}
                    {testimonialTab !== "rejected" ? <button type="button" className="btn ghost sm" onClick={() => moveTestimonial(item.id, testimonialTab, "rejected")}><X size={14} /> Reject</button> : null}
                    <button type="button" className={styles.dangerLink} onClick={() => deleteTestimonial(item.id, testimonialTab)}>Delete</button>
                  </div>
                </article>
              ))}
            </div>
            {!testimonialItems.length ? <p className={styles.emptyNote}>{testimonialSearch ? "No testimonials match your search." : "Nothing in this queue yet."}</p> : null}
            <Pagination page={testimonialPages.page} pages={testimonialPages.pages} onChange={setTestimonialPage} />
          </section>
        ) : null}

        {viewMode === "queries" ? (
          <section className={styles.contentPanel} aria-label="User queries">
            <header className={styles.panelHeading}>
              <div>
                <h2>Contact form submissions</h2>
                <p>Messages submitted through your published school website.</p>
              </div>
              <div className={styles.panelHeadingActions}>
                <label className={styles.searchBox}>
                  <Search size={15} aria-hidden="true" />
                  <input value={querySearch} onChange={(event) => setQuerySearch(event.target.value)} placeholder="Search name, email or message" aria-label="Search user queries" />
                </label>
                <button type="button" className="btn ghost sm" onClick={() => setQueriesAttempt((attempt) => attempt + 1)}>
                  <RefreshCw size={14} aria-hidden="true" /> Refresh
                </button>
              </div>
            </header>
            <div className={styles.queryStats}>
              {[
                { id: "all", label: "All queries", tone: "neutral" },
                { id: "open", label: "Open", tone: "warning" },
                { id: "responded", label: "Responded", tone: "info" },
                { id: "resolved", label: "Resolved", tone: "success" },
              ].map((stat) => (
                <button key={stat.id} type="button" className={`${styles.queryStat} ${queryFilter === stat.id ? styles.queryStatActive : ""}`} onClick={() => setQueryFilter(stat.id)}>
                  <span className={`${styles.statusDot} ${statusBadgeClass(stat.tone)}`} aria-hidden="true" />
                  <strong>{queryCounts[stat.id] || 0}</strong>
                  <small>{stat.label}</small>
                </button>
              ))}
            </div>
            {queriesLoading ? <p className={styles.queryState} role="status">Loading user queries…</p> : null}
            {queriesError ? <p className={styles.queryError} role="alert">{queriesError}</p> : null}
            {!queriesLoading && !queriesError && !filteredQueries.length ? (
              <p className={styles.emptyNote}>{querySearch ? "No queries match your search." : "No contact form submissions yet."}</p>
            ) : null}
            <div className={styles.queryList}>
              {queryPages.items.map((query) => {
                const status = QUERY_STATUS[query.review_status || "open"] || QUERY_STATUS.open;
                return (
                  <article className={styles.queryCard} key={query.query_id}>
                    <header>
                      <div>
                        <span className={`${styles.statusBadge} ${statusBadgeClass(status.tone)}`}>{status.label}</span>
                        <h3>{query.name}</h3>
                        <a href={`mailto:${query.email}`}>{query.email}</a>
                      </div>
                      <time dateTime={query.created_at}>{formatDateTime(query.created_at)}</time>
                    </header>
                    <p>{query.message}</p>
                    {query.response_body ? (
                      <div className={styles.queryReply}><strong><Reply size={13} aria-hidden="true" /> School reply</strong><p>{query.response_body}</p></div>
                    ) : null}
                    <div className={styles.cardActions}>
                      <button type="button" className="btn primary sm" onClick={() => setQueryDialog(query)}>
                        <MessageSquareText size={14} /> {query.response_body ? "View & update" : "Respond"}
                      </button>
                      {query.review_status !== "resolved" ? (
                        <button type="button" className="btn ghost sm" onClick={async () => {
                          try {
                            await respondToQuery(query, "resolved", query.response_body || "");
                          } catch (error) {
                            toast(apiErrorMessage(error));
                          }
                        }}><CircleCheck size={14} /> Mark resolved</button>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
            <Pagination page={queryPages.page} pages={queryPages.pages} onChange={setQueryPage} />
          </section>
        ) : null}
      </div>

      {contextMenu && typeof document !== "undefined" ? createPortal(
        <div
          ref={contextMenuRef}
          className={styles.contextMenu}
          style={{
            left: `${menuPosition?.left ?? contextMenu.viewportX}px`,
            top: `${menuPosition?.top ?? contextMenu.viewportY}px`,
            visibility: menuPosition ? "visible" : "hidden",
          }}
          role="menu"
          aria-orientation="vertical"
        >
          <button type="button" role="menuitem" onClick={() => { setActiveTab("add"); setContextMenu(null); }}>Add a new section…</button>
          {["header", "footer"].includes(contextMenu.sectionType) ? (
            <button type="button" role="menuitem" onClick={() => addNavigationLink(contextMenu.nodeId)}>Add navigation link</button>
          ) : null}
          <button type="button" role="menuitem" onClick={() => { duplicateSection(contextMenu.nodeId); setContextMenu(null); }}>Duplicate section</button>
          <button type="button" role="menuitem" onClick={() => { toggleVisibility(contextMenu.nodeId); setContextMenu(null); }}>
            {normalizedNodes.find((node) => node.id === contextMenu.nodeId)?.visible === false ? "Show section" : "Hide section"}
          </button>
          <button type="button" role="menuitem" className={styles.menuDanger} onClick={() => { removeSection(contextMenu.nodeId); setContextMenu(null); }}>Delete section</button>
        </div>,
        globalThis.document.body,
      ) : null}

      {showHistory ? (
        <div className={styles.drawerBackdrop} role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowHistory(false);
        }}>
          <aside className={`${styles.drawer} ${styles.historyDrawer}`} role="dialog" aria-modal="true" aria-labelledby="website-history-title">
            <header>
              <div><h2 id="website-history-title">Version history</h2><p>Every publish creates an immutable snapshot for this school.</p></div>
              <div className={styles.drawerActions}>
                <button type="button" className={styles.iconButton} title="Refresh versions" aria-label="Refresh versions" onClick={loadVersions}><RefreshCw size={15} /></button>
                <button type="button" className={styles.iconButton} title="Close version history" aria-label="Close version history" onClick={() => setShowHistory(false)}><X size={15} /></button>
              </div>
            </header>
            {versionsLoading ? <p className={styles.queryState} role="status">Loading versions…</p> : null}
            {versionsError ? <p className={styles.queryError} role="alert">{versionsError}</p> : null}
            {!versionsLoading && !versionsError && !versions.length ? (
              <div className={styles.emptyHistory}>
                <History size={26} aria-hidden="true" />
                <strong>No published versions yet</strong>
                <p>Save a draft and publish it to create the first version snapshot.</p>
              </div>
            ) : null}
            <div className={styles.versionList}>
              {versions.map((version) => (
                <article className={`${styles.versionCard} ${version.version_number === activeVersionNumber ? styles.versionActive : ""}`} key={version.version_number}>
                  <div>
                    <strong>Version {version.version_number}</strong>
                    {version.version_number === activeVersionNumber ? <span className={styles.activePill}>Live</span> : null}
                  </div>
                  <time dateTime={version.published_at}>{formatDateTime(version.published_at)}</time>
                  <div className={styles.versionActions}>
                    <button type="button" className="btn ghost sm" onClick={() => previewWebsiteVersion(version)}><Eye size={14} /> Preview</button>
                    <button type="button" className="btn primary sm" onClick={() => restoreWebsiteVersion(version)}><RotateCcw size={14} /> Restore</button>
                  </div>
                </article>
              ))}
            </div>
          </aside>
        </div>
      ) : null}

      {queryDialog ? (
        <QueryDialog
          query={queryDialog}
          onClose={() => setQueryDialog(null)}
          onSave={async (status, response) => {
            await respondToQuery(queryDialog, status, response);
            setQueryDialog(null);
          }}
          onError={(error) => toast(apiErrorMessage(error))}
        />
      ) : null}

      {testimonialPreview ? (
        <TestimonialPreview item={testimonialPreview} onClose={() => setTestimonialPreview(null)} />
      ) : null}

      {richEditorNodeId ? (
        <RichTextDialog
          title="Edit rich text"
          initialHtml={normalizedNodes.find((node) => node.id === richEditorNodeId)?.props?.legacyHtml || normalizedNodes.find((node) => node.id === richEditorNodeId)?.props?.body || ""}
          onClose={() => setRichEditorNodeId(null)}
          onSave={(html) => {
            patchNodeProp(richEditorNodeId, "legacyHtml", html, `richtext:${richEditorNodeId}`);
            setRichEditorNodeId(null);
          }}
          onUploadImage={uploadImage}
        />
      ) : null}

      {showPreview && previewContent ? (
        <div className={styles.previewBackdrop} role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) { setShowPreview(false); setPreviewDraft(null); }
        }}>
          <section className={styles.previewDialog} role="dialog" aria-modal="true" aria-labelledby="website-preview-title">
            <header className={styles.previewToolbar}>
              <div>
                <h2 id="website-preview-title">{previewDraft ? `Version ${previewDraft.version_number} preview` : "Website preview"}</h2>
                <p>{previewDraft ? "Previewing an archived published version. Restore it to continue editing." : "Previewing the current draft. Publish it to update the live website."}</p>
              </div>
              <div className={styles.previewActions}>
                <div className={styles.deviceSwitch} role="group" aria-label="Preview width">
                  {DEVICES.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button key={item.id} type="button" className={previewDevice === item.id ? styles.deviceActive : ""} aria-pressed={previewDevice === item.id} title={`${item.label} preview`} onClick={() => setPreviewDevice(item.id)}>
                        <Icon size={15} aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
                <button
                  className="btn primary"
                  type="button"
                  onClick={publish}
                  disabled={publishing || !savedDraft || dirty || Boolean(previewDraft)}
                >
                  {publishing ? "Publishing..." : "Publish website"}
                </button>
                <button type="button" className={styles.iconButton} onClick={() => { setShowPreview(false); setPreviewDraft(null); }} aria-label="Close preview"><X size={16} /></button>
              </div>
            </header>
            <div className={`${styles.previewFrame} ${styles[`preview-${previewDevice}`]}`}>
              <PublicSiteCanvas
                nodes={previewContent.nodes}
                canvasSize={previewContent.canvasSize}
                canvasBackground={previewContent.canvasBackground}
                settings={{ ...previewContent.settings, schoolName: previewContent.schoolName }}
                testimonials={previewContent.testimonials}
                schoolName={previewContent.schoolName}
              />
            </div>
          </section>
        </div>
      ) : null}
    </AdminShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Properties editors                                                          */
/* -------------------------------------------------------------------------- */

function Field({ label, hint, children, className = "" }) {
  return (
    <label className={`${styles.field} ${className}`}>
      <span>{label}</span>
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
  );
}

function TextInput({ value, onChange, placeholder, maxLength = 240, type = "text" }) {
  return (
    <input
      type={type}
      value={value || ""}
      maxLength={maxLength}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function TextArea({ value, onChange, rows = 4, placeholder, maxLength = 2000 }) {
  return (
    <textarea value={value || ""} rows={rows} maxLength={maxLength} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
  );
}

function AnchorSelect({ value, anchors, onChange }) {
  const options = anchors.some((anchor) => anchor.value === value) ? anchors : [...anchors, { value, label: value || "No anchor" }];
  return (
    <select value={value || ""} onChange={(event) => onChange(event.target.value)}>
      <option value="">No anchor</option>
      {options.filter((anchor) => anchor.value).map((anchor) => (
        <option key={anchor.value} value={anchor.value}>{anchor.label}</option>
      ))}
    </select>
  );
}

function ImagePicker({ label, value, onChange, onUploadImage, hint }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className={styles.imageField}>
      <div className={styles.imagePreview}>
        {value ? <img src={value} alt="" /> : <span><ImageIcon size={20} aria-hidden="true" /></span>}
      </div>
      <div className={styles.imageControls}>
        <strong>{label}</strong>
        <TextInput value={value} onChange={onChange} placeholder="https://… or upload" maxLength={2000} />
        <div>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            hidden
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setBusy(true);
              try {
                const url = await onUploadImage(file);
                onChange(url);
              } finally {
                setBusy(false);
              }
            }}
          />
          <button type="button" className="btn ghost sm" onClick={() => inputRef.current?.click()} disabled={busy}>
            <UploadCloud size={14} aria-hidden="true" /> {busy ? "Uploading…" : "Upload"}
          </button>
          {value ? <button type="button" className={styles.dangerLink} onClick={() => onChange("")}>Remove</button> : null}
        </div>
        {hint ? <small>{hint}</small> : null}
      </div>
    </div>
  );
}

function ColorField({ label, value, onChange, presets = WEBSITE_BACKGROUND_PRESETS }) {
  return (
    <div className={styles.colorField}>
      <span>{label}</span>
      <div>
        <input type="color" value={toColorInput(value)} aria-label={`${label} picker`} onChange={(event) => onChange(event.target.value)} />
        <input value={value || ""} aria-label={`${label} hex or rgba`} onChange={(event) => onChange(event.target.value)} onBlur={(event) => onChange(normalizeWebsiteBackground(event.target.value))} />
      </div>
      <div className={styles.swatches}>
        {presets.map((color) => (
          <button key={color} type="button" title={color} aria-label={`Set ${label} to ${color}`} style={{ backgroundColor: color }} onClick={() => onChange(color)} />
        ))}
      </div>
    </div>
  );
}

function toColorInput(value) {
  if (typeof value !== "string") return "#ffffff";
  const match = value.match(/^#([0-9a-f]{6})$/i);
  if (match) return value;
  const short = value.match(/^#([0-9a-f]{3})$/i);
  if (short) return `#${[...short[1]].map((part) => part + part).join("")}`;
  const rgb = value.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `#${rgb.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, "0")).join("")}`;
  return "#ffffff";
}

function Toggle({ checked, onChange, label }) {
  return (
    <label className={styles.toggle}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span aria-hidden="true" />
      <strong>{label}</strong>
    </label>
  );
}

function SectionContentEditor({ node, anchors, onPatch, onUploadImage, onEditRichText, onOpenTestimonials }) {
  const props = node.props || {};

  if (node.sectionType === "header") {
    return (
      <>
        <Field label="Section name"><TextInput value={node.title} onChange={(value) => onPatch("title", value)} /></Field>
        <Field label="Call to action"><TextInput value={props.ctaLabel} onChange={(value) => onPatch("ctaLabel", value)} /></Field>
        <Field label="Button anchor"><AnchorSelect value={props.ctaAnchor} anchors={anchors} onChange={(value) => onPatch("ctaAnchor", value)} /></Field>
        <Repeater
          label="Navigation links"
          items={props.links}
          createItem={() => ({ id: makeId("link"), label: "New link", anchor: anchors[0]?.value || "" })}
          onChange={(items) => onPatch("links", items)}
          renderItem={(link, update) => (
            <>
              <TextInput value={link.label} onChange={(value) => update({ label: value })} placeholder="Label" maxLength={80} />
              <AnchorSelect value={link.anchor} anchors={anchors} onChange={(value) => update({ anchor: value })} />
            </>
          )}
        />
      </>
    );
  }

  if (node.sectionType === "hero") {
    return (
      <>
        <Field label="Eyebrow"><TextInput value={props.eyebrow} onChange={(value) => onPatch("eyebrow", value)} /></Field>
        <Field label="Headline"><TextArea value={props.heading} rows={2} onChange={(value) => onPatch("heading", value)} /></Field>
        <Field label="Intro copy"><TextArea value={props.body} rows={4} onChange={(value) => onPatch("body", value)} /></Field>
        <div className={styles.fieldGrid}>
          <Field label="Primary button"><TextInput value={props.primaryCta} onChange={(value) => onPatch("primaryCta", value)} /></Field>
          <Field label="Primary anchor"><AnchorSelect value={props.primaryAnchor} anchors={anchors} onChange={(value) => onPatch("primaryAnchor", value)} /></Field>
        </div>
        <div className={styles.fieldGrid}>
          <Field label="Secondary button"><TextInput value={props.secondaryCta} onChange={(value) => onPatch("secondaryCta", value)} /></Field>
          <Field label="Secondary anchor"><AnchorSelect value={props.secondaryAnchor} anchors={anchors} onChange={(value) => onPatch("secondaryAnchor", value)} /></Field>
        </div>
        <ImagePicker label="Hero image" value={props.imageUrl} onChange={(value) => onPatch("imageUrl", value)} onUploadImage={onUploadImage} hint="Leave empty to use the built-in gradient artwork." />
        <Field label={`Image overlay · ${Math.round(Number(props.overlay) || 0)}%`}>
          <input type="range" min="0" max="90" step="1" value={Number(props.overlay) || 0} onChange={(event) => onPatch("overlay", Number(event.target.value))} />
        </Field>
        <Field label="Text alignment">
          <Segmented value={props.align} options={[{ value: "left", label: "Left", icon: AlignLeft }, { value: "center", label: "Center", icon: AlignCenter }]} onChange={(value) => onPatch("align", value)} />
        </Field>
      </>
    );
  }

  if (node.sectionType === "about") {
    return (
      <>
        <Field label="Eyebrow"><TextInput value={props.eyebrow} onChange={(value) => onPatch("eyebrow", value)} /></Field>
        <Field label="Heading"><TextArea value={props.heading} rows={2} onChange={(value) => onPatch("heading", value)} /></Field>
        <Field label="Story"><TextArea value={props.body} rows={6} onChange={(value) => onPatch("body", value)} /></Field>
        <ImagePicker label="About image" value={props.imageUrl} onChange={(value) => onPatch("imageUrl", value)} onUploadImage={onUploadImage} />
        <Repeater
          label="Key numbers"
          items={props.stats}
          createItem={() => ({ id: makeId("stat"), value: "10+", label: "New statistic" })}
          onChange={(items) => onPatch("stats", items)}
          renderItem={(stat, update) => (
            <>
              <TextInput value={stat.value} onChange={(value) => update({ value })} placeholder="25+" maxLength={40} />
              <TextInput value={stat.label} onChange={(value) => update({ label: value })} placeholder="Years of learning" maxLength={80} />
            </>
          )}
        />
      </>
    );
  }

  if (["programs", "why-choose"].includes(node.sectionType)) {
    return (
      <>
        <Field label="Eyebrow"><TextInput value={props.eyebrow} onChange={(value) => onPatch("eyebrow", value)} /></Field>
        <Field label="Heading"><TextArea value={props.heading} rows={2} onChange={(value) => onPatch("heading", value)} /></Field>
        <Field label="Intro"><TextArea value={props.body} rows={3} onChange={(value) => onPatch("body", value)} /></Field>
        <Repeater
          label={node.sectionType === "programs" ? "Programmes" : "Reasons"}
          items={props.items}
          createItem={() => ({ id: makeId("item"), title: "New item", description: "Describe this item." })}
          onChange={(items) => onPatch("items", items)}
          renderItem={(item, update) => (
            <>
              <TextInput value={item.title} onChange={(value) => update({ title: value })} placeholder="Title" maxLength={160} />
              <TextArea value={item.description} rows={2} onChange={(value) => update({ description: value })} placeholder="Description" maxLength={500} />
            </>
          )}
        />
      </>
    );
  }

  if (node.sectionType === "facilities") {
    return (
      <>
        <Field label="Eyebrow"><TextInput value={props.eyebrow} onChange={(value) => onPatch("eyebrow", value)} /></Field>
        <Field label="Heading"><TextArea value={props.heading} rows={2} onChange={(value) => onPatch("heading", value)} /></Field>
        <Field label="Intro"><TextArea value={props.body} rows={3} onChange={(value) => onPatch("body", value)} /></Field>
        <Repeater
          label="Gallery images"
          items={props.images}
          createItem={() => ({ id: makeId("facility"), url: "", caption: "New facility" })}
          onChange={(items) => onPatch("images", items)}
          renderItem={(image, update) => (
            <ImagePicker label={image.caption || "Gallery image"} value={image.url} onChange={(value) => update({ url: value })} onUploadImage={onUploadImage} />
          )}
          renderFooter={(image, update) => (
            <TextInput value={image.caption} onChange={(value) => update({ caption: value })} placeholder="Caption" maxLength={160} />
          )}
        />
      </>
    );
  }

  if (node.sectionType === "news") {
    return (
      <>
        <Field label="Eyebrow"><TextInput value={props.eyebrow} onChange={(value) => onPatch("eyebrow", value)} /></Field>
        <Field label="Heading"><TextArea value={props.heading} rows={2} onChange={(value) => onPatch("heading", value)} /></Field>
        <Field label="Intro"><TextArea value={props.body} rows={3} onChange={(value) => onPatch("body", value)} /></Field>
        <Repeater
          label="News stories"
          items={props.items}
          createItem={() => ({ id: makeId("news"), date: "New date", title: "New story", summary: "", imageUrl: "" })}
          onChange={(items) => onPatch("items", items)}
          renderItem={(item, update) => (
            <>
              <div className={styles.fieldGrid}>
                <TextInput value={item.date} onChange={(value) => update({ date: value })} placeholder="12 Nov" maxLength={40} />
                <TextInput value={item.title} onChange={(value) => update({ title: value })} placeholder="Title" maxLength={160} />
              </div>
              <TextArea value={item.summary} rows={2} onChange={(value) => update({ summary: value })} placeholder="Summary" maxLength={500} />
              <ImagePicker label="Story image" value={item.imageUrl} onChange={(value) => update({ imageUrl: value })} onUploadImage={onUploadImage} />
            </>
          )}
        />
      </>
    );
  }

  if (node.sectionType === "testimonials") {
    return (
      <>
        <Field label="Eyebrow"><TextInput value={props.eyebrow} onChange={(value) => onPatch("eyebrow", value)} /></Field>
        <Field label="Heading"><TextArea value={props.heading} rows={2} onChange={(value) => onPatch("heading", value)} /></Field>
        <Field label="Intro"><TextArea value={props.body} rows={3} onChange={(value) => onPatch("body", value)} /></Field>
        <div className={styles.callout}>
          <MessageSquareQuote size={18} aria-hidden="true" />
          <div><strong>Approved stories appear here</strong><p>Manage the queue from the Testimonials tab.</p></div>
          <button type="button" className="btn ghost sm" onClick={onOpenTestimonials}>Open approvals</button>
        </div>
      </>
    );
  }

  if (node.sectionType === "admissions") {
    return (
      <>
        <Field label="Eyebrow"><TextInput value={props.eyebrow} onChange={(value) => onPatch("eyebrow", value)} /></Field>
        <Field label="Heading"><TextArea value={props.heading} rows={2} onChange={(value) => onPatch("heading", value)} /></Field>
        <Field label="Intro"><TextArea value={props.body} rows={4} onChange={(value) => onPatch("body", value)} /></Field>
        <Toggle checked={props.showForm !== false} onChange={(value) => onPatch("showForm", value)} label="Show contact form" />
        <Repeater
          label="Admissions steps"
          items={props.steps}
          createItem={() => ({ id: makeId("step"), title: "New step", description: "" })}
          onChange={(items) => onPatch("steps", items)}
          renderItem={(step, update) => (
            <>
              <TextInput value={step.title} onChange={(value) => update({ title: value })} placeholder="Step title" maxLength={120} />
              <TextArea value={step.description} rows={2} onChange={(value) => update({ description: value })} placeholder="Step detail" maxLength={400} />
            </>
          )}
        />
      </>
    );
  }

  if (node.sectionType === "footer") {
    return (
      <>
        <Field label="Description"><TextArea value={props.description} rows={3} onChange={(value) => onPatch("description", value)} /></Field>
        <Repeater
          label="Footer links"
          items={props.links}
          createItem={() => ({ id: makeId("link"), label: "New link", anchor: anchors[0]?.value || "" })}
          onChange={(items) => onPatch("links", items)}
          renderItem={(link, update) => (
            <>
              <TextInput value={link.label} onChange={(value) => update({ label: value })} placeholder="Label" maxLength={80} />
              <AnchorSelect value={link.anchor} anchors={anchors} onChange={(value) => update({ anchor: value })} />
            </>
          )}
        />
      </>
    );
  }

  if (node.sectionType === "school-identity") {
    return (
      <>
        <Field label="School name"><TextInput value={props.schoolName} onChange={(value) => onPatch("schoolName", value)} /></Field>
        <Field label="Tagline"><TextInput value={props.tagline} onChange={(value) => onPatch("tagline", value)} /></Field>
        <ImagePicker label="Logo" value={props.logoUrl} onChange={(value) => onPatch("logoUrl", value)} onUploadImage={onUploadImage} />
      </>
    );
  }

  return (
    <>
      <Field label="Eyebrow"><TextInput value={props.eyebrow} onChange={(value) => onPatch("eyebrow", value)} /></Field>
      <Field label="Heading"><TextArea value={props.heading} rows={2} onChange={(value) => onPatch("heading", value)} /></Field>
      <Field label="Body"><TextArea value={props.body} rows={6} onChange={(value) => onPatch("body", value)} /></Field>
      <button type="button" className="btn ghost sm" onClick={onEditRichText}><Pencil size={14} /> Edit rich text</button>
    </>
  );
}

function SectionStyleEditor({ node, onPatch, onPatchProp, onToggleVisibility }) {
  return (
    <>
      <Field label="Section name"><TextInput value={node.title} onChange={(value) => onPatch({ title: value })} /></Field>
      <Field label="Anchor ID" hint="Used by navigation links, e.g. #about.">
        <TextInput value={node.anchorId} onChange={(value) => onPatch({ anchorId: value.replace(/[^a-zA-Z0-9_-]/g, "") })} maxLength={80} />
      </Field>
      <Toggle checked={node.visible !== false} onChange={onToggleVisibility} label="Visible on the published site" />
      {["text", "about", "programs", "why-choose", "facilities", "news", "testimonials", "admissions"].includes(node.sectionType) ? (
        <ColorField label="Section background" value={node.backgroundColor || "#ffffff"} onChange={(value) => onPatch({ backgroundColor: value })} />
      ) : null}
      {["text", "hero"].includes(node.sectionType) ? (
        <Field label="Text alignment">
          <Segmented value={node.props?.align} options={[{ value: "left", label: "Left", icon: AlignLeft }, { value: "center", label: "Center", icon: AlignCenter }]} onChange={(value) => onPatchProp("align", value)} />
        </Field>
      ) : null}
      <div className={styles.callout}>
        <Info size={18} aria-hidden="true" />
        <div><strong>Layout is responsive</strong><p>Section spacing and columns adapt automatically on tablet and mobile.</p></div>
      </div>
    </>
  );
}

function SiteSettingsEditor({ document, schoolName, onSettings, onCanvasBackground, onUploadLogo, uploading }) {
  const settings = document.settings || {};
  const logoInputRef = useRef(null);
  return (
    <>
      <div className={styles.schoolCard}>
        <span className={styles.schoolCardMark} aria-hidden="true">{String(schoolName || "S").slice(0, 1)}</span>
        <div><strong>{schoolName}</strong><small>School website</small></div>
      </div>
      <Field label="Tagline" hint="Shown next to the school name in the header.">
        <TextInput value={settings.tagline} onChange={(value) => onSettings({ tagline: value }, "tagline")} maxLength={240} />
      </Field>
      <div className={styles.imageField}>
        <div className={styles.imagePreview}>
          {settings.logoUrl ? <img src={settings.logoUrl} alt="" /> : <span><School size={20} aria-hidden="true" /></span>}
        </div>
        <div className={styles.imageControls}>
          <strong>School logo</strong>
          <TextInput value={settings.logoUrl} onChange={(value) => onSettings({ logoUrl: value }, "logo")} placeholder="https://…" maxLength={2000} />
          <div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                onUploadLogo(file);
              }}
            />
            <button type="button" className="btn ghost sm" onClick={() => logoInputRef.current?.click()} disabled={uploading}>
              <UploadCloud size={14} /> {uploading ? "Uploading…" : "Upload logo"}
            </button>
          </div>
        </div>
      </div>
      <ColorField label="Brand accent" value={settings.accentColor || DEFAULT_SITE_ACCENT} onChange={(value) => onSettings({ accentColor: value }, "accent")} presets={[DEFAULT_SITE_ACCENT, "#104863", "#0e7490", "#7c3aed", "#b45309", "#be123c"]} />
      <ColorField label="Page background" value={document.canvasBackground || DEFAULT_WEBSITE_BACKGROUND} onChange={onCanvasBackground} presets={WEBSITE_BACKGROUND_PRESETS} />
      <div className={styles.fieldHeading}>Contact details</div>
      <Field label="Email"><TextInput type="email" value={settings.contactEmail} onChange={(value) => onSettings({ contactEmail: value }, "email")} placeholder="admissions@school.edu" maxLength={254} /></Field>
      <Field label="Phone"><TextInput value={settings.contactPhone} onChange={(value) => onSettings({ contactPhone: value }, "phone")} placeholder="+91 98765 43210" maxLength={40} /></Field>
      <Field label="Address"><TextArea value={settings.contactAddress} rows={2} onChange={(value) => onSettings({ contactAddress: value }, "address")} maxLength={240} /></Field>
      <Field label="Footer note"><TextInput value={settings.footerNote} onChange={(value) => onSettings({ footerNote: value }, "footer")} maxLength={240} /></Field>
      <div className={styles.callout}>
        <Settings2 size={18} aria-hidden="true" />
        <div><strong>Saved with the draft</strong><p>Publishing copies this draft to the live website. Your current published site is untouched until then.</p></div>
      </div>
    </>
  );
}

function Repeater({ label, items = [], onChange, renderItem, renderFooter, createItem }) {
  const list = Array.isArray(items) ? items : [];
  const updateAt = (index, patch) => onChange(list.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  return (
    <div className={styles.repeater}>
      <div className={styles.repeaterHeader}><span>{label}</span><span>{list.length}</span></div>
      {list.map((item, index) => (
        <div className={styles.repeaterItem} key={item.id || index}>
          <div className={styles.repeaterBody}>
            {renderItem(item, (patch) => updateAt(index, patch), index)}
            {renderFooter ? renderFooter(item, (patch) => updateAt(index, patch), index) : null}
          </div>
          <button type="button" className={styles.removeItem} title={`Remove ${label} item`} aria-label={`Remove ${label} item`} onClick={() => onChange(list.filter((_, itemIndex) => itemIndex !== index))}>
            <Trash2 size={13} />
          </button>
        </div>
      ))}
      <button type="button" className={styles.addItem} onClick={() => onChange([...list, createItem()])}>
        <Plus size={14} /> Add {label.toLowerCase().replace(/s$/, "")}
      </button>
    </div>
  );
}

function Segmented({ value, options, onChange }) {
  return (
    <div className={styles.segmented} role="group">
      {options.map((option) => {
        const Icon = option.icon;
        return (
          <button key={option.value} type="button" className={value === option.value ? styles.segmentedActive : ""} aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
            {Icon ? <Icon size={14} aria-hidden="true" /> : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;
  return (
    <div className={styles.pagination}>
      <button type="button" className="btn ghost sm" disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft size={14} /> Previous</button>
      <span>Page {page} of {pages}</span>
      <button type="button" className="btn ghost sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next <ChevronRight size={14} /></button>
    </div>
  );
}

function QueryDialog({ query, onClose, onSave, onError }) {
  const [response, setResponse] = useState(query.response_body || "");
  const [busy, setBusy] = useState(false);

  async function submit(status) {
    if (status === "responded" && !response.trim()) return;
    setBusy(true);
    try {
      await onSave(status, response);
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="query-dialog-title">
        <header>
          <div><h2 id="query-dialog-title">Respond to {query.name}</h2><p>{query.email} · {formatDateTime(query.created_at)}</p></div>
          <button type="button" className={styles.iconButton} onClick={onClose} aria-label="Close query"><X size={16} /></button>
        </header>
        <div className={styles.modalBody}>
          <div className={styles.queryMessage}><strong>Message</strong><p>{query.message}</p></div>
          <Field label="Your response" hint="This is stored with the query record for your team.">
            <TextArea value={response} rows={5} onChange={setResponse} placeholder="Write a reply for the family…" maxLength={5000} />
          </Field>
        </div>
        <footer>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn ghost" onClick={() => submit("resolved")} disabled={busy}><CircleCheck size={15} /> Mark resolved</button>
          <button type="button" className="btn primary" onClick={() => submit("responded")} disabled={busy || !response.trim()}><Send size={15} /> Save response</button>
        </footer>
      </section>
    </div>
  );
}

function TestimonialPreview({ item, onClose }) {
  return (
    <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`${styles.modal} ${styles.testimonialModal}`} role="dialog" aria-modal="true" aria-labelledby="testimonial-preview-title">
        <header>
          <div><h2 id="testimonial-preview-title">Testimonial preview</h2><p>This is how the story appears in the testimonial section.</p></div>
          <button type="button" className={styles.iconButton} onClick={onClose} aria-label="Close testimonial preview"><X size={16} /></button>
        </header>
        <div className={styles.modalBody}>
          <blockquote className={styles.previewQuote}>
            <MessageSquareQuote size={26} aria-hidden="true" />
            <p>{item.quote}</p>
            <footer><span className={styles.testimonialAvatar}>{String(item.name || "F").slice(0, 1)}</span><span><strong>{item.name}</strong><small>{item.role}</small></span></footer>
          </blockquote>
        </div>
        <footer><button type="button" className="btn primary" onClick={onClose}>Close preview</button></footer>
      </section>
    </div>
  );
}

function RichTextDialog({ title, initialHtml, onClose, onSave, onUploadImage }) {
  const editorRef = useRef(null);
  const imageRef = useRef(null);
  const savedRangeRef = useRef(null);

  useEffect(() => {
    if (editorRef.current) editorRef.current.innerHTML = sanitizeRichText(initialHtml || "", { allowAlignment: true });
  }, [initialHtml]);

  function saveSelection() {
    const selection = window.getSelection();
    if (!editorRef.current || !selection?.rangeCount || !editorRef.current.contains(selection.anchorNode)) return;
    savedRangeRef.current = selection.getRangeAt(0).cloneRange();
  }

  function format(command, value) {
    const editor = editorRef.current;
    editor?.focus();
    const selection = window.getSelection();
    if (editor && selection && savedRangeRef.current) {
      selection.removeAllRanges();
      selection.addRange(savedRangeRef.current);
    }
    document.execCommand(command, false, value || null);
    saveSelection();
  }

  return (
    <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`${styles.modal} ${styles.richModal}`} role="dialog" aria-modal="true" aria-labelledby="rich-text-title">
        <header>
          <div><h2 id="rich-text-title">{title}</h2><p>Format the copy; saved HTML is sanitized before it is stored.</p></div>
          <button type="button" className={styles.iconButton} onClick={onClose} aria-label="Close editor"><X size={16} /></button>
        </header>
        <div className={styles.richToolbar} aria-label="Text formatting">
          <button type="button" title="Bold" aria-label="Bold" onMouseDown={(event) => event.preventDefault()} onClick={() => format("bold")}><Bold size={15} /></button>
          <button type="button" title="Italic" aria-label="Italic" onMouseDown={(event) => event.preventDefault()} onClick={() => format("italic")}><Italic size={15} /></button>
          <button type="button" title="Bulleted list" aria-label="Bulleted list" onMouseDown={(event) => event.preventDefault()} onClick={() => format("insertUnorderedList")}><List size={15} /></button>
          <button type="button" title="Numbered list" aria-label="Numbered list" onMouseDown={(event) => event.preventDefault()} onClick={() => format("insertOrderedList")}><ListOrdered size={15} /></button>
          <button type="button" title="Align left" aria-label="Align left" onMouseDown={(event) => event.preventDefault()} onClick={() => format("justifyLeft")}><AlignLeft size={15} /></button>
          <button type="button" title="Align center" aria-label="Align center" onMouseDown={(event) => event.preventDefault()} onClick={() => format("justifyCenter")}><AlignCenter size={15} /></button>
          <button type="button" title="Align right" aria-label="Align right" onMouseDown={(event) => event.preventDefault()} onClick={() => format("justifyRight")}><AlignRight size={15} /></button>
          <input ref={imageRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            try {
              const url = await onUploadImage(file);
              format("insertImage", url);
            } catch (error) {
              toast(apiErrorMessage(error));
            }
          }} />
          <button type="button" title="Insert image" aria-label="Insert image" onMouseDown={(event) => event.preventDefault()} onClick={() => imageRef.current?.click()}><ImageIcon size={15} /></button>
        </div>
        <div
          ref={editorRef}
          className={styles.richEditor}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Rich text editor"
          onKeyUp={saveSelection}
          onMouseUp={saveSelection}
        />
        <footer>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn primary" onClick={() => onSave(sanitizeRichText(editorRef.current?.innerHTML || "", { allowAlignment: true }))}>Save content</button>
        </footer>
      </section>
    </div>
  );
}

function formatDateTime(value) {
  if (!value) return "Just now";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function elementById(id) {
  if (!id || typeof document === "undefined") return null;
  return document.getElementById(id) || document.getElementById(`builder-${id}`);
}
