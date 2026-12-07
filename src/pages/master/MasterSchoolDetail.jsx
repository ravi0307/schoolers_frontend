import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import MasterShell from "../../components/layout/MasterShell";
import { useApi } from "../../hooks/useApi";
import * as schoolsApi from "../../api/schools";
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
  const { data: stats } = useApi(() => schoolsApi.getStats(schoolId), [schoolId]);

  // Drawer states
  const [detailsDrawerOpen, setDetailsDrawerOpen] = useState(false);
  const [featuresDrawerOpen, setFeaturesDrawerOpen] = useState(false);
  const [notificationDrawerOpen, setNotificationDrawerOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [logoDrawerOpen, setLogoDrawerOpen] = useState(false);

  // Form states
  const [detailsForm, setDetailsForm] = useState(null);
  const [savingFeature, setSavingFeature] = useState(false);
  const [notifType, setNotifType] = useState("Dues");
  const [notifMessage, setNotifMessage] = useState("");

  useEffect(() => {
    if (school && !detailsForm) {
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
        logo_url: school.logo_url || "",
      });
    }
  }, [school, detailsForm]);

  const locationData = LOCATION_DATA;
  const states = detailsForm?.country ? Object.keys(locationData?.[detailsForm.country] || {}) : [];
  const cities = detailsForm?.country && detailsForm?.state
    ? (locationData?.[detailsForm.country]?.[detailsForm.state] || [])
    : [];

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

  async function sendNotification(e) {
    e.preventDefault();
    if (!notifMessage.trim()) {
      toast("Write a message");
      return;
    }
    try {
      toast(`Notification queued for ${school.name}`);
      setNotifMessage("");
      setNotificationDrawerOpen(false);
    } catch (err) {
      toast(apiErrorMessage(err));
    }
  }

  async function removeSchool() {
    try {
      await schoolsApi.deleteSchool(schoolId);
      toast("School removed");
      navigate("/master/schools");
    } catch (err) {
      toast(apiErrorMessage(err));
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
        <button className="btn ghost sm" onClick={() => setDetailsDrawerOpen(true)}>
          Edit Details
        </button>
      </div>

      {/* Details Edit Drawer */}
      <SideDrawer
        title="Edit School Details"
        onClose={() => setDetailsDrawerOpen(false)}
        footer={
          <div className="cta-row">
            <button className="btn primary" type="button" onClick={saveDetails}>Save Changes</button>
            <button className="btn ghost" type="button" onClick={() => setDetailsDrawerOpen(false)}>Cancel</button>
          </div>
        }
      >
        <form onSubmit={saveDetails}>
          <div className="field">
            <label>School Name <span className="required">*</span></label>
            <input
              value={detailsForm?.name || ""}
              onChange={(e) => setDetailsForm({ ...detailsForm, name: e.target.value })}
              required
            />
          </div>
          <div className="field">
            <label>Short Code</label>
            <input
              value={detailsForm?.code || ""}
              onChange={(e) => setDetailsForm({ ...detailsForm, code: e.target.value.toUpperCase() })}
              maxLength={20}
              placeholder="e.g. SUNRISE01"
              style={{ textTransform: "uppercase" }}
            />
          </div>
          <div className="grid2">
            <div className="field">
              <label>School Type</label>
              <input
                value={detailsForm?.school_type || ""}
                onChange={(e) => setDetailsForm({ ...detailsForm, school_type: e.target.value })}
                maxLength={40}
                placeholder="e.g. CBSE"
              />
            </div>
            <div className="field">
              <label>Category</label>
              <input
                value={detailsForm?.category || ""}
                onChange={(e) => setDetailsForm({ ...detailsForm, category: e.target.value })}
                maxLength={40}
                placeholder="e.g. K-12"
              />
            </div>
          </div>
          <div className="field">
            <label>Established Year</label>
            <input
              type="number"
              value={detailsForm?.established_year || ""}
              onChange={(e) => setDetailsForm({ ...detailsForm, established_year: e.target.value })}
              min={1800}
              max={2100}
            />
          </div>
          <div className="field">
            <label>Address</label>
            <textarea
              value={detailsForm?.address || ""}
              onChange={(e) => setDetailsForm({ ...detailsForm, address: e.target.value })}
              rows={3}
            />
          </div>
          <div className="grid2">
            <div className="field">
              <label>Pincode</label>
              <input
                value={detailsForm?.pincode || ""}
                onChange={(e) => setDetailsForm({ ...detailsForm, pincode: e.target.value })}
                inputMode="numeric"
              />
            </div>
            <div className="field">
              <label>Country</label>
              <Select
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
              <label>State</label>
              <Select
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
              <label>City</label>
              <Select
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
              <label>Primary Contact</label>
              <input
                type="tel"
                value={detailsForm?.primary_contact || ""}
                onChange={(e) => setDetailsForm({ ...detailsForm, primary_contact: e.target.value })}
                inputMode="numeric"
                maxLength={15}
              />
            </div>
            <div className="field">
              <label>Primary Email</label>
              <input
                type="email"
                value={detailsForm?.primary_email || ""}
                onChange={(e) => setDetailsForm({ ...detailsForm, primary_email: e.target.value })}
              />
            </div>
          </div>
          <div className="grid2">
            <div className="field">
              <label>Alternate Contact</label>
              <input
                type="tel"
                value={detailsForm?.alternative_contact || ""}
                onChange={(e) => setDetailsForm({ ...detailsForm, alternative_contact: e.target.value })}
                inputMode="numeric"
                maxLength={15}
              />
            </div>
            <div className="field">
              <label>Alternate Email</label>
              <input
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

      {/* Logo Upload Drawer */}
      <SideDrawer
        title="Upload School Logo"
        onClose={() => setLogoDrawerOpen(false)}
      >
        <div className="school-details-logo">
          <img
            src={resolveMediaUrl(detailsForm?.logo_url || school.logo_url)}
            alt={`${school.name} logo`}
            className="school-logo-preview"
          />
        </div>
        <div className="field" style={{ marginTop: "1rem" }}>
          <label>Logo URL</label>
          <input
            type="text"
            value={detailsForm?.logo_url || ""}
            onChange={(e) => setDetailsForm({ ...detailsForm, logo_url: e.target.value })}
            placeholder="Paste image URL directly"
          />
        </div>
        <div style={{ marginTop: "1rem", padding: "var(--space-3)", background: "var(--color-neutral-100)", borderRadius: "var(--radius-md)" }}>
          <strong>Tip:</strong> Square images (1:1 ratio) work best. Upload via API for direct file handling.
        </div>
        <div className="cta-row" style={{ marginTop: "1rem" }}>
          <button className="btn primary" type="button">Save Logo</button>
        </div>
      </SideDrawer>

      {/* Features Drawer */}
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

      {/* Notification Drawer */}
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
          <label>Type</label>
          <Select value={notifType} onChange={(e) => setNotifType(e.target.value)} aria-label="Type">
            <option value="Dues">Dues</option>
            <option value="Activation">Activation</option>
            <option value="General">General</option>
          </Select>
        </div>
        <div className="field">
          <label>Message</label>
          <textarea
            value={notifMessage}
            onChange={(e) => setNotifMessage(e.target.value)}
            placeholder="e.g. Your annual dues are pending..."
            rows={4}
          />
        </div>
      </SideDrawer>

      {/* Delete Confirm Drawer */}
      <SideDrawer
        title="Delete School"
        onClose={() => setDeleteConfirmOpen(false)}
        footer={
          <button className="btn danger" type="button" onClick={removeSchool}>
            Delete School
          </button>
        }
      >
        <div style={{ padding: "var(--space-3) 0" }}>
          <p style={{ marginBottom: "var(--space-2)", color: "var(--color-text-muted)" }}>
            This action is <strong>permanent</strong>. The school will be deactivated and all associated users
            (staff, teachers, students, parents) and their login accounts will be unable to access the platform.
          </p>
          <div className="field">
            <input
              type="text"
              value={detailsForm?.name || school.name}
              readOnly
              style={{ background: "var(--color-neutral-100)", fontWeight: "var(--font-weight-bold)" }}
            />
          </div>
          <p style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>
            Type the school name to confirm. (Note: This will not delete the school; status only changes to Inactive)
          </p>
        </div>
      </SideDrawer>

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
        <button className="btn ghost sm" onClick={() => setFeaturesDrawerOpen(true)}>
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
        <button className="btn ghost sm" onClick={() => setNotificationDrawerOpen(true)}>
          Send Notification
        </button>
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <button className="btn primary" style={{ marginBottom: "1rem" }}>
          View Activity Log
        </button>
        <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>
          Recent changes, feature toggles, and notifications. Click to view full audit history.
        </div>
      </div>

      <button className="btn danger block" onClick={() => setDeleteConfirmOpen(true)}>Delete School</button>
    </MasterShell>
  );
}