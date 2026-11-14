import { useState } from "react";
import PilotShell from "../../components/layout/PilotShell";
import PageHeader from "../../components/ui/PageHeader";
import { useApi } from "../../hooks/useApi";
import * as leaveApi from "../../api/leave";
import { useToast } from "../../context/ToastContext";
import { Spinner, Empty, Pill } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import DatePicker from "../../components/ui/DatePicker";
import { apiErrorMessage } from "../../api/client";

export default function PilotLeave() {
  const toast = useToast();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { data, loading, refetch } = useApi(() => leaveApi.listMine(), []);
  const mine = (data || []).filter((l) => l.requester_type === "Pilot");
  const pager = usePagination(mine);

  async function submit(e) {
    e.preventDefault();
    if (!fromDate || !toDate) {
      toast("Pick a start and end date");
      return;
    }
    setSubmitting(true);
    try {
      await leaveApi.createLeave({
        requester_type: "Pilot",
        requester_name: "Me",
        from_date: fromDate,
        to_date: toDate,
        reason,
      });
      toast("Leave request sent");
      setFromDate("");
      setToDate("");
      setReason("");
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PilotShell>
      <PageHeader
        title="Leave Request"
        subtitle="Send a leave request to your school admin for approval."
      />
      <form className="card" onSubmit={submit}>
        <div className="grid2">
          <div className="field"><label>From</label><DatePicker type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="From" /></div>
          <div className="field"><label>To</label><DatePicker type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="To" /></div>
        </div>
        <div className="field"><label>Reason</label><textarea value={reason} onChange={(e) => setReason(e.target.value)} /></div>
        <button className="btn primary" type="submit" disabled={submitting}>
          {submitting ? "Sending..." : "Submit Request"}
        </button>
      </form>

      <div className="section-label">Your requests</div>
      {loading ? <Spinner /> : (
        <div className="card">
          {mine.length ? pager.pageItems.map((l) => (
            <div key={l.leave_id} className="listitem">
              <div className="meta"><b>{l.from_date} → {l.to_date}</b><span>{l.reason}</span></div>
              <Pill tone={l.status === "Approved" ? "ok" : l.status === "Rejected" ? "warn" : "mute"}>{l.status}</Pill>
            </div>
          )) : <Empty>No leave requests yet.</Empty>}
          <Pagination {...pager} />
        </div>
      )}
    </PilotShell>
  );
}