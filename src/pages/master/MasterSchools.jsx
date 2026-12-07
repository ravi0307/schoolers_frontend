import { useNavigate } from "react-router-dom";
import MasterShell from "../../components/layout/MasterShell";
import { useApi } from "../../hooks/useApi";
import * as schoolsApi from "../../api/schools";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty, Pill } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import PageHeader from "../../components/ui/PageHeader";
import { apiErrorMessage } from "../../api/client";

export default function MasterSchools() {
  const { data, loading, error, refetch } = useApi(() => schoolsApi.listSchools(), []);
  const toast = useToast();
  const navigate = useNavigate();
  const pager = usePagination(data);

  return (
    <MasterShell>
      <PageHeader
        title="Schools"
        subtitle={data ? `${data.length} schools under management` : ""}
        action={
          <button className="btn gold" type="button" onClick={() => navigate("/master/schools/new")}>
            + Add School
          </button>
        }
      />
      {loading && <Spinner />}
      <ErrorBanner message={error} />
      {!loading && !error && (
        <div className="card">
          {data && data.length ? (
            pager.pageItems.map((s) => (
              <div key={s.school_id} className="listitem" onClick={() => navigate(`/master/schools/${s.school_id}`)} style={{ cursor: "pointer" }}>
                <div className={`avatar ${s.status === "Active" ? "g" : "r"}`}>{s.name[0]}</div>
                <div className="meta">
                  <b>{s.name}</b>
                  <span>{s.city}, {s.state}</span>
                </div>
                <Pill tone={s.status === "Active" ? "ok" : "mute"}>{s.status}</Pill>
              </div>
            ))
          ) : (
            <Empty>No schools yet.</Empty>
          )}
          <Pagination {...pager} />
        </div>
      )}
    </MasterShell>
  );
}