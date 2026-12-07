import { useEffect, useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import Button from "../../../../components/ui/Button";
import { apiErrorMessage, resolveMediaUrl } from "../../../../api/client";
import * as profileApi from "../../../../api/profile";
import { useToast } from "../../../../context/ToastContext";
import { initialsOf } from "../../profileConfig";
import DrawerShell from "./DrawerShell";
import styles from "../ProfileCards.module.css";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export default function ProfilePhotoDrawer({ profile, onClose, onSaved }) {
  const toast = useToast();
  const inputRef = useRef(null);
  const objectUrlRef = useRef("");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(
    profile.avatar_url ? resolveMediaUrl(profile.avatar_url) : ""
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(
    () => () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    },
    []
  );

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

  async function submit(event) {
    event.preventDefault();
    if (!file) return;
    setSaving(true);
    try {
      const result = await profileApi.uploadAvatar(file);
      toast("Your profile photo has been updated");
      onSaved(result.avatar_url);
      onClose();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setSaving(true);
    try {
      await profileApi.removeAvatar();
      toast("Your profile photo has been removed");
      onSaved(null);
      onClose();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const removeButton = profile.avatar_url ? (
    <Button variant="danger" onClick={remove} disabled={saving}>
      <Trash2 size={15} aria-hidden="true" />
      Remove photo
    </Button>
  ) : null;

  return (
    <DrawerShell
      title="Profile photo"
      subtitle="Upload a clear photo. JPEG, PNG or WebP, up to 2 MB."
      icon={<Camera size={20} aria-hidden="true" />}
      onClose={onClose}
      dirty={Boolean(file)}
      saving={saving}
      error={error}
      submitLabel="Save photo"
      submitDisabled={!file}
      footerStart={removeButton}
      onSubmit={submit}
    >
      <div className={styles.photoPreviewWrap}>
        {preview ? (
          <img
            className={styles.photoPreview}
            src={preview}
            alt="Profile photo preview"
          />
        ) : (
          <span className={styles.photoPreviewInitials} aria-label="No profile photo selected">
            {initialsOf(profile.display_name)}
          </span>
        )}
      </div>

      {/* The input is visually hidden, so keeping it in the tab order would
          leave keyboard focus on an invisible control. The visible button
          below opens the picker and carries the focus indicator. */}
      <input
        ref={inputRef}
        id="teacher-profile-photo"
        className={styles.fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={chooseFile}
        tabIndex={-1}
        aria-hidden="true"
      />
      <p id="teacher-profile-photo-hint" className={styles.photoHint}>
        Your photo is used only on your own profile and in the portal header.
      </p>
      <Button
        variant="outline"
        onClick={() => inputRef.current?.click()}
        disabled={saving}
      >
        <Camera size={16} aria-hidden="true" />
        Choose a photo
      </Button>
    </DrawerShell>
  );
}
