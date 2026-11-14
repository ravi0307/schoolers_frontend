import { useState, useMemo } from "react";
import { Users, AlertTriangle, CheckCircle, ArrowRight, Target, GraduationCap } from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import * as peopleApi from "../../api/people";
import * as marksApi from "../../api/marks";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty, Pill } from "../../components/ui/Primitives";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import { apiErrorMessage, friendlyApiMessage } from "../../api/client";
import SummaryCard from "../../components/reports/SummaryCard";
import styles from "./AdminPromotion.module.css";

/**
 * Promotion and carry-forward: founding-year reconciliation, bulk moves
 * with preview and transactional commit, subject offerings per class, and
 * per-student subject enrollment. History is never rewritten: promotion
 * writes enrollment rows and updates the class cache in one transaction.
 * Eligibility is administrative — no pass/fail rule runs on marks.
 */

export default function AdminPromotion() {
  const years = useApi(() => academicsApi.listAcademicYears(), []);
  const classes = useApi(() => academicsApi.listClasses(), []);
  const subjects = useApi(() => academicsApi.listSubjects(), []);
  const batches = useApi(() => peopleApi.listPromotionBatches(), []);
  const [sourceYear, setSourceYear] = useState("");
  const [targetYear, setTargetYear] = useState("");
  const [classMap, setClassMap] = useState({});
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [offerClass, setOfferClass] = useState("");
  const [enrollStudent, setEnrollStudent] = useState("");
  const [enrollYear, setEnrollYear] = useState("");
  const [batchDetail, setBatchDetail] = useState(null);
  const [soloClass, setSoloClass] = useState("");
  const [soloStudent, setSoloStudent] = useState("");
  const [soloOutcome, setSoloOutcome] = useState("promoted");
  const [soloDest, setSoloDest] = useState("");
  const toast = useToast();

  const offerings = useApi(
    () => (offerClass ? academicsApi.listClassOfferings(offerClass) : Promise.resolve([])),
    [offerClass]
  );
  const studentSubjects = useApi(
    () => (enrollStudent && enrollYear
      ? academicsApi.listStudentSubjects(enrollStudent, enrollYear)
      : Promise.resolve([])),
    [enrollStudent, enrollYear]
  );
  const soloStudents = useApi(
    () => (soloClass ? peopleApi.listStudents({ class_id: Number(soloClass) }) : Promise.resolve([])),
    [soloClass]
  );
  const soloRecord = useApi(
    () => (soloStudent
      ? marksApi.studentResults(Number(soloStudent), {})
      : Promise.resolve(null)),
    [soloStudent]
  );

  async function run(action, message) {
    setBusy(true);
    try {
      const out = await action();
      toast(message);
      batches.refetch();
      offerings.refetch();
      studentSubjects.refetch();
      return out;
    } catch (err) {
      toast(friendlyApiMessage(apiErrorMessage(err)));
      return null;
    } finally {
      setBusy(false);
    }
  }

  const className = (id) => (classes.data || []).find((c) => String(c.class_id) === String(id))?.name || `#${id}`;
  const subjectName = (id) => (subjects.data || []).find((s) => String(s.subject_id) === String(id))?.name || `#${id}`;

  // Compute promotion preview summary stats
  const previewSummary = useMemo(() => {
    if (!preview) return { proposed: 0, exceptions: 0, alreadyDone: 0, promoted: 0, retained: 0, enrolled: 0, transferred: 0, withdrawn: 0 };
    return {
      proposed: preview.proposed?.length || 0,
      exceptions: preview.exceptions?.length || 0,
      alreadyDone: preview.already_done?.length || 0,
      promoted: (preview.proposed || []).filter((r) => r.suggested_status === "promoted").length,
      retained: (preview.proposed || []).filter((r) => r.suggested_status === "retained").length,
      enrolled: (preview.proposed || []).filter((r) => r.suggested_status === "enrolled").length,
      transferred: (preview.proposed || []).filter((r) => r.suggested_status === "transferred").length,
      withdrawn: (preview.proposed || []).filter((r) => r.suggested_status === "withdrawn").length,
    };
  }, [preview]);

  async function doPreview() {
    if (!targetYear) {
      toast("Choose the target year first");
      return;
    }
    setBusy(true);
    try {
      const map = Object.entries(classMap)
        .filter(([, to]) => to)
        .map(([from_class_id, to_class_id]) => ({ from_class_id: Number(from_class_id), to_class_id: Number(to_class_id) }));
      if (!map.length && sourceYear) {
        toast("Map at least one class (from → to) before previewing");
        setBusy(false);
        return;
      }
      const out = await peopleApi.previewPromotion({
        source_year_id: sourceYear ? Number(sourceYear) : null,
        target_year_id: Number(targetYear),
        class_map: map,
      });
      setPreview(out);
      const suffix = out.exceptions?.length ? ` · ${out.exceptions.length} need attention` : "";
      toast(`Preview ready: ${out.proposed?.length || 0} proposed${suffix}`);
    } catch (err) {
      toast(friendlyApiMessage(apiErrorMessage(err)));
    } finally {
      setBusy(false);
    }
  }

  async function doCommit() {
    if (!targetYear) {
      toast("Choose the target year first");
      return;
    }
    if (!preview?.proposed?.length) {
      toast("Preview first — nothing to commit");
      return;
    }
    const key = `promotion-${targetYear}-${Date.now()}`;
    const out = await run(
      () => peopleApi.commitPromotion({
        source_year_id: sourceYear ? Number(sourceYear) : null,
        target_year_id: Number(targetYear),
        assignments: preview.proposed
          .filter((r) => r.to_class_id)
          .map((r) => ({
            student_id: r.student_id,
            to_class_id: r.to_class_id,
            status: r.suggested_status,
          })),
        idempotency_key: key,
      }),
      "Promotion committed transactionally"
    );
    if (out) {
      setPreview(null);
      setBatchDetail(out.batch_id);
    }
  }

  async function doSoloPromote() {
    if (!targetYear) {
      toast("Choose the target year first");
      return;
    }
    if (!soloStudent) {
      toast("Choose a class and a student to promote");
      return;
    }
    const needsClass = soloOutcome === "promoted" || soloOutcome === "retained" || soloOutcome === "new" || soloOutcome === "enrolled";
    if (needsClass && !soloDest) {
      toast("Choose the destination class for this outcome");
      return;
    }
    const out = await run(
      () => peopleApi.commitPromotion({
        source_year_id: null,
        target_year_id: Number(targetYear),
        assignments: [{
          student_id: Number(soloStudent),
          to_class_id: needsClass ? Number(soloDest) : null,
          status: soloOutcome,
        }],
        idempotency_key: `solo-${soloStudent}-${targetYear}-${soloOutcome}-${needsClass ? soloDest : "none"}`,
      }),
      "Promotion saved — see batch history below"
    );
    if (out) setBatchDetail(out.batch_id);
  }

  return (
    <AdminShell>
      <PageHeader title="Promotion" subtitle="Preview, commit, reconcile, enroll" />
      {years.loading && <Spinner />}
      <ErrorBanner message={friendlyApiMessage(years.error || classes.error || batches.error)} />
      {!years.loading && !years.error && (
        <>
          {/* Summary Cards */}
          {preview && (
            <div className="summary-grid">
              <SummaryCard
                icon={Users}
                title="Proposed"
                value={previewSummary.proposed}
                subtitle="Students to move"
              />
              <SummaryCard
                icon={CheckCircle}
                title="Promoted"
                value={previewSummary.promoted}
                tone="ok"
                subtitle="Move to next class"
              />
              <SummaryCard
                icon={Target}
                title="Retained"
                value={previewSummary.retained}
                subtitle="Stay in same class"
              />
              <SummaryCard
                icon={ArrowRight}
                title="Enrolled"
                value={previewSummary.enrolled}
                subtitle="Founding reconciliation"
              />
              <SummaryCard
                icon={AlertTriangle}
                title="Exceptions"
                value={previewSummary.exceptions}
                tone="warning"
                subtitle="Need attention"
              />
              <SummaryCard
                icon={GraduationCap}
                title="Transferred/Withdrawn"
                value={previewSummary.transferred + previewSummary.withdrawn}
                subtitle="Exit outcomes"
              />
            </div>
          )}

          <div className="card">
            <div className="section-label">Promotion preview</div>
            <div className="meta">
              <span>
                <b>Eligibility is not calculated.</b> No pass/fail rule runs on marks or
                attendance — every move here is an explicit administrative decision you
                review and confirm. Leave the source year empty for founding-year
                reconciliation: every active student is proposed into their current class.
              </span>
            </div>
            <div className="grid2">
              <div className="field">
                <label>Source year (optional)</label>
                <Select value={sourceYear} onChange={(e) => setSourceYear(e.target.value)} aria-label="Source year">
                  <option value="">None (founding reconciliation)</option>
                  {(years.data || []).map((y) => <option key={y.year_id} value={y.year_id}>{y.name}</option>)}
                </Select>
              </div>
              <div className="field">
                <label>Target year</label>
                <Select value={targetYear} onChange={(e) => setTargetYear(e.target.value)} aria-label="Target year">
                  <option value="">Select target year</option>
                  {(years.data || []).map((y) => <option key={y.year_id} value={y.year_id}>{y.name}</option>)}
                </Select>
              </div>
            </div>
            <div className="section-label">Class mapping (from → to)</div>
            <div className={styles.mappingTable}>
              <div className={styles.mappingHeader}>
                <span className={`${styles.mappingCol} ${styles.from}`}>From Class</span>
                <span className={`${styles.mappingCol} ${styles.to}`}>To Class</span>
                <span className={`${styles.mappingCol} ${styles.status}`}>Status</span>
                <span className={`${styles.mappingCol} ${styles.students}`}>Students</span>
              </div>
              {(classes.data || []).map((c) => {
                const toClassId = classMap[c.class_id] || "";
                const toClass = toClassId ? (classes.data || []).find((t) => String(t.class_id) === String(toClassId)) : null;
                const proposedForThis = preview?.proposed?.filter((r) => String(r.from_class_id) === String(c.class_id)) || [];
                const exceptionForThis = preview?.exceptions?.filter((x) => String(x.from_class_id) === String(c.class_id)) || [];
                const studentCount = proposedForThis.length;
                const status = !toClassId ? "exception" : toClassId === String(c.class_id) ? "retained" : "promoted";
                const statusLabel = !toClassId ? "Exception" : toClassId === String(c.class_id) ? "Retained" : "Promoted";
                const statusTone = !toClassId ? "warning" : toClassId === String(c.class_id) ? "mute" : "ok";
                return (
                  <div key={c.class_id} className={styles.mappingRow}>
                    <span className={`${styles.mappingCol} ${styles.from}`}><b>{c.name}</b></span>
                    <span className={`${styles.mappingCol} ${styles.to}`}>
                      <Select
                        value={toClassId}
                        onChange={(e) => setClassMap({ ...classMap, [c.class_id]: e.target.value })}
                        aria-label={`Target class for ${c.name}`}
                      >
                        <option value="">No move (exception)</option>
                        {(classes.data || []).map((t) => <option key={t.class_id} value={t.class_id}>{t.name}</option>)}
                      </Select>
                    </span>
                    <span className={`${styles.mappingCol} ${styles.status}`}>
                      <Pill tone={statusTone}>{statusLabel}</Pill>
                    </span>
                    <span className={`${styles.mappingCol} ${styles.students}`}>{studentCount} student{studentCount !== 1 ? "s" : ""}</span>
                  </div>
                );
              })}
            </div>
            <div className="meta">
              {preview && (
                <span>
                  Committing to <b>{(years.data || []).find((y) => y.year_id === Number(targetYear))?.name || `year #${targetYear}`}</b>
                  {" · "}
                  {Object.values(classMap).filter(Boolean).length} class mapping(s)
                  {" · "}
                  {preview.proposed?.length || 0} student(s) — review the proposal below first.
                </span>
              )}
            </div>
            <div className="meta">
              <button className="btn primary sm" disabled={busy} onClick={doPreview}>Preview</button>
              <button
                className="btn primary sm"
                disabled={busy || !preview || !targetYear}
                onClick={doCommit}
              >
                Commit promotion
              </button>
            </div>
          </div>

          <div className="card">
            <div className="section-label">Promote one student</div>
            <div className="meta">
              <span>
                Individual decision: pick the student, review their current class and
                published results, choose the outcome, and confirm. Same validation and
                audit trail as a batch — one enrollment row, one receipt.
              </span>
            </div>
            <div className="grid2">
              <div className="field">
                <label>Target year</label>
                <Select value={targetYear} onChange={(e) => setTargetYear(e.target.value)} aria-label="Target year for single promotion">
                  <option value="">Select target year</option>
                  {(years.data || []).map((y) => <option key={y.year_id} value={y.year_id}>{y.name}</option>)}
                </Select>
              </div>
              <div className="field">
                <label>Current class</label>
                <Select value={soloClass} onChange={(e) => { setSoloClass(e.target.value); setSoloStudent(""); setSoloDest(""); }} aria-label="Student's current class">
                  <option value="">Select class</option>
                  {(classes.data || []).map((c) => <option key={c.class_id} value={c.class_id}>{c.name}</option>)}
                </Select>
              </div>
              <div className="field">
                <label>Student</label>
                <Select value={soloStudent} onChange={(e) => setSoloStudent(e.target.value)} aria-label="Student to promote" disabled={!soloClass || (soloStudents.data || []).length === 0}>
                  <option value="">Select student</option>
                  {(soloStudents.data || []).map((s) => <option key={s.student_id} value={s.student_id}>{s.name} ({s.admission_no})</option>)}
                </Select>
              </div>
              <div className="field">
                <label>Outcome</label>
                <Select value={soloOutcome} onChange={(e) => { setSoloOutcome(e.target.value); setSoloDest(""); }} aria-label="Promotion outcome">
                  <option value="promoted">Promoted → next class</option>
                  <option value="retained">Retained → same class</option>
                  <option value="transferred">Transferred out</option>
                  <option value="withdrawn">Withdrawn</option>
                </Select>
              </div>
              {(soloOutcome === "promoted" || soloOutcome === "retained") && (
                <div className="field">
                  <label>Destination class</label>
                  <Select value={soloDest} onChange={(e) => setSoloDest(e.target.value)} aria-label="Destination class" disabled={!soloClass}>
                    <option value="">Select destination class</option>
                    {(classes.data || [])
                      .filter((c) => soloOutcome === "retained" || String(c.class_id) !== String(soloClass))
                      .map((c) => <option key={c.class_id} value={c.class_id}>{c.name}</option>)}
                  </Select>
                </div>
              )}
            </div>
            {soloStudent && (
              <div className="meta">
                <span>
                  Current class: <b>{className((soloStudents.data || []).find((s) => String(s.student_id) === String(soloStudent))?.class_id)}</b>
                  {" · "}
                  {(() => {
                    const agg = soloRecord.data?.aggregate;
                    if (!agg || soloRecord.loading) return "published results: …";
                    if (agg.scope === "grade-only") return "grade-based results — no numeric totals";
                    if (!agg.possible) return "no published results yet";
                    return `published results: ${agg.obtained}/${agg.possible} · ${agg.percentage}%${agg.incomplete ? " (incomplete)" : ""}`;
                  })()}
                </span>
              </div>
            )}
            <div className="meta">
              <button className="btn primary sm" disabled={busy || !soloStudent} onClick={doSoloPromote}>
                Save promotion
              </button>
            </div>
          </div>

          {preview && (
            <div className="card">
              <div className="section-label">
                Proposed ({preview.proposed?.length || 0}) · Exceptions ({preview.exceptions?.length || 0}) · Already done ({preview.already_done?.length || 0})
              </div>
              <div className="meta">
                <span>
                  Statuses: <b>promoted</b> → moves to the mapped class ·{" "}
                  <b>retained</b> → stays in the same class ·{" "}
                  <b>enrolled</b> → founding-year reconciliation (same class).
                  No student is passed or failed automatically.
                </span>
              </div>
              {(preview.proposed || []).slice(0, 50).map((r) => (
                <div key={r.student_id} className="meta">
                  <span>{r.student_name}: {className(r.from_class_id)} → {className(r.to_class_id)} ({r.suggested_status})</span>
                </div>
              ))}
              {(preview.proposed || []).length > 50 && (
                <div className="meta"><span>…and {preview.proposed.length - 50} more (all commit together)</span></div>
              )}
              {(preview.exceptions || []).map((x) => (
                <div key={x.student_id} className="meta">
                  <span>Needs attention: student #{x.student_id} — {x.reason}</span>
                </div>
              ))}
            </div>
          )}

          <div className="card">
            <div className="section-label">Batches</div>
            {!batches.error && !(batches.data || []).length && <Empty>No promotions yet.</Empty>}
            {(batches.data || []).map((b) => (
              <div key={b.batch_id} className="listitem">
                <div className="meta">
                  <b>Batch #{b.batch_id}</b>
                  <span>
                    applied {b.applied} · {b.status}
                    {" · "}target {(years.data || []).find((y) => y.year_id === b.target_year_id)?.name || `year #${b.target_year_id}`}
                  </span>
                </div>
                <button className="btn sm" onClick={() => setBatchDetail(batchDetail === b.batch_id ? null : b.batch_id)}>
                  {batchDetail === b.batch_id ? "Close" : "Receipt"}
                </button>
              </div>
            ))}
            {batchDetail && (
              <BatchReceipt batchId={batchDetail} batches={batches.data || []} years={years.data || []} />
            )}
          </div>

          <div className="card">
            <div className="section-label">Subject offerings per class</div>
            <div className="field">
              <label>Class</label>
              <Select value={offerClass} onChange={(e) => setOfferClass(e.target.value)} aria-label="Offering class">
                <option value="">Select class</option>
                {(classes.data || []).map((c) => <option key={c.class_id} value={c.class_id}>{c.name}</option>)}
              </Select>
            </div>
            {(offerings.data || []).map((o) => (
              <div key={o.subject_id} className="listitem">
                <div className="meta"><b>{o.subject_name || subjectName(o.subject_id)}</b><span>{o.is_required ? "required" : "optional"}</span></div>
                <button
                  className="btn sm"
                  disabled={busy}
                  onClick={() => run(
                    () => academicsApi.deleteClassOffering(offerClass, o.subject_id),
                    "Offering removed (blocked while sessions use it)"
                  )}
                >
                  Remove
                </button>
              </div>
            ))}
            <OfferForm
              classes={classes.data || []}
              subjects={subjects.data || []}
              offerClass={offerClass}
              busy={busy}
              onAdd={(subjectId, required) => run(
                () => academicsApi.setClassOffering(offerClass, { subject_id: Number(subjectId), is_required: required }),
                "Offering saved"
              )}
            />
            <div className="meta"><span>Classes without offerings keep legacy behavior; entry checks apply once offerings exist.</span></div>
          </div>

          <div className="card">
            <div className="section-label">Student subject enrollment</div>
            <div className="grid2">
              <div className="field">
                <label>Student ID</label>
                <input value={enrollStudent} onChange={(e) => setEnrollStudent(e.target.value)} placeholder="e.g. 12" />
              </div>
              <div className="field">
                <label>Year</label>
                <Select value={enrollYear} onChange={(e) => setEnrollYear(e.target.value)} aria-label="Enrollment year">
                  <option value="">Select year</option>
                  {(years.data || []).map((y) => <option key={y.year_id} value={y.year_id}>{y.name}</option>)}
                </Select>
              </div>
            </div>
            {(studentSubjects.data || []).map((s) => (
              <div key={`${s.subject_id}-${s.academic_year_id}`} className="listitem">
                <div className="meta">
                  <b>{s.subject_name || subjectName(s.subject_id)}</b>
                  <span>{s.state}{s.is_optional ? " · optional" : ""}</span>
                </div>
                {s.state === "enrolled" && (
                  <button
                    className="btn sm"
                    disabled={busy}
                    onClick={() => run(
                      () => peopleApi.updateStudentSubject(s.student_id, s.subject_id, { state: "dropped" }),
                      "Subject dropped (history kept)"
                    )}
                  >
                    Drop
                  </button>
                )}
              </div>
            ))}
            <EnrollForm
              subjects={subjects.data || []}
              busy={busy}
              onEnroll={(subjectId, optional) => {
                if (!enrollStudent || !enrollYear) {
                  toast("Enter a student ID and year first");
                  return;
                }
                run(
                  () => peopleApi.enrollStudentSubject(enrollStudent, {
                    subject_id: Number(subjectId),
                    year_id: Number(enrollYear),
                    is_optional: optional,
                  }),
                  "Student enrolled"
                );
              }}
            />
            <div className="meta"><span>Students with no enrollment rows keep legacy behavior. Non-enrolled subjects are never scored as zero.</span></div>
          </div>
        </>
      )}
    </AdminShell>
  );
}

function BatchReceipt({ batchId, batches, years }) {
  const detail = useApi(() => peopleApi.getPromotionBatch(batchId), [batchId]);
  const meta = (batches || []).find((b) => b.batch_id === batchId);
  const yearName = (id) => (years || []).find((y) => y.year_id === id)?.name || `year #${id}`;
  if (detail.loading) return <Spinner />;
  if (detail.error) return <ErrorBanner message={friendlyApiMessage(detail.error)} />;
  const rows = detail.data?.rows || [];
  const counts = {};
  for (const r of rows) counts[r.status] = (counts[r.status] || 0) + 1;
  const breakdown = Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(" · ");
  return (
    <div className="meta">
      <span>
        Batch #{detail.data?.batch_id}
        {meta ? ` → ${yearName(meta.target_year_id)}` : ""}: {detail.data?.applied} applied
        {breakdown ? ` (${breakdown})` : ""}
        {detail.data?.duplicate_receipt ? " · duplicate request, no new writes" : ""}
      </span>
      <span>
        Rows are transactional: every listed student moved in one commit; prior-class history and marks are untouched.
      </span>
    </div>
  );
}

function OfferForm({ subjects, offerClass, busy, onAdd }) {
  const [subjectId, setSubjectId] = useState("");
  const [required, setRequired] = useState(true);
  if (!offerClass) return null;
  return (
    <form
      className="grid2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!subjectId) return;
        onAdd(subjectId, required);
        setSubjectId("");
      }}
    >
      <div className="field">
        <label>Subject</label>
        <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} aria-label="Offered subject">
          <option value="">Select subject</option>
          {subjects.map((s) => <option key={s.subject_id} value={s.subject_id}>{s.name}</option>)}
        </Select>
      </div>
      <div className="field">
        <label><input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} /> Required</label>
      </div>
      <div className="field"><label>&nbsp;</label><button className="btn primary" disabled={busy || !subjectId}>Offer subject</button></div>
    </form>
  );
}

function EnrollForm({ subjects, busy, onEnroll }) {
  const [subjectId, setSubjectId] = useState("");
  const [optional, setOptional] = useState(false);
  return (
    <form
      className="grid2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!subjectId) return;
        onEnroll(subjectId, optional);
        setSubjectId("");
      }}
    >
      <div className="field">
        <label>Subject</label>
        <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} aria-label="Enroll subject">
          <option value="">Select subject</option>
          {subjects.map((s) => <option key={s.subject_id} value={s.subject_id}>{s.name}</option>)}
        </Select>
      </div>
      <div className="field">
        <label><input type="checkbox" checked={optional} onChange={(e) => setOptional(e.target.checked)} /> Optional</label>
      </div>
      <div className="field"><label>&nbsp;</label><button className="btn primary" disabled={busy || !subjectId}>Enroll</button></div>
    </form>
  );
}
