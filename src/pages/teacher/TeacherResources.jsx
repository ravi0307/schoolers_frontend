import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowDownToLine, BookOpen, Check, ChevronRight, Eye, FileImage, FileText, FileUp, Filter, Folder, Grid2X2, Image, List, LoaderCircle, Search, Share2, Trash2, UploadCloud, X } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import { Empty, ErrorBanner, Spinner } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import { useTeacherContext } from "../../context/TeacherContext";
import * as resourcesApi from "../../api/resources";
import * as academicsApi from "../../api/academics";
import { apiErrorMessage } from "../../api/client";
import styles from "./TeacherResources.module.css";

const CATEGORIES = ["Study Notes", "Worksheet", "Assignment", "Presentation", "Document", "Reference Material", "Other"];
const ACCEPT = ".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png";
const MAX_BYTES = 5 * 1024 * 1024;
const dateText = (value) => value ? new Date(value).toLocaleDateString() : "—";
const sizeText = (value) => Number(value) >= 1048576 ? (Number(value) / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round((Number(value) || 0) / 1024)) + " KB";
const labelCase = (value) => value ? value.charAt(0).toUpperCase() + value.slice(1) : "—";

function TypeIcon({ type }) {
  if (type && type.startsWith("image/")) return <FileImage aria-hidden="true" />;
  if (type && type.includes("presentation")) return <FileUp aria-hidden="true" />;
  return <FileText aria-hidden="true" />;
}

function ResourceDrawer({ resource, onClose, onChanged }) {
  const { user } = useAuth();
  const [preview, setPreview] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ title: resource.title || "", description: resource.description || "", category: resource.category || CATEGORIES[0] });
  const canManage = Number(resource.uploader_user_id) === Number(user && (user.id || user.user_id));

  useEffect(() => {
    let active = true;
    let objectUrl;
    resourcesApi.resourceFile(resource.resource_id).then(({ blob }) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setPreview(objectUrl);
      setLoading(false);
    }).catch((err) => {
      if (active) { setError(apiErrorMessage(err)); setLoading(false); }
    });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [resource.resource_id]);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await resourcesApi.updateResource(resource.resource_id, form);
      setEditing(false);
      onChanged();
    } catch (err) { setError(apiErrorMessage(err)); }
    finally { setSaving(false); }
  }

  async function remove() {
    if (!window.confirm("Delete “" + resource.title + "”?")) return;
    setSaving(true);
    try { await resourcesApi.deleteResource(resource.resource_id); onChanged(); onClose(); }
    catch (err) { setError(apiErrorMessage(err)); }
    finally { setSaving(false); }
  }

  return (
    <div className={styles.overlay} role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className={styles.drawer} role="dialog" aria-modal="true" aria-labelledby="resource-details-title">
        <header className={styles.drawerHead}><div><span className={styles.drawerGlyph}><Folder /></span><h2 id="resource-details-title">Resource Details</h2></div><button className={styles.iconButton} type="button" onClick={onClose} aria-label="Close details"><X /></button></header>
        <div className={styles.drawerBody}>
          <div className={styles.identity}><span className={styles.fileGlyph}><TypeIcon type={resource.content_type} /></span><span><b>{resource.title}</b><small>{resource.original_filename} · {sizeText(resource.file_size)}</small></span><em>{labelCase(resource.visibility)}</em></div>
          <div className={styles.preview}>
            {loading ? <Spinner label="Loading preview…" /> : error ? <ErrorBanner message={error} /> :
              resource.content_type === "application/pdf" ? <iframe title={resource.title + " preview"} src={preview} /> :
              resource.content_type && resource.content_type.startsWith("image/") ? <img src={preview} alt={resource.title} /> :
              <div><FileText /><span>Preview is unavailable for this file type.</span></div>}
          </div>
          {editing ? <form className={styles.editForm} onSubmit={save}>
            <label>Title<input value={form.title} maxLength={150} onChange={(e) => setForm(Object.assign({}, form, { title: e.target.value }))} required /></label>
            <label>Category<select value={form.category} onChange={(e) => setForm(Object.assign({}, form, { category: e.target.value }))}>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label>Description<textarea value={form.description} maxLength={500} onChange={(e) => setForm(Object.assign({}, form, { description: e.target.value }))} /></label>
            <button className={styles.primaryButton} disabled={saving}>{saving ? "Saving…" : "Save Details"}</button>
          </form> : <dl className={styles.details}>
            <div><dt>Description</dt><dd>{resource.description || "No description provided."}</dd></div>
            <div><dt>Category</dt><dd>{resource.category}</dd></div>
            <div><dt>Subject</dt><dd>{resource.subject_name || resource.subject || "—"}</dd></div>
            <div><dt>Class</dt><dd>{resource.class_name || resource.class_id || "—"}</dd></div>
            <div><dt>Academic Year</dt><dd>{resource.academic_year_name || resource.academic_year_id || "—"}</dd></div>
            <div><dt>Uploaded</dt><dd>{dateText(resource.created_at)}</dd></div>
          </dl>}
          {error && !loading && <ErrorBanner message={error} />}
        </div>
        <footer className={styles.drawerActions}>
          <button className={styles.primaryButton} type="button" onClick={() => resourcesApi.downloadResource(resource).catch((err) => setError(apiErrorMessage(err)))}><ArrowDownToLine /> Download</button>
          {canManage && !editing && <button className={styles.secondaryButton} type="button" onClick={() => setEditing(true)}>Edit Details</button>}
          {canManage && <button className={styles.dangerButton} disabled={saving} type="button" onClick={remove}><Trash2 /> Delete</button>}
        </footer>
      </aside>
    </div>
  );
}

export default function TeacherResources({ view = "dashboard" }) {
  const navigate = useNavigate();
  const { classIds } = useTeacherContext();
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [page, setPage] = useState(1);
  const [layout, setLayout] = useState("grid");
  const [selected, setSelected] = useState(null);
  const params = useMemo(() => Object.assign({ page, page_size: 12 },
    search.trim() ? { q: search.trim() } : {}, category ? { category } : {},
    classId ? { class_id: Number(classId) } : {}, subjectId ? { subject_id: Number(subjectId) } : {},
    academicYearId ? { academic_year_id: Number(academicYearId) } : {},
    view === "uploads" ? { mine: true } : {}), [page, search, category, classId, subjectId, academicYearId, view]);
  const { data, loading, error, refetch } = useApi(
    () => resourcesApi.listResources(view === "dashboard" ? { page_size: 8 } : params),
    [refresh, view, params], { clearOnChange: true });
  const { data: classData } = useApi(() => academicsApi.listClasses(), []);
  const { data: subjects } = useApi(() => academicsApi.listSubjects(), []);
  const { data: years } = useApi(() => academicsApi.listAcademicYears(), []);
  const classes = (Array.isArray(classData) ? classData : []).filter((item) => classIds.some((id) => String(id) === String(item.class_id || item.id)));
  const items = Array.isArray(data && data.items) ? data.items : [];
  const refreshData = () => { setRefresh((n) => n + 1); refetch().catch(() => {}); };
  const title = view === "dashboard" ? "Resources & Gallery" : view === "library" ? "Resource Library" : "My Uploads";

  if (view === "upload") return <UploadResource classes={classes} subjects={Array.isArray(subjects) ? subjects : []} years={Array.isArray(years) ? years : []} onUploaded={() => navigate("/teacher/resources/library")} />;

  return (
    <main className={styles.page}>
      <div className={styles.breadcrumb}><Link to="/teacher/resources">Resources & Gallery</Link><ChevronRight size={15} /><span>{title}</span></div>
      <PageHeader title={title} subtitle={view === "dashboard" ? "Manage educational resources and school gallery content for your classes." : view === "uploads" ? "Resources you have uploaded and manage." : "Browse, search and manage educational resources for your classes."} icon={<Folder />} action={<div className={styles.headerActions}>{view !== "dashboard" && <Link className={styles.secondaryButton} to="/teacher/resources/uploads">My Uploads</Link>}<Link className={styles.primaryButton} to="/teacher/resources/upload"><UploadCloud /> Upload Resource</Link></div>} />
      <nav className={styles.tabs} aria-label="Resources and gallery navigation">
        <Link to="/teacher/resources" className={view === "dashboard" ? styles.activeTab : ""}><Grid2X2 />Resources Dashboard</Link>
        <Link to="/teacher/resources/library" className={view === "library" ? styles.activeTab : ""}><Folder />Resource Library</Link>
        <Link to="/teacher/resources/uploads" className={view === "uploads" ? styles.activeTab : ""}><FileUp />My Uploads</Link>
        <Link to="/teacher/gallery"><Image />School Gallery</Link>
        <Link to="/teacher/gallery/albums"><BookOpen />Gallery Albums</Link>
      </nav>
      {view === "dashboard" ? <Dashboard data={data} loading={loading} error={error} onOpen={setSelected} /> : <>
        <section className={styles.stats}>
          <Stat icon={<Folder />} value={data ? data.total : "—"} label="Total Resources" tone="teal" />
          <Stat icon={<FileText />} value={items.filter((item) => /pdf|word/.test(item.content_type || "")).length} label="Documents on page" tone="blue" />
          <Stat icon={<Share2 />} value={items.filter((item) => item.visibility === "class").length} label="Shared with Classes" tone="green" />
          <Stat icon={<FileUp />} value={view === "uploads" && data ? data.total : "—"} label="My Uploads" tone="purple" />
        </section>
        <section className={styles.panel}>
          <div className={styles.filters}>
            <label className={styles.searchBox}><Search /><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search resources by title or keyword…" /></label>
            <label className={styles.filter}><small>Category</small><select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}><option value="">All Categories</option>{CATEGORIES.map((name) => <option key={name}>{name}</option>)}</select></label>
            <label className={styles.filter}><small>Class</small><select value={classId} onChange={(e) => { setClassId(e.target.value); setPage(1); }}><option value="">All Classes</option>{classes.map((item) => <option key={item.class_id || item.id} value={item.class_id || item.id}>{item.name || item.class_name}</option>)}</select></label>
            <label className={styles.filter}><small>Subject</small><select value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setPage(1); }}><option value="">All Subjects</option>{(Array.isArray(subjects) ? subjects : []).map((item) => <option key={item.subject_id} value={item.subject_id}>{item.name}</option>)}</select></label>
            <label className={styles.filter}><small>Academic Year</small><select value={academicYearId} onChange={(e) => { setAcademicYearId(e.target.value); setPage(1); }}><option value="">All Years</option>{(Array.isArray(years) ? years : []).map((item) => <option key={item.year_id} value={item.year_id}>{item.name}</option>)}</select></label>
            <button className={styles.clearButton} type="button" onClick={() => { setSearch(""); setCategory(""); setClassId(""); setSubjectId(""); setAcademicYearId(""); setPage(1); }}><Filter /> Reset</button>
            <div className={styles.viewSwitch}><button type="button" aria-label="Grid view" aria-pressed={layout === "grid"} onClick={() => setLayout("grid")}><Grid2X2 /></button><button type="button" aria-label="List view" aria-pressed={layout === "list"} onClick={() => setLayout("list")}><List /></button></div>
          </div>
          {loading ? <Spinner label="Loading resources…" /> : error ? <ErrorBanner message={error} /> : items.length ? <>
            <div className={styles.resourceGrid + (layout === "list" ? " " + styles.listLayout : "")}>{items.map((item) => <ResourceCard key={item.resource_id} item={item} onOpen={() => setSelected(item)} />)}</div>
            <div className={styles.pagination}><span>Showing {items.length} of {data.total} resources</span><div><button disabled={page <= 1} onClick={() => setPage(Math.max(1, page - 1))}>Previous</button><b>{page}</b><button disabled={page >= (data.total_pages || 1)} onClick={() => setPage(page + 1)}>Next</button></div></div>
          </> : <Empty icon={<Folder />} title="No resources found" description="Try changing your search, or upload a learning resource."><Link className={styles.primaryButton} to="/teacher/resources/upload">Upload Resource</Link></Empty>}
        </section>
      </>}
      {selected && <ResourceDrawer key={selected.resource_id} resource={selected} onClose={() => setSelected(null)} onChanged={refreshData} />}
    </main>
  );
}

function Stat({ icon, value, label, tone }) {
  return <div className={styles.stat + " " + styles[tone]}><span>{icon}</span><div><b>{value}</b><small>{label}</small></div></div>;
}

function Dashboard({ data, loading, error, onOpen }) {
  const navigate = useNavigate();
  const { data: totals } = useApi(() => resourcesApi.listAllResources(), []);
  const { data: mine } = useApi(() => resourcesApi.listResources({ page_size: 1, mine: true }), []);
  const recent = Array.isArray(data && data.items) ? data.items : [];
  const all = Array.isArray(totals && totals.items) ? totals.items : [];
  const docs = all.filter((item) => /pdf|word/.test(item.content_type || "")).length;
  const pres = all.filter((item) => /presentation/i.test(item.category || "")).length;
  const worksheets = all.filter((item) => /worksheet/i.test(item.category || "")).length;
  return <div className={styles.dashboard}>
    <section className={styles.statGrid}>
      <Stat icon={<Folder />} value={totals ? totals.total : "—"} label="Total Resources" tone="teal" />
      <Stat icon={<FileUp />} value={mine ? mine.total : "—"} label="My Uploads" tone="green" />
      <Stat icon={<Share2 />} value={all.filter((item) => item.visibility === "class").length} label="Shared Resources" tone="purple" />
      <Stat icon={<FileText />} value={docs} label="Documents" tone="blue" />
      <Stat icon={<FileUp />} value={pres} label="Presentations" tone="amber" />
      <Stat icon={<BookOpen />} value={worksheets} label="Worksheets" tone="rose" />
    </section>
    <div className={styles.dashboardColumns}>
      <section className={styles.panel}><div className={styles.panelHeading}><div><FileText /><h2>Recent Resources</h2></div><Link to="/teacher/resources/library">View all <ChevronRight /></Link></div>
        {loading ? <Spinner label="Loading recent resources…" /> : error ? <ErrorBanner message={error} /> : recent.length ? <div className={styles.tableWrap}><table><thead><tr><th>Resource</th><th>Type</th><th>Class</th><th>Uploaded</th><th>Visibility</th><th /></tr></thead><tbody>{recent.slice(0, 8).map((item) => <tr key={item.resource_id}><td><button className={styles.resourceName} onClick={() => onOpen(item)}><span className={styles.tableGlyph}><TypeIcon type={item.content_type} /></span><span><b>{item.title}</b><small>{item.original_filename} · {sizeText(item.file_size)}</small></span></button></td><td>{item.category}</td><td>{item.class_name || item.class_id || "—"}</td><td>{dateText(item.created_at)}</td><td><span className={styles.visibility}><Share2 /> {labelCase(item.visibility)}</span></td><td><button className={styles.iconButton} aria-label={"View " + item.title} onClick={() => onOpen(item)}><Eye /></button></td></tr>)}</tbody></table></div> : <Empty icon={<Folder />} title="No resources yet" description="Upload your first resource for your classes." />}
      </section>
      <section className={styles.panel + " " + styles.quickPanel}><div className={styles.panelHeading}><div><UploadCloud /><h2>Quick Actions</h2></div></div>
        {[
          [<UploadCloud key="upload" />, "Upload Resource", "Share learning materials", "/teacher/resources/upload"],
          [<Folder key="library" />, "Browse Resource Library", "Find class materials", "/teacher/resources/library"],
          [<FileUp key="mine" />, "View My Uploads", "Manage your resources", "/teacher/resources/uploads"],
          [<Image key="gallery" />, "Open School Gallery", "Browse albums and images", "/teacher/gallery"],
        ].map((item) => <button className={styles.quickAction} key={item[1]} onClick={() => navigate(item[3])}><span>{item[0]}</span><b>{item[1]}</b><small>{item[2]}</small><ChevronRight /></button>)}
      </section>
    </div>
  </div>;
}

function ResourceCard({ item, onOpen }) {
  const { user } = useAuth();
  const canManage = Number(item.uploader_user_id) === Number(user && (user.id || user.user_id));
  return <article className={styles.resourceCard}>
    <button className={styles.cardOpen} type="button" onClick={onOpen} aria-label={"View " + item.title}>
      <span className={styles.fileGlyph}><TypeIcon type={item.content_type} /></span><span className={styles.cardArrow}><ChevronRight /></span>
      <h3>{item.title}</h3><span className={styles.categoryPill}>{item.category}</span>
      <span className={styles.cardMeta}><BookOpen />{item.subject_name || item.subject || "Learning Resource"}</span>
      <span className={styles.cardMeta}><Folder />{item.class_name || (item.class_id ? "Class " + item.class_id : "Private")}</span>
      <span className={styles.cardFooter}><span>{sizeText(item.file_size)}</span><span>{dateText(item.created_at)}</span></span>
      <span className={styles.cardVisibility}>{item.visibility === "private" ? "Private" : "Shared with class"}</span>
    </button>
    <div className={styles.cardActions}><button type="button" onClick={onOpen}><Eye /> View</button><button type="button" onClick={() => resourcesApi.downloadResource(item)}><ArrowDownToLine /> Download</button>{canManage && <button type="button" onClick={onOpen} aria-label="Manage resource"><FileText /></button>}</div>
  </article>;
}

function UploadResource({ classes, subjects, years, onUploaded }) {
  const [file, setFile] = useState(null);
  const [form, setForm] = useState({ title: "", description: "", category: CATEGORIES[0], subject_id: "", class_id: "", academic_year_id: "", visibility: "class" });
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const set = (key, value) => setForm((prev) => Object.assign({}, prev, { [key]: value }));
  function choose(next) {
    if (!next) return;
    if (next.size > MAX_BYTES) { setError("The file exceeds the 5 MB limit."); return; }
    if (!/\.(pdf|docx?|jpe?g|png)$/i.test(next.name)) { setError("Choose a PDF, DOC, DOCX, JPG or PNG file."); return; }
    setFile(next);
    setError("");
    if (!form.title) set("title", next.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
  }
  async function submit(event) {
    event.preventDefault();
    setError("");
    if (!file) { setError("Choose a resource file to upload."); return; }
    if (form.visibility === "class" && !form.class_id) { setError("Choose a class for class visibility."); return; }
    setSaving(true);
    setProgress(0);
    try { await resourcesApi.uploadResource(Object.assign({}, form, { file }), { onProgress: (loaded, total) => setProgress(total ? Math.round(loaded * 100 / total) : 0) }); setDone(true); window.setTimeout(onUploaded, 650); }
    catch (err) { setError(apiErrorMessage(err)); }
    finally { setSaving(false); }
  }
  return <main className={styles.page}>
    <div className={styles.breadcrumb}><Link to="/teacher/resources">Resources & Gallery</Link><ChevronRight size={15} /><span>Upload Resource</span></div>
    <PageHeader title="Upload & Share Resources" subtitle="Upload learning materials and share them with your classes." icon={<UploadCloud />} />
    <div className={styles.uploadColumns}>
      <form className={styles.uploadForm} onSubmit={submit}><h2>Resource Details</h2>
        <label className={styles.formField}>Resource Title <em>*</em><input value={form.title} maxLength={150} onChange={(e) => set("title", e.target.value)} required /></label>
        <label className={styles.formField}>Description<textarea rows="3" maxLength={500} value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Add a short description to help teachers find this resource." /></label>
        <div className={styles.formGrid}>
          <label className={styles.formField}>Resource Category <em>*</em><select value={form.category} onChange={(e) => set("category", e.target.value)}>{CATEGORIES.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label className={styles.formField}>Subject<select value={form.subject_id} onChange={(e) => set("subject_id", e.target.value)}><option value="">Select subject</option>{subjects.map((item) => <option key={item.subject_id} value={item.subject_id}>{item.name}</option>)}</select></label>
          <label className={styles.formField}>Class <em>{form.visibility === "class" ? "*" : ""}</em><select value={form.class_id} onChange={(e) => set("class_id", e.target.value)}><option value="">Select class</option>{classes.map((item) => <option key={item.class_id || item.id} value={item.class_id || item.id}>{item.name || item.class_name}</option>)}</select></label>
          <label className={styles.formField}>Academic Year<select value={form.academic_year_id} onChange={(e) => set("academic_year_id", e.target.value)}><option value="">Select academic year</option>{years.map((item) => <option key={item.year_id} value={item.year_id}>{item.name}</option>)}</select></label>
        </div>
        <fieldset className={styles.visibilityField}><legend>Sharing / Visibility Settings</legend>
          <label><input type="radio" name="resource-visibility" checked={form.visibility === "class"} onChange={() => set("visibility", "class")} /><span><b>Assigned Class / Section</b><small>Available to teachers assigned to the selected class</small></span></label>
          <label><input type="radio" name="resource-visibility" checked={form.visibility === "private"} onChange={() => set("visibility", "private")} /><span><b>Private</b><small>Only you and school administrators can access this resource</small></span></label>
        </fieldset>
        <label className={styles.dropzone + (dragging ? " " + styles.dragging : "")} onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(e) => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files && e.dataTransfer.files[0]); }}>
          <input type="file" accept={ACCEPT} onChange={(e) => choose(e.target.files && e.target.files[0])} />
          <UploadCloud /><b>Drag and drop files here, or <u>click to browse</u></b><small>PDF, DOC, DOCX, JPG, PNG · Max size: 5 MB</small>
        </label>
        {file && <div className={styles.selectedFile}><span className={styles.fileGlyph}><TypeIcon type={file.type} /></span><span><b>{file.name}</b><small>{sizeText(file.size)}</small></span><button type="button" aria-label="Remove selected file" onClick={() => setFile(null)}><X /></button></div>}
        {saving && <div className={styles.progress}><span><b>Uploading resource</b><small>{progress}%</small></span><div><i style={{ width: progress + "%" }} /></div></div>}
        {error && <ErrorBanner message={error} />}{done && <p className={styles.success}><Check /> Resource uploaded successfully.</p>}
        <div className={styles.formActions}><Link className={styles.secondaryButton} to="/teacher/resources/library">Cancel</Link><button className={styles.primaryButton} disabled={saving || done}>{saving ? <><LoaderCircle className={styles.spin} /> Uploading…</> : <><UploadCloud /> Upload Resource</>}</button></div>
      </form>
      <aside className={styles.guidelines}><section><UploadCloud /><h2>Upload Learning Resources</h2><p>Share notes, worksheets, assignments and other materials with your classes.</p><ul><li><Check /> Assign to classes you teach</li><li><Check /> Set private or class visibility</li><li><Check /> Files stay within your school</li></ul></section><section><h3>Upload Guidelines</h3><ul><li>Supported: PDF, DOC, DOCX, JPG and PNG.</li><li>Maximum file size: 5 MB per file.</li><li>Use a clear title and select the right class.</li><li>Only a single file can be uploaded at a time.</li></ul></section></aside>
    </div>
  </main>;
}
