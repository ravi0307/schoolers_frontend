import { useEffect, useState } from "react";
import { UploadCloud, X } from "lucide-react";
import { useTeacherContext } from "../../context/TeacherContext";
import { useToast } from "../../context/ToastContext";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import { uploadGalleryBatch } from "../../api/gallery";
import { apiErrorMessage } from "../../api/client";
import { asArray } from "../../utils/teacherPortal";

/**
 * Teacher Portal batch upload. Unlike the legacy single-file form, every file
 * submitted here is stored as a draft. Parents only see it after an admin
 * approves it, so a teacher can never publish another teacher's class content
 * by accident.
 */
export default function TeacherGalleryBatchUpload({ open, onClose, onUploaded }) {
  const { classIds } = useTeacherContext();
  const toast = useToast();
  const { data: classes } = useApi(() => academicsApi.listClasses(), []);
  const [files, setFiles] = useState([]);
  const [title, setTitle] = useState("");
  const [classId, setClassId] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  // The form unmounts its native file input while closed. Clear the retained
  // selection at the same time so reopening can never submit a hidden file.
  useEffect(() => {
    if (open) return;
    setFiles([]);
    setTitle("");
    setClassId("");
    setDescription("");
  }, [open]);

  const allowedClasses = asArray(classes).filter((item) =>
    classIds.some((id) => String(id) === String(item.class_id ?? item.id))
  );

  async function submit(event) {
    event.preventDefault();
    if (!files.length) {
      toast("Choose at least one photo or video");
      return;
    }
    if (!title.trim()) {
      toast("Give the batch a title");
      return;
    }
    setSaving(true);
    try {
      const created = await uploadGalleryBatch({
        files,
        title: title.trim(),
        classId: classId ? Number(classId) : null,
        description: description.trim() || null,
      });
      toast(`${asArray(created).length} upload${asArray(created).length === 1 ? "" : "s"} queued for approval`);
      setFiles([]);
      setTitle("");
      setClassId("");
      setDescription("");
      onUploaded?.();
      onClose?.();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <form className="card white" style={{ marginBottom: 16 }} onSubmit={submit}>
      <div className="section-label">Batch upload · drafts await admin approval</div>
      <p>
        Select several files at once. Each becomes a separate draft; parents cannot see
        them until an admin reviews the upload queue.
      </p>
      <div className="grid2">
        <div className="field">
          <label htmlFor="batch-files">Photos or videos</label>
          <input
            id="batch-files"
            type="file"
            multiple
            accept="image/*,video/*"
            onChange={(event) => setFiles(Array.from(event.target.files || []))}
          />
        </div>
        <div className="field">
          <label htmlFor="batch-title">Batch title</label>
          <input
            id="batch-title"
            value={title}
            maxLength={150}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Sports day highlights"
          />
        </div>
        <div className="field">
          <label htmlFor="batch-class">Class tag</label>
          <select
            id="batch-class"
            value={classId}
            onChange={(event) => setClassId(event.target.value)}
          >
            <option value="">School-wide draft</option>
            {allowedClasses.map((item) => (
              <option key={item.class_id ?? item.id} value={item.class_id ?? item.id}>
                {item.name || item.class_name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="batch-description">Description (optional)</label>
          <input
            id="batch-description"
            value={description}
            maxLength={500}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="A short caption for the batch"
          />
        </div>
      </div>
      <div className="cta-row">
        <button className="btn ghost" type="button" onClick={onClose}>Cancel</button>
        <button className="btn primary" type="submit" disabled={saving || !files.length}>
          <UploadCloud size={16} aria-hidden="true" />
          {saving ? "Uploading..." : `Upload ${files.length || ""} draft${files.length === 1 ? "" : "s"}`}
        </button>
        {open && (
          <button className="btn ghost" type="button" aria-label="Close batch upload" onClick={onClose}>
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </div>
    </form>
  );
}
