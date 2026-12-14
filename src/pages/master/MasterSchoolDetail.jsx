import { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CalendarDays,
  Check,
  Eye,
  GraduationCap,
  ImagePlus,
  Mail,
  Pencil,
  Send,
  ShieldCheck,
  Trash2,
  UserRound,
  UsersRound,
} from "lucide-react";
import { useApi } from "../../hooks/useApi";
import * as schoolsApi from "../../api/schools";
import * as notificationsApi from "../../api/notifications";
import { uploadImage } from "../../api/uploads";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Pill, Empty } from "../../components/ui/Primitives";
import SideDrawer from "../../components/ui/SideDrawer";
import Select from "../../components/ui/Select";
import { apiErrorMessage, resolveMediaUrl } from "../../api/client";
import { isValidPhone, isValidEmail, isValidPincode } from "../../utils/validation";
import { FEATURES } from "../../features/registry";
import { LOCATION_DATA, countries } from "../../data/locations";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import styles from "./SchoolManagement.module.css";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "features", label: "Feature Access" },
  { key: "notifications", label: "Notifications" },
  { key: "history", label: "Notification History" },
];
const EMPTY_NOTIFICATIONS = [];

const EMPTY_FORM = {
  name: "",
  code: "",
  school_type: "",
  category: "",
  established_year: "",
  address: "",
  city: "",
  state: "",
  country: "",
  pincode: "",
  first_name: "",
  last_name: "",
  primary_contact: "",
  primary_email: "",
  alternative_contact: "",
  alternative_email: "",
};

function getSchoolDetailsForm(school) {
  if (!school) return EMPTY_FORM;
  return {
    name: school.name || "",
    code: school.code || "",
    school_type: school.school_type || "",
    category: school.category || "",
    established_year: school.established_year || "",
    address: school.address || "",
    city: school.city || "",
    state: school.state || "",
    country: school.country || "",
    pincode: school.pincode || "",
    first_name: school.first_name || "",
    last_name: school.last_name || "",
    primary_contact: school.primary_contact || "",
    primary_email: school.primary_email || "",
    alternative_contact: school.alternative_contact || "",
    alternative_email: school.alternative_email || "",
  };
}

function display(value) {
  return value === null || value === undefined || value === "" ? "—" : value;
}

function displayDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function schoolInitials(name = "") {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase() || "?";
}

export default function MasterSchoolDetail({ schoolId, onClose, onUpdated }) {
  const logoInputRef = useRef(null);
  const toast = useToast();
  const { data: school, loading, error, refetch } = useApi(
    () => schoolsApi.getSchool(schoolId),
    [schoolId],
  );
  const { data: stats, loading: statsLoading, error: statsError } = useApi(
    () => schoolsApi.getStats(schoolId),
    [schoolId],
  );
  const {
    data: notifications,
    loading: notificationsLoading,
    error: notificationsError,
    refetch: refetchNotifications,
  } = useApi(() => notificationsApi.listNotifications(schoolId), [schoolId]);
  const {
    data: auditHistory,
    loading: auditLoading,
    error: auditError,
  } = useApi(() => schoolsApi.getAudit(schoolId), [schoolId]);

  const [activeTab, setActiveTab] = useState("overview");
  const [drawerMode, setDrawerMode] = useState("view");
  const [detailsForm, setDetailsForm] = useState(EMPTY_FORM);
  const [logoFile, setLogoFile] = useState(null);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [logoPreview, setLogoPreview] = useState("");
  const [savingDetails, setSavingDetails] = useState(false);
  const [savingFeature, setSavingFeature] = useState(false);
  const [savingNotification, setSavingNotification] = useState(false);
  const [notificationType, setNotificationType] = useState("General");
  const [notificationMessage, setNotificationMessage] = useState("");
  const [notificationQuery, setNotificationQuery] = useState("");
  const [notificationFilter, setNotificationFilter] = useState("");
  const [notificationDate, setNotificationDate] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [statusSubmitting, setStatusSubmitting] = useState(false);

  useEffect(() => {
    if (school) setDetailsForm(getSchoolDetailsForm(school));
  }, [school]);

  useEffect(() => {
    if (!logoFile) {
      setLogoPreview("");
      return undefined;
    }
    const preview = URL.createObjectURL(logoFile);
    setLogoPreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [logoFile]);

  // Country is free-form text from the API or user input; trim and compare
  // case-insensitively (datalist does not restrict typed values) so the PIN
  // rule, input constraints, and payload all share one comparison. Use
  // locale-insensitive toLowerCase(): locale-aware casing (e.g. Turkish)
  // would map "India" to "ındia" and skip the Indian PIN rule.
  const isIndia = detailsForm.country.trim().toLowerCase() === "india";
  const states = detailsForm.country
    ? Object.keys(LOCATION_DATA[detailsForm.country] || {})
    : [];
  const rawCities = detailsForm.country && detailsForm.state
    ? LOCATION_DATA[detailsForm.country]?.[detailsForm.state]
    : undefined;
  const cities = Array.isArray(rawCities) ? rawCities : [];
  const notificationRows = Array.isArray(notifications) ? notifications : EMPTY_NOTIFICATIONS;
  const filteredNotifications = useMemo(() => {
    const query = notificationQuery.trim().toLocaleLowerCase();
    return notificationRows.filter((notification) => {
      const matchesQuery =
        !query ||
        [notification.type, notification.message]
          .some((value) => String(value || "").toLocaleLowerCase().includes(query));
      const parsedSentDate = notification.sent_at ? new Date(notification.sent_at) : null;
      const sentDate = parsedSentDate && !Number.isNaN(parsedSentDate.getTime())
        ? [
            parsedSentDate.getFullYear(),
            String(parsedSentDate.getMonth() + 1).padStart(2, "0"),
            String(parsedSentDate.getDate()).padStart(2, "0"),
          ].join("-")
        : "";
      return (
        matchesQuery &&
        (!notificationFilter || notification.type === notificationFilter) &&
        (!notificationDate || sentDate === notificationDate)
      );
    });
  }, [notificationRows, notificationQuery, notificationFilter, notificationDate]);
  const notificationPager = usePagination(
    filteredNotifications,
    5,
    `${notificationQuery}|${notificationFilter}|${notificationDate}`,
  );

  function updateForm(field, value) {
    setDetailsForm((current) => ({ ...current, [field]: value }));
  }

  function updateLocation(field, value) {
    if (field === "country") {
      setDetailsForm((current) => ({ ...current, country: value, state: "", city: "" }));
    } else if (field === "state") {
      setDetailsForm((current) => ({ ...current, state: value, city: "" }));
    } else {
      setDetailsForm((current) => ({ ...current, city: value }));
    }
  }

  function isEditDirty() {
    return (
      JSON.stringify(detailsForm) !== JSON.stringify(getSchoolDetailsForm(school)) ||
      Boolean(logoFile) ||
      logoRemoved
    );
  }

  function closeDrawer() {
    if (statusSubmitting) return;
    if (drawerMode === "edit" && isEditDirty()) {
      if (!window.confirm("Discard your unsaved school changes?")) return;
    }
    onClose?.();
  }

  function beginEdit() {
    setDetailsForm(getSchoolDetailsForm(school));
    setLogoFile(null);
    setLogoRemoved(false);
    setDrawerMode("edit");
  }

  function cancelEdit() {
    if (isEditDirty() && !window.confirm("Discard your unsaved school changes?")) return;
    setDetailsForm(getSchoolDetailsForm(school));
    setLogoFile(null);
    setLogoRemoved(false);
    setDrawerMode("view");
  }

  function handleLogoChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const allowedTypes = ["image/jpeg", "image/png"];
    if (!allowedTypes.includes(file.type)) {
      toast("Choose a PNG or JPG logo.");
      event.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast("School logo must be 2 MB or smaller.");
      event.target.value = "";
      return;
    }
    setLogoFile(file);
    setLogoRemoved(false);
    event.target.value = "";
  }

  async function saveDetails(event) {
    event.preventDefault();
    // The 6-digit Indian PIN rule applies only to India; other offered
    // countries keep free-form postal codes (e.g. "SW1A 1AA"). Compare
    // case-insensitively (locale-insensitive toLowerCase) because the
    // country field is free-form text.
    const normalizedCountry = detailsForm.country.trim();
    const isIndiaCountry = normalizedCountry.toLowerCase() === "india";
    if (!detailsForm.pincode.trim()) {
      toast(isIndiaCountry ? "Enter a pincode" : "Enter a postal code");
      return;
    }
    if (isIndiaCountry && !isValidPincode(detailsForm.pincode)) {
      toast("Pincode must be 6 digits and cannot start with 0");
      return;
    }
    if (!isValidPhone(detailsForm.primary_contact)) {
      toast("Enter a valid primary contact number");
      return;
    }
    if (!isValidEmail(detailsForm.primary_email)) {
      toast("Enter a valid primary email address");
      return;
    }
    if (detailsForm.alternative_contact && !isValidPhone(detailsForm.alternative_contact)) {
      toast("Enter a valid alternate contact number");
      return;
    }
    if (detailsForm.alternative_email && !isValidEmail(detailsForm.alternative_email)) {
      toast("Enter a valid alternate email address");
      return;
    }

    setSavingDetails(true);
    try {
      const payload = {
        ...detailsForm,
        name: detailsForm.name.trim(),
        code: detailsForm.code.trim().toUpperCase() || null,
        school_type: detailsForm.school_type.trim() || null,
        category: detailsForm.category.trim() || null,
        established_year: detailsForm.established_year
          ? Number(detailsForm.established_year)
          : null,
        address: detailsForm.address.trim(),
        city: detailsForm.city.trim(),
        state: detailsForm.state.trim(),
        country: detailsForm.country.trim(),
        pincode: detailsForm.pincode.trim(),
        primary_contact: detailsForm.primary_contact.trim(),
        primary_email: detailsForm.primary_email.trim(),
        alternative_contact: detailsForm.alternative_contact.trim(),
        alternative_email: detailsForm.alternative_email.trim(),
      };
      if (logoRemoved) payload.logo_url = "";
      await schoolsApi.updateSchool(schoolId, payload);
      if (logoFile) {
        try {
          await uploadImage(logoFile, schoolId);
        } catch (uploadError) {
          toast(`School details saved, but its logo could not be uploaded: ${apiErrorMessage(uploadError)}`);
          refetch().catch(() => {});
          onUpdated?.();
          return;
        }
      }
      toast("School details updated");
      setLogoFile(null);
      setLogoRemoved(false);
      setDrawerMode("view");
      refetch().catch(() => {});
      onUpdated?.();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSavingDetails(false);
    }
  }

  async function updateFeatures(key, current) {
    if (savingFeature) return;
    setSavingFeature(true);
    try {
      await schoolsApi.updateFeatures(schoolId, { [key]: !current });
      toast("Feature updated");
      refetch().catch(() => {});
      onUpdated?.();
    } catch (err) {
      // Never claim success when persistence failed.
      toast(apiErrorMessage(err));
    } finally {
      setSavingFeature(false);
    }
  }

  async function updateStatus(newStatus) {
    setStatusSubmitting(true);
    try {
      await schoolsApi.updateStatus(schoolId, newStatus);
      toast(`Status updated to ${newStatus}`);
      setDrawerMode("view");
      refetch().catch(() => {});
      onUpdated?.();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setStatusSubmitting(false);
    }
  }

  async function sendNotification(event) {
    event.preventDefault();
    const message = notificationMessage.trim();
    if (!message) {
      toast("Write a message before sending.");
      return;
    }
    setSavingNotification(true);
    try {
      await notificationsApi.sendNotification(schoolId, {
        type: notificationType,
        message,
      });
      toast("Notification sent");
      setNotificationMessage("");
      refetchNotifications().catch(() => {});
      setActiveTab("history");
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSavingNotification(false);
    }
  }

  async function confirmDelete() {
    if (deleteConfirmation !== school?.name) {
      toast(`Type "${school?.name}" to confirm deletion`);
      return;
    }
    try {
      await schoolsApi.deleteSchool(schoolId);
      toast("School archived and its school accounts deactivated");
      onUpdated?.();
      onClose?.();
    } catch (err) {
      toast(apiErrorMessage(err));
    }
  }

  const schoolLogo = logoRemoved ? "" : logoPreview || resolveMediaUrl(school?.logo_url);
  const panelTitle = drawerMode === "edit"
    ? "Edit School Details"
    : drawerMode === "delete"
      ? "Delete School"
      : drawerMode === "status"
        ? "Change School Status"
        : "School Details";
  const panelSubtitle = drawerMode === "edit"
    ? "Update the school information."
    : drawerMode === "view"
      ? "Complete information about the selected school."
      : undefined;
  const panelIcon = drawerMode === "edit"
    ? <Pencil size={20} aria-hidden="true" />
    : drawerMode === "view"
      ? <Eye size={21} aria-hidden="true" />
      : drawerMode === "delete"
        ? <Trash2 size={20} aria-hidden="true" />
        : <ShieldCheck size={20} aria-hidden="true" />;

  if (loading || error || !school) {
    return (
      <SideDrawer
        title="School Details"
        subtitle="Complete information about the selected school."
        icon={<Eye size={21} aria-hidden="true" />}
        panelClassName={styles.schoolDrawer}
        onClose={closeDrawer}
      >
        {loading && <Spinner />}
        {error && <ErrorBanner message={error} />}
        {!loading && !error && !school && <ErrorBanner message="School not found." />}
      </SideDrawer>
    );
  }

  return (
    <SideDrawer
      title={panelTitle}
      subtitle={panelSubtitle}
      icon={panelIcon}
      panelClassName={styles.schoolDrawer}
      onClose={closeDrawer}
      closeDisabled={statusSubmitting}
      footer={drawerMode === "edit" ? (
        <div className={styles.drawerFooter}>
          <button className="btn ghost" type="button" onClick={cancelEdit} disabled={savingDetails}>
            Cancel
          </button>
          <button
            className="btn primary"
            type="submit"
            form="school-edit-form"
            disabled={savingDetails}
          >
            {savingDetails ? "Saving…" : <><Check size={16} aria-hidden="true" /> Save Changes</>}
          </button>
        </div>
      ) : drawerMode === "delete" ? (
        <div className={styles.drawerFooter}>
          <button className="btn ghost" type="button" onClick={() => setDrawerMode("view")}>Cancel</button>
          <button className="btn danger" type="button" onClick={confirmDelete}>Delete School</button>
        </div>
      ) : drawerMode === "status" ? (
        <div className={styles.drawerFooter}>
          <button
            className="btn ghost"
            type="button"
            onClick={() => setDrawerMode("view")}
            disabled={statusSubmitting}
          >
            Cancel
          </button>
          <button
            className="btn primary"
            type="button"
            disabled={statusSubmitting}
            onClick={() => updateStatus(school.status === "Active" ? "Inactive" : "Active")}
          >
            {statusSubmitting ? "Updating…" : `Confirm ${school.status === "Active" ? "Deactivate" : "Activate"}`}
          </button>
        </div>
      ) : undefined}
    >
      {drawerMode === "view" && (
        <div className={styles.drawerBody}>
          <div className={styles.tabs} role="tablist" aria-label="School details sections">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                id={`school-tab-${tab.key}`}
                className={`${styles.tab} ${activeTab === tab.key ? styles.tabActive : ""}`}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.key}
                aria-controls={`school-panel-${tab.key}`}
                onClick={() => setActiveTab(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <section
            id={`school-panel-${activeTab}`}
            role="tabpanel"
            aria-labelledby={`school-tab-${activeTab}`}
          >
            {activeTab === "overview" && (
              <>
                <section className={styles.sectionCard}>
                  <div className={styles.sectionHeader}>
                    <h3 className={styles.sectionTitle}><Building2 size={19} aria-hidden="true" /> School Information</h3>
                    <button className="btn ghost sm" type="button" onClick={beginEdit}>
                      <Pencil size={14} aria-hidden="true" /> Edit Details
                    </button>
                  </div>
                  <div className={styles.informationLayout}>
                    <div className={styles.informationRows}>
                      {[
                        ["School Name", school.name],
                        ["School Code", school.code],
                        ["Address", school.address],
                        ["City", school.city],
                        ["State", school.state],
                        ["Country", school.country],
                        ["Pincode", school.pincode],
                      ].map(([label, value]) => (
                        <div className={styles.informationRow} key={label}>
                          <span className={styles.informationLabel}>{label}</span>
                          <span className={styles.informationValue}>{display(value)}</span>
                        </div>
                      ))}
                    </div>
                    <div className={styles.logoCard}>
                      <span>School Logo</span>
                      <span className={styles.logoMark}>
                        {school.logo_url ? (
                          <img src={resolveMediaUrl(school.logo_url)} alt={`${school.name} logo`} />
                        ) : schoolInitials(school.name)}
                      </span>
                    </div>
                  </div>
                </section>

                <section className={styles.sectionCard}>
                  <div className={styles.sectionHeader}>
                    <h3 className={styles.sectionTitle}><UserRound size={19} aria-hidden="true" /> Administrator Information</h3>
                  </div>
                  <div className={styles.informationRows}>
                    {[
                      ["Admin First Name", school.first_name],
                      ["Admin Last Name", school.last_name],
                      ["Primary Contact", school.primary_contact],
                      ["Primary Email", school.primary_email],
                      ["Alternate Contact", school.alternative_contact],
                      ["Alternate Email", school.alternative_email],
                    ].map(([label, value]) => (
                      <div className={styles.informationRow} key={label}>
                        <span className={styles.informationLabel}>{label}</span>
                        <span className={styles.informationValue}>{display(value)}</span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className={styles.sectionCard}>
                  <div className={styles.sectionHeader}>
                    <h3 className={styles.sectionTitle}><GraduationCap size={19} aria-hidden="true" /> Reports / Statistics</h3>
                  </div>
                  {statsLoading && <Spinner />}
                  {statsError && <ErrorBanner message={statsError} />}
                  {stats && (
                    <div className={styles.statsGrid}>
                      <div className={styles.statCard}>
                        <span className={styles.statIcon}><UserRound size={18} aria-hidden="true" /></span>
                        <span><strong className={styles.statNumber}>{stats.teachers}</strong><span className={styles.statLabel}>Teachers</span></span>
                      </div>
                      <div className={styles.statCard}>
                        <span className={styles.statIcon}><UsersRound size={18} aria-hidden="true" /></span>
                        <span><strong className={styles.statNumber}>{stats.staff}</strong><span className={styles.statLabel}>Staff</span></span>
                      </div>
                      <div className={styles.statCard}>
                        <span className={styles.statIcon}><GraduationCap size={18} aria-hidden="true" /></span>
                        <span><strong className={styles.statNumber}>{stats.students}</strong><span className={styles.statLabel}>Students</span></span>
                      </div>
                      <div className={styles.statCard}>
                        <span className={styles.statIcon}><UsersRound size={18} aria-hidden="true" /></span>
                        <span><strong className={styles.statNumber}>{stats.parents}</strong><span className={styles.statLabel}>Parents</span></span>
                      </div>
                    </div>
                  )}
                </section>

                <section className={styles.sectionCard}>
                  <div className={styles.sectionHeader}>
                    <h3 className={styles.sectionTitle}><ShieldCheck size={18} aria-hidden="true" /> School Status</h3>
                    <Pill tone={school.status === "Active" ? "ok" : "warn"}>{school.status}</Pill>
                  </div>
                  <div className={styles.drawerFooter}>
                    <button className="btn ghost sm" type="button" onClick={() => setDrawerMode("status")}>
                      {school.status === "Active" ? "Deactivate School" : "Activate School"}
                    </button>
                    <button className="btn danger sm" type="button" onClick={() => {
                      setDeleteConfirmation("");
                      setDrawerMode("delete");
                    }}>
                      <Trash2 size={14} aria-hidden="true" /> Delete School
                    </button>
                  </div>
                </section>

                <details className={styles.sectionCard}>
                  <summary className={styles.sectionTitle}>
                    <CalendarDays size={18} aria-hidden="true" /> School Activity
                  </summary>
                  <div className={styles.historyList}>
                    {auditLoading && <Spinner />}
                    {auditError && <ErrorBanner message={auditError} />}
                    {!auditLoading && !auditError && auditHistory?.length === 0 && (
                      <Empty>No activity recorded yet.</Empty>
                    )}
                    {!auditLoading && !auditError && auditHistory?.map((entry) => (
                      <div className={styles.historyItem} key={entry.audit_id}>
                        <div className={styles.historyMessage}>
                          <strong>{entry.action}</strong>
                          <span className={styles.historyMeta}>
                            {displayDate(entry.created_at)}{entry.actor_username ? ` · ${entry.actor_username}` : ""}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </details>
              </>
            )}

            {activeTab === "features" && (
              <div className={styles.featureList}>
                {FEATURES.map((feature) => {
                  const enabled = school[feature.key] === true;
                  return (
                    <div className={styles.featureRow} key={feature.key}>
                      <span className={styles.featureText}>
                        <span className={styles.featureName}>{feature.label}</span>
                        <span className={styles.featureDescription}>
                          {enabled ? "Enabled for this school" : "Disabled for this school"}
                        </span>
                      </span>
                      <button
                        className={`btn sm ${enabled ? "toggle-on" : "toggle-off"}`}
                        type="button"
                        disabled={savingFeature}
                        aria-pressed={enabled}
                        onClick={() => updateFeatures(feature.key, enabled)}
                      >
                        {savingFeature ? "Saving…" : enabled ? "Enabled" : "Enable"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === "notifications" && (
              <form className={styles.notificationForm} onSubmit={sendNotification}>
                <div className={styles.sectionCard}>
                  <div className={styles.sectionHeader}>
                    <h3 className={styles.sectionTitle}><Mail size={18} aria-hidden="true" /> Send Notification</h3>
                  </div>
                  <div className="field">
                    <label htmlFor="notification-type">Notification Type <span className="required">*</span></label>
                    <Select
                      id="notification-type"
                      value={notificationType}
                      onChange={(event) => setNotificationType(event.target.value)}
                      required
                    >
                      <option value="Dues">Dues</option>
                      <option value="Activation">Activation</option>
                      <option value="General">General</option>
                    </Select>
                  </div>
                  <div className="field">
                    <label htmlFor="notification-message">Message <span className="required">*</span></label>
                    <textarea
                      id="notification-message"
                      value={notificationMessage}
                      onChange={(event) => setNotificationMessage(event.target.value)}
                      maxLength={2000}
                      rows={6}
                      required
                      placeholder="Write the message for this school..."
                    />
                    <span className={styles.featureDescription}>{notificationMessage.length}/2000 characters</span>
                  </div>
                  <p className={styles.featureDescription}>
                    This notification is emailed to the primary and alternate school contact addresses on file.
                  </p>
                </div>
                <div className={styles.drawerFooter}>
                  <button className="btn primary" type="submit" disabled={savingNotification}>
                    <Send size={15} aria-hidden="true" />
                    {savingNotification ? "Sending…" : "Send Notification"}
                  </button>
                </div>
              </form>
            )}

            {activeTab === "history" && (
              <>
                {notificationsError && <ErrorBanner message={notificationsError} />}
                <div className={styles.notificationHistoryFilter}>
                  <input
                    type="search"
                    aria-label="Search notification history"
                    placeholder="Search notifications..."
                    value={notificationQuery}
                    onChange={(event) => setNotificationQuery(event.target.value)}
                  />
                  <Select
                    value={notificationFilter}
                    onChange={(event) => setNotificationFilter(event.target.value)}
                    aria-label="Filter notifications by type"
                  >
                    <option value="">All Types</option>
                    <option value="Dues">Dues</option>
                    <option value="Activation">Activation</option>
                    <option value="General">General</option>
                  </Select>
                  <input
                    type="date"
                    aria-label="Filter notifications by sent date"
                    value={notificationDate}
                    onChange={(event) => setNotificationDate(event.target.value)}
                  />
                </div>
                {notificationsLoading && <Spinner />}
                {!notificationsLoading && !notificationsError && filteredNotifications.length === 0 && (
                  <Empty>No notifications found.</Empty>
                )}
                {!notificationsLoading && filteredNotifications.length > 0 && (
                  <>
                    <div className={styles.historyList}>
                      {notificationPager.pageItems.map((notification) => (
                        <article className={styles.historyItem} key={notification.notification_id}>
                          <div className={styles.historyMessage}>
                            <strong>{notification.type}</strong>
                            <span className={styles.historyMeta}>
                              {displayDate(notification.sent_at)} · {notification.status || "Status unavailable"}
                            </span>
                            <p>{notification.message}</p>
                          </div>
                        </article>
                      ))}
                    </div>
                    <Pagination {...notificationPager} />
                  </>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {drawerMode === "edit" && (
        <form className={styles.drawerBody} id="school-edit-form" onSubmit={saveDetails}>
          <div className={styles.formGrid}>
            <div className="field">
              <label htmlFor="edit-school-name">School Name <span className="required">*</span></label>
              <input
                id="edit-school-name"
                value={detailsForm.name}
                onChange={(event) => updateForm("name", event.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="edit-school-code">School Code <span className="required">*</span></label>
              <input
                id="edit-school-code"
                value={detailsForm.code}
                onChange={(event) => updateForm("code", event.target.value.toUpperCase())}
                required
                minLength={2}
                maxLength={20}
                pattern="[A-Za-z0-9_-]{2,20}"
              />
            </div>
            <div className={`field ${styles.fullRow}`}>
              <label htmlFor="edit-school-address">Address <span className="required">*</span></label>
              <input
                id="edit-school-address"
                value={detailsForm.address}
                onChange={(event) => updateForm("address", event.target.value)}
                required
                maxLength={255}
              />
            </div>
            <div className="field">
              <label htmlFor="edit-school-city">City <span className="required">*</span></label>
              <input
                id="edit-school-city"
                list="edit-school-city-options"
                value={detailsForm.city}
                onChange={(event) => updateLocation("city", event.target.value)}
                required
              />
              <datalist id="edit-school-city-options">
                {cities.map((option) => <option key={option} value={option} />)}
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="edit-school-state">State <span className="required">*</span></label>
              <input
                id="edit-school-state"
                list="edit-school-state-options"
                value={detailsForm.state}
                onChange={(event) => updateLocation("state", event.target.value)}
                required
              />
              <datalist id="edit-school-state-options">
                {states.map((option) => <option key={option} value={option} />)}
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="edit-school-country">Country <span className="required">*</span></label>
              <input
                id="edit-school-country"
                list="edit-school-country-options"
                value={detailsForm.country}
                onChange={(event) => updateLocation("country", event.target.value)}
                required
              />
              <datalist id="edit-school-country-options">
                {countries.map((option) => <option key={option} value={option} />)}
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="edit-school-pincode">
                {isIndia ? "Pincode" : "Postal code"} <span className="required">*</span>
              </label>
              <input
                id="edit-school-pincode"
                value={detailsForm.pincode}
                onChange={(event) => updateForm(
                  "pincode",
                  isIndia
                    ? event.target.value.replace(/\D/g, "").slice(0, 6)
                    : event.target.value.slice(0, 10)
                )}
                required
                inputMode={isIndia ? "numeric" : "text"}
                maxLength={isIndia ? 6 : 10}
                pattern={isIndia ? "[1-9][0-9]{5}" : undefined}
                title={isIndia ? "6-digit Indian PIN code" : "Postal code"}
              />
            </div>
            <div className="field">
              <label htmlFor="edit-primary-contact">Primary Contact <span className="required">*</span></label>
              <input
                id="edit-primary-contact"
                type="tel"
                value={detailsForm.primary_contact}
                onChange={(event) => updateForm("primary_contact", event.target.value)}
                required
                maxLength={15}
              />
            </div>
            <div className="field">
              <label htmlFor="edit-primary-email">Primary Email <span className="required">*</span></label>
              <input
                id="edit-primary-email"
                type="email"
                value={detailsForm.primary_email}
                onChange={(event) => updateForm("primary_email", event.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="edit-alternate-contact">Alternate Contact</label>
              <input
                id="edit-alternate-contact"
                type="tel"
                value={detailsForm.alternative_contact}
                onChange={(event) => updateForm("alternative_contact", event.target.value)}
                maxLength={15}
              />
            </div>
            <div className="field">
              <label htmlFor="edit-alternate-email">Alternate Email</label>
              <input
                id="edit-alternate-email"
                type="email"
                value={detailsForm.alternative_email}
                onChange={(event) => updateForm("alternative_email", event.target.value)}
              />
            </div>

            <div className={`field ${styles.fullRow}`}>
              <label>School Logo</label>
              <div className={styles.sectionCard}>
                <div className={styles.filePreview}>
                  <span className={styles.logoMark}>
                    {schoolLogo ? (
                      <img src={schoolLogo} alt={`${school.name} logo preview`} />
                    ) : schoolInitials(school.name)}
                  </span>
                  <span>{logoFile?.name || (school.logo_url && !logoRemoved ? "Current school logo" : "No logo uploaded")}</span>
                  <button
                    className="btn ghost sm"
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                  >
                    <ImagePlus size={14} aria-hidden="true" /> Replace
                  </button>
                  <input
                    ref={logoInputRef}
                    id="edit-school-logo"
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={handleLogoChange}
                    hidden
                  />
                  {(school.logo_url || logoFile) && !logoRemoved && (
                    <button
                      className="btn ghost sm"
                      type="button"
                      onClick={() => {
                        setLogoFile(null);
                        setLogoRemoved(true);
                      }}
                    >
                      <Trash2 size={14} aria-hidden="true" /> Remove
                    </button>
                  )}
                </div>
                <span className={styles.featureDescription}>PNG or JPG up to 2 MB</span>
              </div>
            </div>

            <details className={`${styles.sectionCard} ${styles.fullRow}`}>
              <summary className={styles.sectionTitle}>Additional School Information</summary>
              <div className={styles.formGrid}>
                <div className="field">
                  <label htmlFor="edit-admin-first-name">Admin First Name</label>
                  <input
                    id="edit-admin-first-name"
                    value={detailsForm.first_name}
                    onChange={(event) => updateForm("first_name", event.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-admin-last-name">Admin Last Name</label>
                  <input
                    id="edit-admin-last-name"
                    value={detailsForm.last_name}
                    onChange={(event) => updateForm("last_name", event.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-school-type">School Type</label>
                  <input
                    id="edit-school-type"
                    value={detailsForm.school_type}
                    onChange={(event) => updateForm("school_type", event.target.value)}
                    maxLength={40}
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-school-category">School Category</label>
                  <input
                    id="edit-school-category"
                    value={detailsForm.category}
                    onChange={(event) => updateForm("category", event.target.value)}
                    maxLength={40}
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-established-year">Establishment Year</label>
                  <input
                    id="edit-established-year"
                    type="number"
                    value={detailsForm.established_year}
                    onChange={(event) => updateForm("established_year", event.target.value)}
                    min={1800}
                    max={2100}
                  />
                </div>
              </div>
            </details>
          </div>
        </form>
      )}

      {drawerMode === "status" && (
        <div className={styles.sectionCard}>
          <p>
            Change <strong>{school.name}</strong> from <strong>{school.status}</strong> to{" "}
            <strong>{school.status === "Active" ? "Inactive" : "Active"}</strong>?
          </p>
          <p className={styles.featureDescription}>
            The current backend treats this as a status label only; changing it does not disable school logins or API access.
          </p>
        </div>
      )}

      {drawerMode === "delete" && (
        <div className={styles.sectionCard}>
          <p>
            Deleting <strong>{school.name}</strong> removes it from active school lists and deactivates its school people and accounts.
            This action cannot be restored through the available API.
          </p>
          <div className="field">
            <label htmlFor="delete-school-confirmation">Type the school name to confirm</label>
            <input
              id="delete-school-confirmation"
              type="text"
              value={deleteConfirmation}
              onChange={(event) => setDeleteConfirmation(event.target.value)}
              placeholder={school.name}
              autoComplete="off"
            />
          </div>
        </div>
      )}
    </SideDrawer>
  );
}
