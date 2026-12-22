import { useRef, useState } from "react";
import { LifeBuoy, Send } from "lucide-react";
import * as supportApi from "../../api/support";
import { apiErrorMessage } from "../../api/client";
import { useToast } from "../../context/ToastContext";
import RightDrawer from "../ui/RightDrawer";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Input from "../ui/Input";
import Select from "../ui/Select";
import DocumentUpload from "../ui/DocumentUpload";
import {
  MAX_MESSAGE_ATTACHMENTS,
  validateTicketDraft,
} from "../../utils/support";
import styles from "./SupportDrawers.module.css";

const CATEGORIES = [
  "General",
  "Dues",
  "Activation",
  "Fees",
  "Attendance",
  "Login & Access",
  "Academics",
  "Technical Issue",
];

const EMPTY_DRAFT = { subject: "", body: "" };

/** Create a support ticket in the shared right drawer. */
export default function SupportCreateDrawer({ schoolId, onClose, onCreated }) {
  const toast = useToast();
  const subjectRef = useRef(null);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [category, setCategory] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [touched, setTouched] = useState({ subject: false, body: false });

  const problem = validateTicketDraft(draft);
  const dirty = Boolean(draft.subject || draft.body || category || attachments.length);
  const subjectError = touched.subject
    ? !draft.subject.trim()
      ? "Give the issue a short subject"
      : draft.subject.trim().length > 200
        ? "Keep the subject under 200 characters"
        : null
    : null;
  const bodyError = touched.body && !draft.body.trim() ? "Describe what went wrong" : null;
  const remainingSlots = Math.max(0, MAX_MESSAGE_ATTACHMENTS - attachments.length);

  async function submit(event) {
    event.preventDefault();
    setTouched({ subject: true, body: true });
    if (busy || uploading || problem) return;
    setBusy(true);
    try {
      const ticket = await supportApi.createTicket({
        subject: draft.subject.trim(),
        category: category || undefined,
        body: draft.body.trim(),
        attachments,
      });
      toast("Ticket raised. We will get back to you here.");
      onCreated?.(ticket);
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const footerNote = uploading
    ? "Waiting for uploads to finish…"
    : dirty && problem
      ? problem
      : null;

  return (
    <RightDrawer
      open
      title="Create Support Ticket"
      description="Describe your issue and provide the information required by the support team."
      icon={<LifeBuoy size={20} aria-hidden="true" />}
      onClose={onClose}
      onBeforeClose={() => !busy && !uploading && (!dirty || window.confirm("Discard draft ticket?"))}
      closeLabel="Close create ticket drawer"
      closeDisabled={busy || uploading}
      initialFocusRef={subjectRef}
      footer={
        <>
          {footerNote && (
            <span
              className={`${styles.footerNote} ${uploading ? "" : styles.footerError}`}
              role="status"
            >
              {footerNote}
            </span>
          )}
          <Button variant="outline" onClick={() => (!busy && !uploading && (!dirty || window.confirm("Discard draft ticket?"))) && onClose()} disabled={busy || uploading}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="support-create-form"
            loading={busy}
            disabled={busy || uploading || Boolean(problem)}
          >
            <Send size={16} aria-hidden="true" />
            {busy ? "Submitting…" : "Submit Ticket"}
          </Button>
        </>
      }
    >
      <form id="support-create-form" className={styles.form} onSubmit={submit} noValidate>
        <FormField label="Subject" required error={subjectError}>
          <Input
            ref={subjectRef}
            id="support-subject"
            value={draft.subject}
            onChange={(event) => setDraft((current) => ({ ...current, subject: event.target.value }))}
            onBlur={() => setTouched((current) => ({ ...current, subject: true }))}
            placeholder="e.g. Fee receipt is not downloading"
            maxLength={200}
            autoComplete="off"
          />
        </FormField>

        <FormField label="Category" hint="Optional">
          <Select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            aria-label="Category"
          >
            <option value="">Select category</option>
            {CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="What happened?" required error={bodyError}>
          <textarea
            id="support-body"
            className={styles.textarea}
            value={draft.body}
            onChange={(event) => setDraft((current) => ({ ...current, body: event.target.value }))}
            onBlur={() => setTouched((current) => ({ ...current, body: true }))}
            rows={5}
            placeholder="Steps to reproduce, the class/student involved, and any error you saw."
          />
        </FormField>

        <DocumentUpload
          label="Attachments (optional)"
          value={attachments}
          onChange={setAttachments}
          schoolId={schoolId}
          variant="dropzone"
          buttonLabel="Choose Files"
          hint="Supported formats: JPG, PNG, PDF, DOCX (Max 5 MB each, up to 10 files)"
          maxFiles={remainingSlots}
          onError={(message) => toast(message)}
          onUploadStateChange={(active) => setUploading(active)}
          disabled={busy}
        />
      </form>
    </RightDrawer>
  );
}
