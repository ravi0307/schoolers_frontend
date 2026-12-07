import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import MasterShell from "../../components/layout/MasterShell";
import { useApi } from "../../hooks/useApi";
import * as schoolsApi from "../../api/schools";
import * as notificationsApi from "../../api/notifications";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Pill, Kpi } from "../../components/ui/Primitives";
import SideDrawer from "../../components/ui/SideDrawer";
import Select from "../../components/ui/Select";
import { apiErrorMessage, resolveMediaUrl } from "../../api/client";
import { FEATURES } from "../../features/registry";
import { LOCATION_DATA, countries } from "../../data/locations";

export default function MasterSchoolDetail() {
  const { schoolId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const { data: school, loading, error, refetch } = useApi(() => schoolsApi.getSchool(schoolId), [schoolId]);
  const { data: stats } = useApi(() => schoolsApi.getStats(schoolId));
  const { data: auditHistory } = useApi(() => schoolsApi.getAudit(schoolId), [schoolId]);

  // Drawer states - only one drawer active at a time
  const [activeDrawer, setActiveDrawer] = useState(null);
  const [detailsDrawerOpen, setDetailsDrawerOpen] = useState(false);
  const [featuresDrawerOpen, setFeaturesDrawerOpen] = useState(false);
  const [notificationDrawerOpen, setNotificationDrawerOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [logoDrawerOpen, setLogoDrawerOpen] = useState(false);
  const [auditDrawerOpen, setAuditDrawerOpen] = useState(false);

  // Form states - detailsForm is always initialized fresh, not persisted across drawer opens
  const [detailsForm, setDetailsForm] = useState({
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
    primary_contact: school.primary_contact || "",
    primary_email: school.primary_email || "",
    alternative_contact: school.alternative_contact || "",
    alternative_email: school.alternative_email || "",
  });
  // Separate draft for logo editor (does not affect detailsForm until Save Logo is clicked)
  const [logoDraftUrl, setLogoDraftUrl] = useState(school.logo_url || "");

  const [savingFeature, setSavingFeature] = useState(false);
  const [notifType, setNotifType] = useState("Dues");
  const [notifMessage, setNotifMessage] = useState("");

  // Re-initialize when school data changes (e.g., navigating back to already-edited school)
  useEffect(() => {
    if (school) {
      setDetailsForm({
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
        primary_contact: school.primary_contact || "",
        primary_email: school.primary_email || "",
        alternative_contact: school.alternative_contact || "",
        alternative_email: school.alternative_email || "",
      });
      setLogoDraftUrl(school.logo_url || "");
    }
  }, [school]);

  const locationData = LOCATION_DATA;
  const states = detailsForm?.country ? Object.keys(locationData?.[detailsForm.country] || {}) : [];
  const cities = detailsForm?.country && detailsForm?.state && locationData?.[detailsForm.country]?.[detailsForm.state]
    ? (locationData?.[detailsForm.country]?.[detailsForm.state] || [])
    : [];
  // Keep non-catalog locations editable (state/city values not in the locationData catalog)

  async function saveDetails(e) {
    e.preventDefault();
    try {
      const result = await schoolsApi.updateSchool(schoolId, detailsForm);
      const login = result.admin_username && result.admin_password
        ? ` — login ${result.admin_username} / ${result.admin_password}`
        : "";
      toast(`School details updated${login}`);
      setDetailsDrawerOpen(false);
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    }
  }

  async function updateFeatures(key, current) {
    if (savingFeature) return;
    setSavingFeature(true);
    try {
      await schoolsApi.updateFeatures(schoolId, { [key]: !current });
      toast("Feature updated");
      refetch();
    } catch (err) {
      // Never claim success when persistence failed
      toast(apiErrorMessage(err));
    } finally {
      setSavingFeature(false);
    }
  }

  async function updateStatus(newStatus) {
    try {
      await schoolsApi.updateStatus(schoolId, newStatus);
      toast(`Status updated to ${newStatus}`);
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    }
  }

  async function saveLogo() {
    const logoUrl = logoDraftUrl.trim();
    if (!logoUrl) {
      toast("Enter a logo URL");
      return;
    }
    try {
      await schoolsApi.updateSchool(schoolId, { logo_url: logoUrl });
      toast("Logo updated");
      setLogoDraftUrl(logoUrl);
      setLogoDrawerOpen(false);
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    }
  }

  async function sendNotification(e) {
    e.preventDefault();
    if (!notifMessage.trim()) {
      toast("Write a message");
      return;
    }
    try {
      await notificationsApi.sendNotification(schoolId, {
        type: notifType,
        message: notifMessage.trim(),
      });
      toast("Notification sent");
      setNotifMessage("");
      setNotificationDrawerOpen(false);
    } catch (err) {
      toast(apiErrorMessage(err));
    }
  }

  async function confirmDelete() {
    const typedName = detailsForm?.name || "";
    if (typedName !== school.name) {
      toast(`Type "${school.name}" to confirm deletion`);
      return;
    }
    try {
      await schoolsApi.deleteSchool(schoolId);
      toast("School deleted successfully");
      navigate("/master/schools");
    } catch (err) {
      toast(apiErrorMessage(err));
    }
  }

  // Open drawer helper that handles stacking (Logo from Details, etc.)
  function openDrawer(drawerName) {
    setActiveDrawer(drawerName);
  }

  function closeActiveDrawer(backTo = null) {
    if (backTo) {
      setActiveDrawer(backTo);
    } else {
      setActiveDrawer(null);
    }
  }

  if (loading) return <MasterShell><Spinner /></MasterShell>;
  if (error) return <MasterShell><ErrorBanner message={error} /></MasterShell>;
  if (!school) return null;

  return (
    <MasterShell>
      <div className="master-detail-header">
        <button className="btn ghost sm master-back-btn" onClick={() => navigate("/master/schools")}>
          ← Back to Schools
        </button>
        <div className="master-detail-heading">
          <div className="scr-title master-detail-title">{school.name}</div>
          <div className="scr-sub master-detail-sub">{school.city}, {school.state}</div>
        </div>
      </div>

      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <Pill tone={school.status === "Active" ? "ok" : "mute"}>{school.status}</Pill>
        {school.status === "Active" ? (
          <button className="btn ghost sm" onClick={() => updateStatus("Inactive")}>
            Deactivate
          </button>
        ) : (
          <button className="btn ghost sm" onClick={() => updateStatus("Active")}>
            Reactivate
          </button>
        )}
        <button className="btn ghost sm" onClick={() => openDrawer("details")}>
          Edit Details
        </button>
      </div>

      {/* Only mount active drawer */}
      {detailsDrawerOpen && (
        <SideDrawer
          title="Edit School Details"
          onClose={() => { setDetailsDrawerOpen(false); setLogoDrawerOpen(false); }}
          footer={
            <div className="cta-row">
              <form id="details-form" onSubmit={saveDetails}>
                <button className="btn primary" type="submit">Save Changes</button>
              </form>
              <button className="btn ghost" type="button" onClick={() => setDetailsDrawerOpen(false)}>Cancel</button>
            </div>
          }
        >
          <form id="details-form" onSubmit={saveDetails}>
            <div className="field">
              <label htmlFor="school-name">School Name <span className="required">*</span></label>
              <input
                id="school-name"
                value={detailsForm?.name || ""}
                onChange={(e) => setDetailsForm({ ...detailsForm, name: e.target.value })}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="school-code">Short Code</label>
              <input
                id="school-code"
                value={detailsForm?.code || ""}
                onChange={(e) => setDetailsForm({ ...detailsForm, code: e.target.value.toUpperCase() })}
                maxLength={20}
                placeholder="e.g. SUNRISE01"
                style={{ textTransform: "uppercase" }}
              />
            </div>
            <div className="grid2">
              <div className="field">
                <label htmlFor="school-type">School Type</label>
                <input
                  id="school-type"
                  value={detailsForm?.school_type || ""}
                  onChange={(e) => setDetailsForm({ ...detailsForm, school_type: e.target.value })}
                  maxLength={40}
                  placeholder="e.g. CBSE"
                />
              </div>
              <div className="field">
                <label htmlFor="school-category">Category</label>
                <input
                  id="school-category"
                  value={detailsForm?.category || ""}
                  onChange={(e) => setDetailsForm({ ...detailsForm, category: e.target.value })}
                  maxLength={40}
                  placeholder="e.g. K-12"
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="established-year">Established Year</label>
              <input
                id="established-year"
                type="number"
                value={detailsForm?.established_year || ""}
                onChange={(e) => setDetailsForm({ ...detailsForm, established_year: e.target.value })}
                min={1800}
                max={2100}
              />
            </div>
            <div className="field">
              <label htmlFor="address">Address</label>
              <textarea
                id="address"
                value={detailsForm?.address || ""}
                onChange={(e) => setDetailsForm({ ...detailsForm, address: e.target.value })}
                rows={3}
              />
            </div>
            <div className="grid2">
              <div className="field">
                <label htmlFor="pincode">Pincode</label>
                <input
                  id="pincode"
                  value={detailsForm?.pincode || ""}
                  onChange={(e) => setDetailsForm({ ...detailsForm, pincode: e.target.value })}
                  inputMode="numeric"
                />
              </div>
              <div className="field">
                <label htmlFor="country">Country</label>
                <Select
                  id="country"
                  value={detailsForm?.country || ""}
                  onChange={(e) => setDetailsForm({ ...detailsForm, country: e.target.value, state: "", city: "" })}
                  aria-label="Country"
                >
                  <option value="">Select country</option>
                  {countries.map((country) => (
                    <option key={country} value={country}>{country}</option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="grid2">
              <div className="field">
                <label htmlFor="state">State</label>
                <Select
                  id="state"
                  value={detailsForm?.state || ""}
                  onChange={(e) => setDetailsForm({ ...detailsForm, state: e.target.value, city: "" })}
                  disabled={!states.length}
                  aria-label="State"
                >
                  <option value="">Select state</option>
                  {states.map((state) => (
                    <option key={state} value={state}>{state}</option>
                  ))}
                </Select>
              </div>
              <div className="field">
                <label htmlFor="city">City</label>
                <Select
                  id="city"
                  value={detailsForm?.city || ""}
                  onChange={(e) => setDetailsForm({ ...detailsForm, city: e.target.value })}
                  disabled={!cities.length}
                  aria-label="City"
                >
                  <option value="">Select city</option>
                  {cities.map((city) => (
                    <option key={city} value={city}>{city}</option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="grid2">
              <div className="field">
                <label htmlFor="primary-contact">Primary Contact</label>
                <input
                  id="primary-contact"
                  type="tel"
                  value={detailsForm?.primary_contact || ""}
                  onChange={(e) => setDetailsForm({ ...detailsForm, primary_contact: e.target.value })}
                  inputMode="numeric"
                  maxLength={15}
                />
              </div>
              <div className="field">
                <label htmlFor="primary-email">Primary Email</label>
                <input
                  id="primary-email"
                  type="email"
                  value={detailsForm?.primary_email || ""}
                  onChange={(e) => setDetailsForm({ ...detailsForm, primary_email: e.target.value })}
                />
              </div>
            </div>
            <div className="grid2">
              <div className="field">
                <label htmlFor="alt-contact">Alternate Contact</label>
                <input
                  id="alt-contact"
                  type="tel"
                  value={detailsForm?.alternative_contact || ""}
                  onChange={(e) => setDetailsForm({ ...detailsForm, alternative_contact: e.target.value })}
                  inputMode="numeric"
                  maxLength={15}
                />
              </div>
              <div className="field">
                <label htmlFor="alt-email">Alternate Email</label>
                <input
                  id="alt-email"
                  type="email"
                  value={detailsForm?.alternative_email || ""}
                  onChange={(e) => setDetailsForm({ ...detailsForm, alternative_email: e.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <label>Logo</label>
              <button
                type="button"
                className="btn ghost"
                onClick={() => setLogoDrawerOpen(true)}
              >
                {school.logo_url ? "Change Logo" : "Upload Logo"}
              </button>
            </div>
          </form>
        </SideDrawer>
      )}

      {featuresDrawerOpen && (
        <SideDrawer
          title="Feature Access"
          subtitle="Enable or disable modules for this school"
          onClose={() => setFeaturesDrawerOpen(false)}
        >
          <div className="features-grid">
            {FEATURES.map((f) => (
              <label key={f.key} className="feature-toggle">
                <input
                  type="checkbox"
                  checked={school[f.key] || false}
                  onChange={() => updateFeatures(f.key, school[f.key])}
                />
                <span>{f.label}</span>
              </label>
            ))}
          </div>
        </SideDrawer>
      )}

      {notificationDrawerOpen && (
        <SideDrawer
          title="Send Notification"
          onClose={() => setNotificationDrawerOpen(false)}
          footer={
            <div className="cta-row">
              <button className="btn primary" type="button" onClick={sendNotification}>Send</button>
              <button className="btn ghost" type="button" onClick={() => setNotificationDrawerOpen(false)}>Close</button>
            </div>
          }
        >
          <div className="field">
            <label htmlFor="notif-type">Type</label>
            <Select id="notif-type" value={notifType} onChange={(e) => setNotifType(e.target.value)} aria-label="Type">
              <option value="Dues">Dues</option>
              <option value="Activation">Activation</option>
              <option value="General">General</option>
            </Select>
          </div>
          <div className="field">
            <label htmlFor="notif-message">Message</label>
            <textarea
              id="notif-message"
              value={notifMessage}
              onChange={(e) => setNotifMessage(e.target.value)}
              placeholder="e.g. Your annual dues are pending..."
              rows={4}
            />
          </div>
        </SideDrawer>
      )}

      {deleteConfirmOpen && (
        <SideDrawer
          title="Delete School"
          onClose={() => setDeleteConfirmOpen(false)}
          footer={
            <button className="btn danger" type="button" onClick={confirmDelete}>Delete School</button>
          }
        >
          <div style={{ padding: "var(--space-3) 0" }}>
            <p style={{ marginBottom: "var(--space-2)", color: "var(--color-text-muted)" }}>
              This action performs an <strong>irreversible soft deletion</strong>. The school will be excluded
              from all lists and cannot be restored. This is a permanent operation.
            </p>
            <div className="field">
              <input
                type="text"
                value={detailsForm?.name || school.name}
                onChange={(e) => setDetailsForm({ ...detailsForm, name: e.target.value })}
                style={{ fontWeight: "var(--font-weight-bold)" }}
                placeholder={`Type "${school.name}" to confirm`}
              />
            </div>
          </div>
        </SideDrawer>
      )}

      {logoDrawerOpen && (
        <SideDrawer
          title="Upload School Logo"
          onClose={() => setLogoDrawerOpen(false)}
          footer={
            <div className="cta-row">
              <button className="btn primary" type="button" onClick={saveLogo}>Save Logo</button>
              <button className="btn ghost" type="button" onClick={() => setLogoDrawerOpen(false)}>Cancel</button>
            </div>
          }
        >
          <div className="school-details-logo">
            <img
              src={resolveMediaUrl(logoDraftUrl || school.logo_url)}
              alt={`${school.name} logo`}
              className="school-logo-preview"
            />
          </div>
          <div className="field" style={{ marginTop: "1rem" }}>
            <label htmlFor="logo-url">Logo URL</label>
            <input
              id="logo-url"
              type="text"
              value={logoDraftUrl || ""}
              onChange={(e) => setLogoDraftUrl(e.target.value)}
              placeholder="Paste image URL directly"
            />
          </div>
          <div style={{ marginTop: "1rem", padding: "var(--space-3)", background: "var(--color-neutral-100)", borderRadius: "var(--radius-md)" }}>
            <strong>Tip:</strong> Square images (1:1 ratio) work best. Upload via API for direct file handling.
          </div>
        </SideDrawer>
      )}

      {auditDrawerOpen && (
        <SideDrawer
          title="Activity Log"
          onClose={() => setAuditDrawerOpen(false)}
          footer={
            <div className="cta-row">
              <button className="btn ghost" type="button" onClick={() => setAuditDrawerOpen(false)}>Close</button>
            </div>
          }
        >
          {auditHistory?.length === 0 && (
            <p>No activity recorded yet.</p>
          )}
          {auditHistory?.length > 0 && (
            <div className="audit-log">
              {auditHistory.map((entry) => (
                <div key={entry.audit_id} className="audit-entry">
                  <div className="meta">
                    <span className="timestamp">{new Date(entry.created_at).toLocaleString()}</span>
                    {entry.performed_by && (
                      <span className="performer">by {entry.performed_by}</span>
                    )}
                  </div>
                  <div className="action">{entry.action}</div>
                  {entry.details && (
                    <pre className="details">{JSON.stringify(entry.details, null, 2)}</pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </SideDrawer>
      )}

      {stats && (
        <>
          <div className="section-label">Reports</div>
          <div className="grid4" style={{ marginBottom: 16 }}>
            <Kpi n={stats.teachers} label="Teachers" />
            <Kpi n={stats.staff} label="Staff" />
            <Kpi n={stats.students} label="Students" />
            <Kpi n={stats.parents} label="Parents" />
          </div>
        </>
      )}

      <div className="section-label">Feature Access
        <button className="btn ghost sm" onClick={() => openDrawer("features")}>
          Edit
        </button>
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        {FEATURES.map((f) => (
          <div key={f.key} className="listitem">
            <div className="meta"><b>{f.label}</b></div>
            <button
              className={`btn sm ${school[f.key] ? "toggle-on" : "toggle-off"}`}
              onClick={() => updateFeatures(f.key, school[f.key])}
            >
              {school[f.key] ? "Enabled" : "Disabled"}
            </button>
          </div>
        ))}
      </div>

      <div className="section-label">Actions
        <button className="btn ghost sm" onClick={() => openDrawer("notification")}>
          Send Notification
        </button>
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <button className="btn primary" style={{ marginBottom: "1rem" }} onClick={() => openDrawer("audit")}>
          View Activity Log
        </button>
        <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>
          Recent changes, feature toggles, and notifications. Click to view full audit history.
        </div>
      </div>

      <button className="btn danger block" onClick={() => openDrawer("delete")}>Delete School</button>
    </MasterShell>
  );
}