import { useEffect, useRef, useState } from "react";
import { UploadCloud } from "lucide-react";
import { uploadDocument } from "../../api/uploads";
import { resolveMediaUrl, apiErrorMessage } from "../../api/client";

export default function DocumentUpload({
  label,
  value,
  onChange,
  schoolId,
  onError,
  onUploadStateChange,
  onUploadComplete,
  maxFiles,
  hint,
  variant = "default",
  buttonLabel = "Upload document",
  disabled = false,
}) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const docs = Array.isArray(value) ? value : [];
  // Read the latest list when an upload finishes, so a value cleared while the
  // request was in flight is not silently replaced by its stale snapshot.
  const docsRef = useRef(docs);
  useEffect(() => {
    docsRef.current = docs;
  });
  const isDropzone = variant === "dropzone";
  const locked = uploading || disabled;

  async function uploadFiles(files) {
    const list = [...(files || [])];
    if (!list.length || disabled || uploading) return;
    // Reject an oversized selection before any request is made, so nothing is
    // silently dropped mid-upload later.
    if (maxFiles != null && list.length > maxFiles) {
      onError?.(
        maxFiles > 0
          ? `You can attach ${maxFiles} more ${maxFiles === 1 ? "file" : "files"}.`
          : "The attachment limit has been reached.",
      );
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setUploading(true);
    // The caller learns the batch size so it can reserve the right number of
    // attachment slots while these files are in flight.
    onUploadStateChange?.(true, list.length);
    const urls = [];
    try {
      for (const file of list) {
        const { url } = await uploadDocument(file, schoolId);
        urls.push(url);
      }
      if (onUploadComplete) {
        // Report only this batch. A caller that owns the draft can append
        // functionally, so this uploader's stale list can never replace files
        // added by a newer uploader.
        onUploadComplete(urls);
      } else {
        onChange([...docsRef.current, ...urls]);
      }
    } catch (err) {
      // Deliver any partially uploaded URLs before reporting the error.
      if (urls.length > 0) {
        if (onUploadComplete) {
          onUploadComplete(urls);
        } else {
          onChange([...docsRef.current, ...urls]);
        }
      }
      onError?.(apiErrorMessage(err));
    } finally {
      setUploading(false);
      onUploadStateChange?.(false, list.length);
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
    if (!locked) uploadFiles(event.dataTransfer?.files);
  }

  function remove(index) {
    if (locked) return;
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
            <button
              className="btn ghost sm"
              type="button"
              onClick={() => remove(index)}
              disabled={locked}
            >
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
      disabled={locked}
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
            if (!locked) setDragging(true);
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
