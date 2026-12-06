import { useEffect, useRef, useState } from "react";
import { Camera, Trash2, X } from "lucide-react";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import { apiErrorMessage, resolveMediaUrl } from "../../api/client";
import * as profileApi from "../../api/profile";
import { useToast } from "../../context/ToastContext";
import { initialsOf } from "./profileConfig";
import styles from "./Profile.module.css";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export default function AvatarDialog({ profile, onClose, onSaved }) {
  const toast = useToast();
  const inputRef = useRef(null);
  const objectUrlRef = useRef("");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(
    profile.avatar_url ? resolveMediaUrl(profile.avatar_url) : ""
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
  }, []);

  function chooseFile(event) {
    const next = event.target.files?.[0];
    if (!next) return;
    if (!ALLOWED_TYPES.has(next.type)) {
      setError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (next.size > MAX_BYTES) {
      setError("The selected image is larger than 2 MB.");
      return;
    }
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(next);
    objectUrlRef.current = url;
    setFile(next);
    setPreview(url);
    setError("");
  }

  async function save() {
    if (!file) {
      onClose();
      return;
    }
    setBusy(true);
    try {
      const result = await profileApi.uploadAvatar(file);
      toast("Your profile photo has been updated");
      onSaved(result.avatar_url);
      onClose();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await profileApi.removeAvatar();
      toast("Your profile photo has been removed");
      onSaved(null);
      onClose();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose} titleId="profile-avatar-title">
      <div className={styles.modalHeader}>
        <h2 id="profile-avatar-title" className={styles.modalTitle}>
          Profile photo
        </h2>
        <button
          type="button"
          className={styles.modalClose}
          onClick={onClose}
          aria-label="Close"
        >
          <X size={17} aria-hidden="true" />
        </button>
      </div>

      <div className={styles.modalBody}>
        <div className={styles.avatarPreview}>
          {preview ? (
            <img
              className={styles.avatarPreviewImage}
              src={preview}
              alt="Profile photo preview"
            />
          ) : (
            <span
              className={styles.avatarPreviewInitials}
              aria-label="No profile photo selected"
            >
              {initialsOf(profile.display_name)}
            </span>
          )}
        </div>

        <p className={styles.avatarHint} id="profile-avatar-hint">
          JPEG, PNG or WebP, up to 2 MB. Your photo is visible only through your
          profile.
        </p>

        <input
          ref={inputRef}
          id="profile-avatar-file"
          className={styles.fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={chooseFile}
          aria-describedby="profile-avatar-hint"
        />
        <Button
          variant="outline"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
        >
          <Camera size={16} aria-hidden="true" />
          Choose a photo
        </Button>

        {error && (
          <p className={styles.formError} role="alert">
            {error}
          </p>
        )}
      </div>

      <div className={styles.modalFooterBetween}>
        <div>
          {profile.avatar_url && (
            <Button variant="danger" onClick={remove} disabled={busy}>
              <Trash2 size={15} aria-hidden="true" />
              Remove
            </Button>
          )}
        </div>
        <div className={styles.modalFooterActions}>
          <Button variant="subtle" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="teal"
            onClick={save}
            loading={busy}
            disabled={!file}
          >
            Save photo
          </Button>
        </div>
      </div>
    </Modal>
  );
}
