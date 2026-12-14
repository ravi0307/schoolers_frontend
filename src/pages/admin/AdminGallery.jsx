import { useCallback, useState } from "react";
import { Plus, ShieldCheck, X } from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import PageHeader from "../../components/ui/PageHeader";
import GalleryView from "../../components/gallery/GalleryView";
import GalleryApprovalQueue from "../../components/gallery/GalleryApprovalQueue";
import { useApi } from "../../hooks/useApi";
import { pendingGalleryUploads } from "../../api/gallery";
import { asArray } from "../../utils/teacherPortal";

export default function AdminGallery() {
  const [formOpen, setFormOpen] = useState(false);
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [galleryVersion, setGalleryVersion] = useState(0);
  const [stats, setStats] = useState({ itemCount: 0 });
  const onStatsChange = useCallback((next) => setStats(next), []);
  const {
    data: pending,
    loading: pendingLoading,
    error: pendingError,
    refetch: refetchPending,
  } = useApi(() => pendingGalleryUploads(), []);
  const pendingCount = asArray(pending).length;
  return (
    <AdminShell>
      <PageHeader
        title="Gallery"
        subtitle="Photos and videos shared with your school community."
        badge={stats.itemCount ? `${stats.itemCount} items` : null}
        action={(
          <div className="cta-row">
            <button className="btn gold" type="button" onClick={() => setFormOpen((open) => !open)}>
              {formOpen ? (<><X aria-hidden="true" /> Cancel</>) : (<><Plus aria-hidden="true" /> Add to Gallery</>)}
            </button>
            <button className="btn ghost" type="button" onClick={() => setApprovalOpen((open) => !open)}>
              <ShieldCheck aria-hidden="true" />
              {approvalOpen ? "Hide approval queue" : `Review uploads${pendingCount ? ` (${pendingCount})` : ""}`}
            </button>
          </div>
        )}
      />
      {approvalOpen && (
        <GalleryApprovalQueue
          items={pending}
          loading={pendingLoading}
          error={pendingError}
          onRefresh={() => {
            refetchPending();
            setGalleryVersion((version) => version + 1);
          }}
        />
      )}
      {/* Admins may manage any media in their own school, not just their uploads. */}
      <GalleryView canUpload canManage formOpen={formOpen} onFormOpenChange={setFormOpen} onStatsChange={onStatsChange} refreshSignal={galleryVersion} />
    </AdminShell>
  );
}
