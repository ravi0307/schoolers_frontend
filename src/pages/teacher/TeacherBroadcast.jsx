import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, FileText, Megaphone, Paperclip, Send, UploadCloud, X } from "lucide-react";
import TeacherShell from "../../components/layout/TeacherShell";
import { useTeacherContext } from "../../context/TeacherContext";
import { useAuth } from "../../context/AuthContext";
import { useApi } from "../../hooks/useApi";
import * as communicationApi from "../../api/communication";
import * as academicsApi from "../../api/academics";
import { useToast } from "../../context/ToastContext";
import { ConfirmDialog, ErrorBanner, Spinner } from "../../components/ui/Primitives";
import PageHeader from "../../components/ui/PageHeader";
import SideDrawer from "../../components/ui/SideDrawer";
import Select from "../../components/ui/Select";
import { apiErrorMessage } from "../../api/client";
import { asArray, classLabel } from "../../utils/teacherPortal";
import { isOwnBroadcast } from "../../utils/broadcastAuthor";
import styles from "./TeacherBroadcast.module.css";

const CATEGORIES = [
  ["general", "General"], ["academic", "Academic"], ["events", "Events"],
  ["holidays", "Holidays"], ["transport", "Transport"], ["administration", "Administration"],
];
const PRIORITIES = [["normal", "Normal"], ["important", "Important"], ["urgent", "Urgent"]];
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
]);
const ALLOWED_RICH_TEXT_TAGS = new Set(["B", "STRONG", "I", "EM", "U", "S", "UL", "OL", "LI", "BR", "P", "FONT", "IMG"]);
const FONT_SIZE_OPTIONS = [
  { value: "1", label: "Small" }, { value: "3", label: "Normal" },
  { value: "5", label: "Large" }, { value: "7", label: "Huge" },
];

function sanitizeRichText(value) {
  if (typeof document === "undefined") return value || "";
  const container = document.createElement("div");
  container.innerHTML = value || "";
  container.querySelectorAll("*").forEach((element) => {
    if (!ALLOWED_RICH_TEXT_TAGS.has(element.tagName)) {
      element.replaceWith(...Array.from(element.childNodes));
      return;
    }
    if (element.tagName === "IMG") {
      const source = element.getAttribute("src") || "";
      if (!/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(source)) {
        element.remove();
        return;
      }
      element.setAttribute("alt", (element.getAttribute("alt") || "Uploaded image").slice(0, 120));
      Array.from(element.attributes).forEach((attribute) => {
        if (!["src", "alt"].includes(attribute.name)) element.removeAttribute(attribute.name);
      });
    } else if (element.tagName === "FONT") {
      Array.from(element.attributes).forEach((attribute) => {
        if (attribute.name === "color") {
          const color = attribute.value.trim();
          if (!/^#[0-9a-f]{3,8}$/i.test(color) && !/^(rgb|rgba|hsl|hsla)\(/i.test(color)) element.removeAttribute(attribute.name);
        } else if (attribute.name === "size") {
          if (!/^[1-7]$/.test(attribute.value)) element.removeAttribute(attribute.name);
        } else element.removeAttribute(attribute.name);
      });
    } else {
      Array.from(element.attributes).forEach((attribute) => element.removeAttribute(attribute.name));
    }
  });
  return container.innerHTML.trim();
}

function emptyForm(canSchoolBroadcast) {
  return {
    title: "",
    message: "",
    category: "general",
    priority: "normal",
    scope: canSchoolBroadcast ? "school" : "class",
    class_id: "",
  };
}

function formatBytes(size) {
  if (!Number.isFinite(Number(size))) return "";
  return Number(size) < 1024 * 1024
    ? `${Math.max(1, Math.round(Number(size) / 1024))} KB`
    : `${(Number(size) / (1024 * 1024)).toFixed(1)} MB`;
}

function plainMessage(value) {
  if (typeof document === "undefined") return String(value || "").replace(/<[^>]*>/g, " ");
  const element = document.createElement("div");
  element.innerHTML = value || "";
  return element.textContent || "";
}

function RichTextEditor({ value, onChange }) {
  const editorRef = useRef(null);
  const imageInputRef = useRef(null);
  const savedSelectionRef = useRef(null);
  const sanitizedValue = sanitizeRichText(value);
  const [activeFormats, setActiveFormats] = useState({});

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== sanitizedValue) editorRef.current.innerHTML = sanitizedValue;
  }, [sanitizedValue]);

  useEffect(() => {
    const update = () => {
      const selection = window.getSelection();
      if (!editorRef.current || !selection?.anchorNode || !editorRef.current.contains(selection.anchorNode)) return;
      setActiveFormats({
        bold: document.queryCommandState("bold"), italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"), unorderedList: document.queryCommandState("insertUnorderedList"),
        orderedList: document.queryCommandState("insertOrderedList"),
      });
    };
    document.addEventListener("selectionchange", update);
    return () => document.removeEventListener("selectionchange", update);
  }, []);

  function format(command, value = null) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    onChange(sanitizeRichText(editorRef.current?.innerHTML || ""));
  }

  function saveSelection() {
    const selection = window.getSelection();
    if (editorRef.current && selection?.rangeCount && editorRef.current.contains(selection.anchorNode)) {
      savedSelectionRef.current = selection.getRangeAt(0).cloneRange();
    }
  }

  function insertImage(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > MAX_FILE_BYTES) {
      window.alert("Choose an image smaller than 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const editor = editorRef.current;
      if (!editor || typeof reader.result !== "string") return;
      editor.focus();
      const selection = window.getSelection();
      const range = savedSelectionRef.current || document.createRange();
      if (!savedSelectionRef.current) { range.selectNodeContents(editor); range.collapse(false); }
      selection.removeAllRanges();
      selection.addRange(range);
      document.execCommand("insertImage", false, reader.result);
      const image = editor.querySelector(`img[src="${CSS.escape(reader.result)}"]`);
      if (image) image.setAttribute("alt", file.name);
      onChange(sanitizeRichText(editor.innerHTML));
      savedSelectionRef.current = null;
    };
    reader.readAsDataURL(file);
  }

  const tool = (command) => ({
    background: activeFormats[command] ? "#dff5f7" : "transparent",
    color: activeFormats[command] ? "#005f6b" : "#183650",
    borderColor: activeFormats[command] ? "#7fcbd2" : "#d3e2eb",
  });

  return (
    <div className={styles.editor}>
      <div className={styles.editorToolbar}>
        <button className={styles.editorTool} style={tool("bold")} type="button" aria-label="Bold" aria-pressed={!!activeFormats.bold} onMouseDown={(event) => event.preventDefault()} onClick={() => format("bold")}><b>B</b></button>
        <button className={styles.editorTool} style={tool("italic")} type="button" aria-label="Italic" aria-pressed={!!activeFormats.italic} onMouseDown={(event) => event.preventDefault()} onClick={() => format("italic")}><i>I</i></button>
        <button className={styles.editorTool} style={tool("underline")} type="button" aria-label="Underline" aria-pressed={!!activeFormats.underline} onMouseDown={(event) => event.preventDefault()} onClick={() => format("underline")}><u>U</u></button>
        <button className={styles.editorTool} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => format("insertUnorderedList")}>• List</button>
        <button className={styles.editorTool} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => format("insertOrderedList")}>1. List</button>
        <label className={styles.editorColor}>Color<input type="color" defaultValue="#0B2338" aria-label="Text color" onChange={(event) => format("foreColor", event.target.value)} /></label>
        <Select aria-label="Font size" defaultValue="3" className={styles.editorFontSize} onMouseDown={(event) => event.stopPropagation()} onChange={(event) => format("fontSize", event.target.value)}>
          {FONT_SIZE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </Select>
        <button className={styles.editorTool} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => imageInputRef.current?.click()}>Insert image</button>
        <button className={styles.editorTool} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => format("removeFormat")}>Clear format</button>
        <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={insertImage} hidden />
      </div>
      <div
        ref={editorRef}
        className={styles.editorContent}
        contentEditable
        role="textbox"
        aria-label="Broadcast message"
        aria-multiline="true"
        suppressContentEditableWarning
        onInput={() => onChange(sanitizeRichText(editorRef.current?.innerHTML || ""))}
        onPaste={(event) => { event.preventDefault(); document.execCommand("insertText", false, event.clipboardData.getData("text/plain")); }}
        onKeyUp={saveSelection}
        onMouseUp={saveSelection}
      />
    </div>
  );
}

export default function TeacherBroadcast() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const draftId = searchParams.get("edit");
  const fileInputRef = useRef(null);
  const toast = useToast();
  const { user } = useAuth();
  const { classIds, hasPermission } = useTeacherContext();
  const canSchoolBroadcast = hasPermission("school_broadcast");
  const { data: broadcasts, loading: broadcastsLoading, error: broadcastsError } = useApi(
    () => communicationApi.listBroadcasts(), []
  );
  const { data: allClasses, loading: classesLoading, error: classesError } = useApi(
    () => academicsApi.listClasses(), []
  );

  const classes = useMemo(
    () => asArray(allClasses).filter((item) => classIds.some((id) => String(id) === String(item.class_id ?? item.id))),
    [allClasses, classIds]
  );
  const [form, setForm] = useState(() => emptyForm(canSchoolBroadcast));
  const [attachments, setAttachments] = useState([]);
  const [files, setFiles] = useState([]);
  const [formOpen, setFormOpen] = useState(true);
  const [savedDraftId, setSavedDraftId] = useState(null);
  const [loadedDraft, setLoadedDraft] = useState(false);
  const [loadingDraft, setLoadingDraft] = useState(Boolean(draftId));
  const [previewOpen, setPreviewOpen] = useState(false);
  const [publishPrompt, setPublishPrompt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [validation, setValidation] = useState("");

  useEffect(() => {
    if (!draftId) {
      setLoadingDraft(false);
      return;
    }
    if (broadcastsLoading) return;
    const draft = asArray(broadcasts).find((item) => String(item.broadcast_id) === String(draftId));
    if (!draft || !isOwnBroadcast(draft, user) || draft.publication_status !== "draft") {
      setValidation("This draft is unavailable or cannot be edited with your account.");
      setLoadingDraft(false);
      return;
    }
    setForm({
      title: draft.title || "",
      message: sanitizeRichText(draft.message),
      category: draft.category || "general",
      priority: draft.priority || "normal",
      scope: draft.scope || "class",
      class_id: draft.class_id == null ? "" : String(draft.class_id),
    });
    setAttachments(asArray(draft.attachments));
    setSavedDraftId(draft.broadcast_id);
    setLoadedDraft(true);
    setLoadingDraft(false);
  }, [broadcasts, broadcastsLoading, draftId, user]);

  function updateForm(key, value) {
    setValidation("");
    setForm((current) => ({ ...current, [key]: value }));
  }

  function validate() {
    if (!form.title.trim()) return "Enter an announcement title.";
    if (form.title.trim().length > 200) return "The title must be 200 characters or fewer.";
    if (!plainMessage(form.message).trim()) return "Enter a message for your audience.";
    if (form.scope === "class" && !classes.some((item) => String(item.class_id ?? item.id) === String(form.class_id))) {
      return "Choose a class that you are assigned to.";
    }
    if (form.scope === "school" && !canSchoolBroadcast) return "You need school broadcast permission to use this audience.";
    return "";
  }

  function chooseFiles(event) {
    const chosen = Array.from(event.target.files || []);
    event.target.value = "";
    const invalid = chosen.find((file) => !ACCEPTED_TYPES.has(file.type) || file.size > MAX_FILE_BYTES);
    if (invalid) {
      setValidation(!ACCEPTED_TYPES.has(invalid.type)
        ? "Use a PDF, DOC, DOCX, JPG or PNG attachment."
        : `${invalid.name} is larger than the 5 MB upload limit.`);
      return;
    }
    setValidation("");
    setFiles((current) => [...current, ...chosen]);
  }

  async function createDraftIfNeeded() {
    if (savedDraftId) return savedDraftId;
    const created = await communicationApi.createBroadcast({
      scope: form.scope,
      class_id: form.scope === "class" ? Number(form.class_id) : null,
      message: sanitizeRichText(form.message),
      title: form.title.trim(),
      description: sanitizeRichText(form.message),
      category: form.category,
      priority: form.priority,
      publication_status: "draft",
    });
    setSavedDraftId(created.broadcast_id);
    return created.broadcast_id;
  }

  async function uploadPendingFiles(broadcastId) {
    if (!files.length) return [];
    const uploaded = [];
    for (const file of [...files]) {
      const attachment = await communicationApi.uploadBroadcastAttachment(broadcastId, file);
      uploaded.push(attachment);
      setAttachments((current) => [...current, attachment]);
      setFiles((current) => current.filter((candidate) => candidate !== file));
    }
    return uploaded;
  }

  async function saveDraft() {
    const message = validate();
    if (message) {
      setValidation(message);
      return;
    }
    setBusy(true);
    try {
      const id = await createDraftIfNeeded();
      if (savedDraftId) {
        await communicationApi.updateBroadcast(id, {
          title: form.title.trim(), message: sanitizeRichText(form.message), description: sanitizeRichText(form.message),
          category: form.category, priority: form.priority,
        });
      }
      await uploadPendingFiles(id);
      setLoadedDraft(true);
      toast("Draft saved");
    } catch (error) {
      toast(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    const message = validate();
    if (message) {
      setValidation(message);
      setPublishPrompt(false);
      return;
    }
    setBusy(true);
    try {
      let id = savedDraftId;
      if (!id && !files.length) {
        await communicationApi.createBroadcast({
          scope: form.scope,
          class_id: form.scope === "class" ? Number(form.class_id) : null,
          message: sanitizeRichText(form.message),
          title: form.title.trim(),
          description: sanitizeRichText(form.message),
          category: form.category,
          priority: form.priority,
          publication_status: "published",
        });
      } else {
        id = id || await createDraftIfNeeded();
        if (loadedDraft || savedDraftId) {
          await communicationApi.updateBroadcast(id, {
            title: form.title.trim(), message: sanitizeRichText(form.message), description: sanitizeRichText(form.message),
            category: form.category, priority: form.priority,
          });
        }
        await uploadPendingFiles(id);
        await communicationApi.updateBroadcast(id, { publication_status: "published" });
      }
      setPublishPrompt(false);
      toast("Broadcast published");
      navigate("/teacher/broadcasts?tab=sent");
    } catch (error) {
      setPublishPrompt(false);
      toast(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const audienceLabel = form.scope === "class"
    ? classLabel(form.class_id, classes)
    : "Entire school (authorized audience)";
  const categoryLabel = CATEGORIES.find(([value]) => value === form.category)?.[1] || "General";
  const priorityLabel = PRIORITIES.find(([value]) => value === form.priority)?.[1] || "Normal";
  const plainText = plainMessage(form.message).trim();
  const wordCount = plainText ? plainText.split(/\s+/).length : 0;

  return (
    <TeacherShell>
      <div className={styles.composePage}>
        <PageHeader
          title={loadedDraft ? "Continue Draft" : "Create Broadcast"}
          subtitle="Send an announcement to an audience you are authorized to reach."
          icon={<Megaphone size={24} aria-hidden="true" />}
          action={!formOpen && (
            <button className="btn primary" type="button" onClick={() => setFormOpen(true)}>
              <Send size={16} aria-hidden="true" /> New Broadcast
            </button>
          )}
        />
        {formOpen && (
          <form className={styles.composeForm} onSubmit={(event) => { event.preventDefault(); saveDraft(); }} aria-busy={busy}>
            <ErrorBanner message={broadcastsError || classesError} />
            {loadingDraft && <div className={styles.composeLoading}><Spinner /></div>}
            <div className={styles.composeGrid}>
              <div className={styles.formColumn}>
              <section className={styles.formSection}>
                <header className={styles.sectionHeading}>
                  <span className={styles.sectionNumber}>1</span>
                  <div><h2>Announcement details</h2><p>Choose a clear title and share the important information.</p></div>
                </header>
                <label className={styles.field}>
                  <span>Announcement title <b aria-hidden="true">*</b></span>
                  <input maxLength={200} value={form.title} onChange={(event) => updateForm("title", event.target.value)} placeholder="e.g. Unit test schedule update" required />
                  <small>{form.title.length}/200 characters</small>
                </label>
                <div className={styles.fieldGrid}>
                  <label className={styles.field}>
                    <span>Category</span>
                    <select value={form.category} onChange={(event) => updateForm("category", event.target.value)}>
                      {CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <label className={styles.field}>
                    <span>Priority</span>
                    <select value={form.priority} onChange={(event) => updateForm("priority", event.target.value)}>
                      {PRIORITIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                </div>
                <label className={styles.field}>
                  <span>Message <b aria-hidden="true">*</b></span>
                  <RichTextEditor value={form.message} onChange={(value) => updateForm("message", value)} />
                  <small>{wordCount} {wordCount === 1 ? "word" : "words"}</small>
                </label>
              </section>

              <section className={styles.formSection}>
                <header className={styles.sectionHeading}>
                  <span className={styles.sectionNumber}>2</span>
                  <div><h2>Audience</h2><p>Recipients are limited to your current teacher permissions.</p></div>
                </header>
                <div className={styles.audienceChoices} role="radiogroup" aria-label="Broadcast audience">
                  <label className={`${styles.audienceChoice} ${form.scope === "class" ? styles.selected : ""}`}>
                    <input type="radio" name="scope" value="class" checked={form.scope === "class"} onChange={() => updateForm("scope", "class")} />
                    <span><strong>Selected class</strong><small>Classes in your teaching assignments</small></span>
                  </label>
                  {canSchoolBroadcast && (
                    <label className={`${styles.audienceChoice} ${form.scope === "school" ? styles.selected : ""}`}>
                      <input type="radio" name="scope" value="school" checked={form.scope === "school"} onChange={() => updateForm("scope", "school")} />
                      <span><strong>Entire school</strong><small>Available with school broadcast permission</small></span>
                    </label>
                  )}
                </div>
                {form.scope === "class" && (
                  <label className={styles.field}>
                    <span>Class <b aria-hidden="true">*</b></span>
                    <select value={form.class_id} onChange={(event) => updateForm("class_id", event.target.value)} required>
                      <option value="">Choose a class</option>
                      {classesLoading ? <option value="">Loading assigned classes…</option> : classes.map((item) => {
                        const id = item.class_id ?? item.id;
                        return <option key={id} value={id}>{item.name || item.class_name || `Class #${id}`}</option>;
                      })}
                    </select>
                  </label>
                )}
                <div className={styles.audienceSummary}>
                  <span className={styles.audienceSummaryIcon}><Megaphone size={18} aria-hidden="true" /></span>
                  <span><small>Audience preview</small><strong>{audienceLabel}</strong></span>
                  <span className={styles.recipientNote}>Recipient count is not available for this audience.</span>
                </div>
              </section>

              <section className={styles.formSection}>
                <header className={styles.sectionHeading}>
                  <span className={styles.sectionNumber}>3</span>
                  <div><h2>Attachments <span>(optional)</span></h2><p>PDF, DOC, DOCX, JPG or PNG · up to 5 MB each.</p></div>
                </header>
                <button className={styles.uploadArea} type="button" onClick={() => fileInputRef.current?.click()}>
                  <UploadCloud size={25} aria-hidden="true" />
                  <strong>Choose files to attach</strong>
                  <span>Attachments are uploaded securely to this draft.</span>
                </button>
                <input ref={fileInputRef} className={styles.hiddenInput} type="file" multiple accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" onChange={chooseFiles} />
                {(files.length > 0 || attachments.length > 0) && (
                  <div className={styles.attachmentList}>
                    {attachments.map((file) => (
                      <div className={styles.attachmentItem} key={`saved-${file.attachment_id}`}>
                        <FileText size={18} aria-hidden="true" /><span>{file.original_name}</span><small>{formatBytes(file.size_bytes)}</small>
                      </div>
                    ))}
                    {files.map((file, index) => (
                      <div className={styles.attachmentItem} key={`new-${file.name}-${file.lastModified}`}>
                        <Paperclip size={18} aria-hidden="true" /><span>{file.name}</span><small>{formatBytes(file.size)}</small>
                        <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}><X size={15} /></button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {validation && <div className={styles.validation} role="alert"><AlertCircle size={17} />{validation}</div>}
              <div className={styles.composeActions}>
                <button className="btn secondary" type="button" onClick={() => setPreviewOpen(true)} disabled={busy}>Preview</button>
                <button className="btn secondary" type="submit" disabled={busy}>{busy ? "Saving…" : "Save Draft"}</button>
                <button className="btn primary" type="button" disabled={busy} onClick={() => { const error = validate(); if (error) setValidation(error); else setPublishPrompt(true); }}>
                  <Send size={16} aria-hidden="true" /> Publish / Send
                </button>
              </div>
              </div>
              <aside className={styles.previewCard}>
              <header><h2>Message preview</h2><p>Shown as a school announcement</p></header>
              <div className={styles.previewAnnouncement}>
                <span className={styles.previewIcon}><Megaphone size={21} aria-hidden="true" /></span>
                <div className={styles.previewTitleBlock}>
                  <strong>{form.title || "Your announcement title"}</strong>
                  <div className={styles.previewTags}><span>{categoryLabel}</span><span data-priority={form.priority}>{priorityLabel}</span></div>
                </div>
                <p dangerouslySetInnerHTML={{ __html: sanitizeRichText(form.message) || "Your message preview will appear here as you write." }} />
                <div className={styles.previewAudience}><span>Audience</span><strong>{audienceLabel}</strong></div>
                {(files.length + attachments.length) > 0 && <div className={styles.previewFiles}><Paperclip size={15} /> {files.length + attachments.length} attachment{files.length + attachments.length === 1 ? "" : "s"}</div>}
              </div>
              <div className={styles.permissionNote}>Your sender name is attached by the server. Only your authorized class or school audience can be selected.</div>
              </aside>
            </div>
          </form>
        )}
      </div>

      {previewOpen && (
        <SideDrawer title="Announcement preview" subtitle={audienceLabel} icon={<Megaphone size={19} />} onClose={() => setPreviewOpen(false)}>
          <div className={styles.drawerPreview}>
            <div className={styles.previewTags}><span>{categoryLabel}</span><span data-priority={form.priority}>{priorityLabel}</span></div>
            <h3>{form.title || "Your announcement title"}</h3>
            <p dangerouslySetInnerHTML={{ __html: sanitizeRichText(form.message) || "Your message will appear here." }} />
            {(files.length > 0 || attachments.length > 0) && (
              <div className={styles.drawerAttachments}>
                {[...attachments.map((file) => file.original_name), ...files.map((file) => file.name)].map((name) => <span key={name}><Paperclip size={15} />{name}</span>)}
              </div>
            )}
          </div>
        </SideDrawer>
      )}

      <ConfirmDialog
        open={publishPrompt}
        title="Publish this broadcast?"
        message={`This will publish “${form.title.trim()}” to ${audienceLabel}. The sender identity is taken from your signed-in account.`}
        confirmLabel={busy ? "Publishing…" : "Publish broadcast"}
        destructive={false}
        onCancel={() => !busy && setPublishPrompt(false)}
        onConfirm={publish}
      />
    </TeacherShell>
  );
}
