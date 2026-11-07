import { useCallback, useState } from "react";
import { Plus, X } from "lucide-react";
import TeacherShell from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import GalleryView from "../../components/gallery/GalleryView";

export default function TeacherGallery() {
  const [formOpen, setFormOpen] = useState(false);
  const [stats, setStats] = useState({ itemCount: 0 });
  const onStatsChange = useCallback((next) => setStats(next), []);
  return (
    <TeacherShell>
      <PageHeader
        title="Gallery"
        subtitle="Photos and videos shared with your school community."
        badge={stats.itemCount ? `${stats.itemCount} items` : null}
        action={(
          <button className="btn gold" type="button" onClick={() => setFormOpen((open) => !open)}>
            {formOpen ? (<><X aria-hidden="true" /> Cancel</>) : (<><Plus aria-hidden="true" /> Add to Gallery</>)}
          </button>
        )}
      />
      {/* canUpload: teachers may add to the gallery. canManage: they may edit
          and remove their own uploads — controls appear per item, since
          another teacher's photos stay read-only for them. */}
      <GalleryView canUpload canManage formOpen={formOpen} onFormOpenChange={setFormOpen} onStatsChange={onStatsChange} />
    </TeacherShell>
  );
}
