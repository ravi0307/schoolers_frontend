import { useCallback, useState } from "react";
import PageHeader from "../../components/ui/PageHeader";
import GalleryView from "../../components/gallery/GalleryView";

export default function ParentGallery() {
  const [stats, setStats] = useState({ itemCount: 0 });
  const onStatsChange = useCallback((next) => setStats(next), []);
  return (
    <>
      <PageHeader
        title="Gallery"
        subtitle="Photos and videos shared with your school community."
        badge={stats.itemCount ? `${stats.itemCount} items` : null}
      />
      <GalleryView empty="No gallery photos or videos have been shared yet." onStatsChange={onStatsChange} />
    </>
  );
}
