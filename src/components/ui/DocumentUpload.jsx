import { useRef, useState } from "react";
import { UploadCloud } from "lucide-react";
import { uploadDocument } from "../../api/uploads";
import { resolveMediaUrl, apiErrorMessage } from "../../api/client";

export default function DocumentUpload({
  label,
  value,
  onChange,
  schoolId,
  onError,
  hint,
  variant = "default",
  buttonLabel = "Upload document",
}) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const docs = Array.isArray(value) ? value : [];
  const isDropzone = variant === "dropzone";

  async function uploadFiles(files) {
    const list = [...(files || [])];
    if (!list.length) return;
    setUploading(true);
    try {
      const urls = [];
      for (const file of list) {
        const { url } = await uploadDocument(file, schoolId);
        urls.push(url);
      }
      onChange([...docs, ...urls]);
    } catch (err) {
      onError?.(apiErrorMessage(err));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function handleFileChange(e) {
    await uploadFiles(e.target.files);
  }

  function handleDrop(event) {
    if (!isDropzone) return;
    event.preventDefault();
    setDragging(false);
    uploadFiles(event.dataTransfer?.files);
  }

  function remove(index) {
    onChange(docs.filter((_, i) => i !== index));
  }

  const fileList = docs.length ? (
    <div className="document-upload-list">
      {docs.map((doc, index) => {
        const name = doc.split("/").pop() || doc;
        return (
          <div key={`${doc}-${index}`} className="document-upload-item">
            <a href={resolveMediaUrl(doc)} target="_blank" rel="noreferrer" className="document-upload-name">
              {name}
            </a>
            <button className="btn ghost sm" type="button" onClick={() => remove(index)}>
              Remove
            </button>
          </div>
        );
      })}
    </div>
  ) : null;

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept=".pdf,.doc,.docx,image/jpeg,image/png"
      onChange={handleFileChange}
      disabled={uploading}
      multiple
      hidden
    />
  );

  if (isDropzone) {
    return (
      <div className="field document-upload">
        <label>{label}</label>
        {fileList}
        <div
          className={`document-upload-zone${dragging ? " is-dragging" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <UploadCloud size={22} strokeWidth={1.8} aria-hidden="true" className="document-upload-zone-icon" />
          <span className="document-upload-zone-title">Drag and drop files here</span>
          <label className="btn primary sm image-upload-btn document-upload-choose">
            {uploading ? "Uploading..." : buttonLabel}
            {fileInput}
          </label>
          {hint ? <span className="document-upload-zone-hint">{hint}</span> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="field document-upload">
      <label>{label}</label>
      {fileList}
      <label className="btn ghost sm image-upload-btn">
        {uploading ? "Uploading..." : buttonLabel}
        {fileInput}
      </label>
      {hint ? <p className="image-upload-hint">{hint}</p> : null}
    </div>
  );
}
