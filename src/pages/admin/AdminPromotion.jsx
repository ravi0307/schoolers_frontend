import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Download,
  Eye,
  GraduationCap,
  History,
  Info,
  Layers,
  Search,
  Settings,
  Target,
  Users,
  X,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import * as peopleApi from "../../api/people";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner } from "../../components/ui/Primitives";
import Select from "../../components/ui/Select";
import { apiErrorMessage, friendlyApiMessage } from "../../api/client";

import styles from "./AdminPromotion.module.css";

const BATCH_PAGE_SIZE = 10;

const OPTION_DEFS = [
  ["createEnrollment", "create_enrollment", "Create next class enrollment for promoted students"],
  ["carryForwardElectives", "carry_forward_electives", "Carry forward elective subject selections"],
  ["keepRecords", "keep_records", "Keep previous academic records for reference"],
  ["notifyParents", "notify_parents", "Notify parents after promotion"],
];

const OUTCOMES = [
  ["promoted", "Promoted — move to the next class"],
  ["retained", "Retained — stay in the same class"],
  ["transferred", "Transferred out"],
  ["withdrawn", "Withdrawn"],
];

const numberFormat = new Intl.NumberFormat("en-US");

function formatNumber(value) {
  return numberFormat.format(Number(value) || 0);
}

function percent(part, total) {
  if (!total) return "0%";
  return `${((Number(part) || 0) / total * 100).toFixed(1)}%`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function naturalClassSort(a, b) {
  return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
}

function suggestClassMap(classes) {
  const sorted = [...classes].sort(naturalClassSort);
  const map = {};
  sorted.forEach((cls, index) => {
    map[cls.class_id] = sorted[index + 1]?.class_id ?? cls.class_id;
  });
  return map;
}

function toServerOptions(options) {
  return Object.fromEntries(OPTION_DEFS.map(([key, serverKey]) => [serverKey, Boolean(options[key])]));
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  // Prefix leading =/+/-/@ with ' to neutralize spreadsheet formula injection.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function DrawerShell({ title, subtitle, onClose, footer, size = "", children }) {
  return (
    <>
      <div className={styles.drawerOverlay} onClick={onClose} aria-hidden="true" />
      <aside
        className={`${styles.drawer} ${size === "wide" ? styles.drawerWide : ""}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className={styles.drawerHeader}>
          <div>
            <h2 className={styles.drawerTitle}>{title}</h2>
            {subtitle && <p className={styles.drawerSub}>{subtitle}</p>}
          </div>
          <button type="button" className={styles.drawerClose} onClick={onClose} aria-label="Close drawer">
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className={styles.drawerBody}>{children}</div>
        {footer && <footer className={styles.drawerFooter}>{footer}</footer>}
      </aside>
    </>
  );
}

/**
 * Promotion dashboard: preview and confirm a bulk promotion, promote a single
 * student with mandatory remarks, review batch history, and enrol students in
 * destination subjects. Every view/edit interaction opens a right-side drawer.
 */
export default function AdminPromotion() {
  const context = useApi(() => peopleApi.promotionContext(), []);
  const years = useApi(() => academicsApi.listAcademicYears(), []);
  const classes = useApi(() => academicsApi.listClasses(), []);
  const subjects = useApi(() => academicsApi.listSubjects(), []);
  const toast = useToast();

  const [activeTab, setActiveTab] = useState("preview");
  const [sourceYear, setSourceYear] = useState("");
  const [targetYear, setTargetYear] = useState("");
  const [defaultsApplied, setDefaultsApplied] = useState(false);
  const [options, setOptions] = useState({
    createEnrollment: true,
    carryForwardElectives: true,
    keepRecords: true,
    notifyParents: false,
  });

  // ---- Class mapping + preview -------------------------------------------------
  const [classMap, setClassMap] = useState({});
  const [hydratedFor, setHydratedFor] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState(null);
  const [previewTick, setPreviewTick] = useState(0);
  const [busy, setBusy] = useState(false);

  const savedMappings = useApi(
    () => (sourceYear && targetYear
      ? peopleApi.listClassMappings(Number(sourceYear), Number(targetYear))
      : Promise.resolve([])),
    [sourceYear, targetYear],
  );

  const classList = useMemo(
    () => [...(classes.data || [])].sort(naturalClassSort),
    [classes.data],
  );

  const yearList = useMemo(
    () => [...(years.data || [])].sort((a, b) => String(a.start_date).localeCompare(String(b.start_date))),
    [years.data],
  );

  const sourceYearRow = yearList.find((year) => year.year_id === Number(sourceYear));
  const targetYearRow = yearList.find((year) => year.year_id === Number(targetYear));
  const chronologyError = sourceYearRow && targetYearRow
    && new Date(targetYearRow.start_date) <= new Date(sourceYearRow.start_date)
    ? "The target academic year must start after the source academic year."
    : null;

  const mapEntries = useMemo(
    () => Object.entries(classMap)
      .filter(([, to]) => to)
      .map(([from, to]) => ({ from_class_id: Number(from), to_class_id: Number(to) })),
    [classMap],
  );
  const mapKey = mapEntries.map((entry) => `${entry.from_class_id}>${entry.to_class_id}`).join("|");
  const optionsKey = OPTION_DEFS.map(([key]) => (options[key] ? "1" : "0")).join("");

  const className = (id) => {
    if (id == null || id === "") return "—";
    return classList.find((cls) => cls.class_id === Number(id))?.name || `Class #${id}`;
  };

  const yearName = (id) => {
    if (!id) return "Founding year";
    return yearList.find((year) => year.year_id === Number(id))?.name || `Year #${id}`;
  };

  const yearOptionLabel = (year) => {
    if (context.data?.current?.year_id === year.year_id) return `${year.name} (Current)`;
    if (context.data?.next?.year_id === year.year_id) return `${year.name} (Next)`;
    return year.name;
  };

  // Default to the active + next year once the context call answers, then
  // refresh the year list because the context may have provisioned the next.
  useEffect(() => {
    if (defaultsApplied || !context.data) return;
    if (context.data.current) setSourceYear(String(context.data.current.year_id));
    if (context.data.next) setTargetYear(String(context.data.next.year_id));
    setDefaultsApplied(true);
    years.refetch();
  }, [context.data, defaultsApplied, years]);

  // Track deleted mappings so they don't resurrect via suggestClassMap.
  const [deletedMappings, setDeletedMappings] = useState(new Set());

  // Hydrate the map once per cycle: saved mappings win, suggestions fill the
  // rest. Deleted mappings are excluded. Later saves update local state.
  //
  // The effect must re-run when the cycle changes even if savedMappings is
  // still carrying the previous cycle's data: useApi keeps the old response
  // while refetching, so guarding on `hydratedFor` alone would stamp the new
  // cycle "hydrated" before its mappings arrive and the old destinations
  // would survive into a confirmation. Track the cycle key, not just the
  // data, and reset the map when the key changes.
  useEffect(() => {
    if (!sourceYear || !targetYear || !classes.data) return;
    if (savedMappings.loading) return;
    const key = `${sourceYear}:${targetYear}`;
    if (hydratedFor === key) return;
    const base = suggestClassMap(classes.data);
    // A deliberately removed mapping must not come back, neither from the
    // saved set nor from the suggestion filler — filter the base too.
    for (const cls of classes.data) {
      if (deletedMappings.has(`${cls.class_id}>${base[cls.class_id] || ""}`)) {
        delete base[cls.class_id];
      }
    }
    for (const mapping of savedMappings.data || []) {
      if (mapping.from_class_id && mapping.to_class_id) {
        const delKey = `${mapping.from_class_id}>${mapping.to_class_id}`;
        if (!deletedMappings.has(delKey)) {
          base[mapping.from_class_id] = mapping.to_class_id;
        }
      }
    }
    setClassMap(base);
    setHydratedFor(key);
  }, [sourceYear, targetYear, classes.data, savedMappings.loading, savedMappings.data, hydratedFor, deletedMappings]);

  // When the cycle changes, clear the map before the hydration effect above
  // can rebuild it. This prevents the previous cycle's saved destinations from
  // bleeding through while useApi is refetching the new cycle's mappings.
  useEffect(() => {
    if (!sourceYear || !targetYear) return;
    const key = `${sourceYear}:${targetYear}`;
    if (hydratedFor !== key) setClassMap({});
  }, [sourceYear, targetYear, hydratedFor]);

  // Auto-preview: rises whenever the cycle, map, options, or manual refresh changes.
  // For founding reconciliation (no sourceYear), mapKey can be empty — that's valid.
  useEffect(() => {
    if (!targetYear || (sourceYear && !mapKey) || chronologyError) {
      setPreview(null);
      return undefined;
    }
    let cancelled = false;
    setPreviewLoading(true);
    setPreviewError(null);
    peopleApi.previewPromotionWithKpis({
      source_year_id: sourceYear ? Number(sourceYear) : null,
      target_year_id: Number(targetYear),
      class_map: mapEntries,
      options: toServerOptions(options),
    })
      .then((result) => {
        if (!cancelled) setPreview(result);
      })
      .catch((error) => {
        if (!cancelled) setPreviewError(apiErrorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceYear, targetYear, mapKey, optionsKey, previewTick, chronologyError]);

  // ---- Drawers ---------------------------------------------------------------
  const [mappingDrawer, setMappingDrawer] = useState(null);
  const [mappingDest, setMappingDest] = useState("");
  const [exceptionsDrawer, setExceptionsDrawer] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [studentDrawer, setStudentDrawer] = useState(null);
  const [batchDrawer, setBatchDrawer] = useState(null);
  const [subjectDrawer, setSubjectDrawer] = useState(null);
  const [offeringDrawer, setOfferingDrawer] = useState(false);

  const anyDrawer = Boolean(
    mappingDrawer || exceptionsDrawer || confirmOpen || studentDrawer || batchDrawer || subjectDrawer || offeringDrawer,
  );

  useEffect(() => {
    if (!anyDrawer) return undefined;
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      setMappingDrawer(null);
      setExceptionsDrawer(null);
      setConfirmOpen(false);
      setStudentDrawer(null);
      setBatchDrawer(null);
      setSubjectDrawer(null);
      setOfferingDrawer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [anyDrawer]);

  // ---- Recent activity + batch history ---------------------------------------
  const recentBatches = useApi(() => peopleApi.listPromotionBatches(), []);

  const [batchPage, setBatchPage] = useState(1);
  const [batchQuery, setBatchQuery] = useState("");
  const [batchStatus, setBatchStatus] = useState("");
  const debouncedBatchQuery = useDebounced(batchQuery);

  useEffect(() => {
    setBatchPage(1);
  }, [debouncedBatchQuery, batchStatus]);

  const batchList = useApi(
    () => peopleApi.listPromotionBatchesPaginated({
      page: batchPage,
      page_size: BATCH_PAGE_SIZE,
      search: debouncedBatchQuery || undefined,
      status: batchStatus || undefined,
    }),
    [batchPage, debouncedBatchQuery, batchStatus],
  );

  const batchRows = batchList.data?.items || [];
  const batchTotal = batchList.data?.total || 0;
  const batchPageCount = Math.max(1, Math.ceil(batchTotal / BATCH_PAGE_SIZE));

  const batchDetail = useApi(
    () => (batchDrawer ? peopleApi.getPromotionBatch(batchDrawer.batchId) : Promise.resolve(null)),
    [batchDrawer?.batchId],
  );

  // ---- Individual promotion ---------------------------------------------------
  const [studentQuery, setStudentQuery] = useState("");
  const [studentClassFilter, setStudentClassFilter] = useState("");
  const debouncedStudentQuery = useDebounced(studentQuery);

  const students = useApi(
    () => peopleApi.listStudents({
      search: debouncedStudentQuery || undefined,
      class_id: studentClassFilter || undefined,
    }),
    [debouncedStudentQuery, studentClassFilter],
  );

  const [soloOutcome, setSoloOutcome] = useState("promoted");
  const [soloDest, setSoloDest] = useState("");
  const [soloRemarks, setSoloRemarks] = useState("");

  const needsClass = ["promoted", "retained", "enrolled", "new"].includes(soloOutcome);

  const eligibility = useApi(
    () => (studentDrawer && targetYear
      ? peopleApi.getStudentEligibility({
        student_id: studentDrawer.student_id,
        source_year_id: sourceYear ? Number(sourceYear) : null,
        target_year_id: Number(targetYear),
        class_map: Object.fromEntries(mapEntries.map((entry) => [entry.from_class_id, entry.to_class_id])),
      })
      : Promise.resolve(null)),
    [studentDrawer?.student_id, sourceYear, targetYear, mapKey],
  );

  useEffect(() => {
    const result = eligibility.data;
    if (!result) return;
    if (result.suggested_status) setSoloOutcome(result.suggested_status);
    setSoloDest(result.proposed_class_id ? String(result.proposed_class_id) : "");
  }, [eligibility.data]);

  function openStudentDrawer(student) {
    setStudentDrawer(student);
    setSoloOutcome("promoted");
    setSoloDest("");
    setSoloRemarks("");
  }

  function studentTag(student) {
    if ((preview?.already_done || []).includes(student.student_id)) {
      return { text: "Already promoted", className: styles.tagMuted };
    }
    const destination = classMap[student.class_id];
    if (!destination) return { text: "No mapping — exception", className: styles.tagWarn };
    if (String(destination) === String(student.class_id)) {
      return { text: `Retained in ${className(destination)}`, className: styles.tagOk };
    }
    return { text: `Eligible → ${className(destination)}`, className: styles.tagOk };
  }

  // ---- Subject enrolment ------------------------------------------------------
  const [enrollClass, setEnrollClass] = useState("");
  const [enrollYear, setEnrollYear] = useState("");
  const [enrollStudent, setEnrollStudent] = useState("");
  const [subjectDraftId, setSubjectDraftId] = useState("");
  const [subjectOptional, setSubjectOptional] = useState(false);

  useEffect(() => {
    if (targetYear && !enrollYear) setEnrollYear(targetYear);
  }, [targetYear, enrollYear]);

  // Students for subject enrollment must come from the source year, not
  // their current (post-promotion) class. Use the promotion's source_year_id.
  const enrollClassStudents = useApi(
    () => (enrollClass && sourceYear
      ? peopleApi.listStudents({ class_id: Number(enrollClass), academic_year_id: Number(sourceYear) })
      : Promise.resolve([])),
    [enrollClass, sourceYear],
  );

  const destinationClassId = enrollClass ? classMap[enrollClass] : null;

  const destination = useApi(
    () => (destinationClassId && enrollYear
      ? academicsApi.listDestinationSubjects(Number(destinationClassId), Number(enrollYear))
      : Promise.resolve(null)),
    [destinationClassId, enrollYear],
  );

  const studentSubjects = useApi(
    () => (enrollStudent && enrollYear
      ? academicsApi.listStudentSubjects(Number(enrollStudent), Number(enrollYear))
      : Promise.resolve([])),
    [enrollStudent, enrollYear],
  );

  const enrollmentBySubject = useMemo(() => {
    const map = {};
    for (const row of studentSubjects.data || []) {
      if (row.state === "enrolled") map[row.subject_id] = row;
    }
    return map;
  }, [studentSubjects.data]);

  const destinationRows = useMemo(() => {
    const rows = [];
    for (const subject of destination.data?.compulsory || []) {
      rows.push({ ...subject, type: "Compulsory" });
    }
    for (const subject of destination.data?.electives || []) {
      rows.push({ ...subject, type: "Elective" });
    }
    return rows;
  }, [destination.data]);

  // Offerings are the source of truth for what the destination class teaches;
  // a class with no offering rows keeps the legacy "whole catalog" behaviour.
  const offeredBySubject = useMemo(() => {
    if (!destination.data?.has_offerings) return {};
    return Object.fromEntries(destinationRows.map((row) => [row.subject_id, row]));
  }, [destination.data, destinationRows]);

  const selectedEnrollStudent = (enrollClassStudents.data || [])
    .find((student) => student.student_id === Number(enrollStudent));

  const availableSubjects = destinationRows.filter(
    (subject) => subject.compatible && !enrollmentBySubject[subject.subject_id],
  );

  const draftSubject = destinationRows.find(
    (subject) => subject.subject_id === Number(subjectDraftId),
  );

  function openSubjectDrawer(subject) {
    const firstAvailable = subject || availableSubjects[0];
    setSubjectDraftId(firstAvailable ? String(firstAvailable.subject_id) : "");
    setSubjectOptional(firstAvailable ? !firstAvailable.is_required : false);
    setSubjectDrawer({ open: true });
  }

  // ---- Derivations ------------------------------------------------------------
  const totalStudents = preview?.total_students
    ?? ((preview?.proposed?.length || 0) + (preview?.exceptions?.length || 0) + (preview?.already_done?.length || 0));
  const eligibleStudents = preview?.eligible_students ?? (preview?.proposed?.length || 0);
  const exceptionCount = preview?.exception_count ?? (preview?.exceptions?.length || 0);
  const mappingCount = preview?.class_mappings_count ?? mapEntries.length;

  const mappingRows = useMemo(() => {
    const proposed = preview?.proposed || [];
    const exceptions = preview?.exceptions || [];
    return classList.map((cls, index) => {
      const destinationId = classMap[cls.class_id];
      const exceptionRows = exceptions.filter((row) => row.from_class_id === cls.class_id);
      const proposedRows = proposed.filter((row) => row.from_class_id === cls.class_id);
      return {
        cls,
        index: index + 1,
        destination: destinationId
          ? classList.find((candidate) => candidate.class_id === Number(destinationId))
          : null,
        studentCount: proposedRows.length + exceptionRows.length,
        exceptions: exceptionRows,
        exceptionCount: exceptionRows.length,
        ready: Boolean(destinationId),
      };
    });
  }, [classList, classMap, preview]);

  const drawerExceptions = useMemo(() => {
    const all = preview?.exceptions || [];
    if (exceptionsDrawer?.classId) {
      return all.filter((row) => row.from_class_id === exceptionsDrawer.classId);
    }
    return all;
  }, [preview, exceptionsDrawer]);

  const proposedRows = preview?.proposed || [];

  // ---- Actions ----------------------------------------------------------------
  async function saveMapping() {
    if (!mappingDrawer) return;
    if (!mappingDest) {
      toast("Choose a destination class for this mapping");
      return;
    }
    setBusy(true);
    try {
      await peopleApi.upsertClassMapping({
        source_year_id: Number(sourceYear),
        target_year_id: Number(targetYear),
        from_class_id: mappingDrawer.class_id,
        to_class_id: Number(mappingDest),
      });
      setClassMap((previous) => ({ ...previous, [mappingDrawer.class_id]: Number(mappingDest) }));
      savedMappings.refetch();
      toast(`${mappingDrawer.name} now maps to ${className(Number(mappingDest))}`);
      setMappingDrawer(null);
      setPreviewTick((tick) => tick + 1);
    } catch (error) {
      toast(friendlyApiMessage(apiErrorMessage(error)));
    } finally {
      setBusy(false);
    }
  }

  async function removeMapping() {
    if (!mappingDrawer) return;
    const delKey = `${mappingDrawer.class_id}>${classMap[mappingDrawer.class_id] || ""}`;
    setBusy(true);
    try {
      await peopleApi.deleteClassMapping({
        source_year_id: Number(sourceYear),
        target_year_id: Number(targetYear),
        source_class_id: mappingDrawer.class_id,
      });
      setClassMap((previous) => {
        const next = { ...previous };
        delete next[mappingDrawer.class_id];
        return next;
      });
      setDeletedMappings((prev) => new Set(prev).add(delKey));
      savedMappings.refetch();
      toast(`Mapping removed for ${mappingDrawer.name}`);
      setMappingDrawer(null);
      setPreviewTick((tick) => tick + 1);
    } catch (error) {
      toast(friendlyApiMessage(apiErrorMessage(error)));
    } finally {
      setBusy(false);
    }
  }

  async function commitPromotion() {
    if (!proposedRows.length) {
      toast("Preview first — there is nothing to commit");
      return;
    }
    setBusy(true);
    try {
      const result = await peopleApi.commitPromotion({
        source_year_id: sourceYear ? Number(sourceYear) : null,
        target_year_id: Number(targetYear),
        assignments: proposedRows
          .filter((row) => row.to_class_id)
          .map((row) => ({
            student_id: row.student_id,
            to_class_id: row.to_class_id,
            status: row.suggested_status,
          })),
        idempotency_key: `promotion-${sourceYear || "founding"}-${targetYear}-${Date.now()}`,
        options: toServerOptions(options),
        class_map: mapEntries,
      });
      const applied = result?.applied ?? result?.rows?.length ?? 0;
      toast(`Promotion committed — ${formatNumber(applied)} students moved`);
      setConfirmOpen(false);
      setPreviewTick((tick) => tick + 1);
      recentBatches.refetch();
      batchList.refetch();
      if (result?.batch_id) setBatchDrawer({ batchId: result.batch_id });
    } catch (error) {
      toast(friendlyApiMessage(apiErrorMessage(error)));
    } finally {
      setBusy(false);
    }
  }

  async function saveIndividual() {
    if (!studentDrawer) return;
    const remarks = soloRemarks.trim();
    if (!remarks) {
      toast("Add remarks explaining this individual decision");
      return;
    }
    if (needsClass && !soloDest) {
      toast("Choose a destination class for this outcome");
      return;
    }
    setBusy(true);
    try {
      await peopleApi.promoteIndividual({
        student_id: studentDrawer.student_id,
        target_year_id: Number(targetYear),
        source_year_id: sourceYear ? Number(sourceYear) : null,
        class_map: mapEntries,
        status: soloOutcome,
        to_class_id: needsClass ? Number(soloDest) : null,
        remarks,
        options: toServerOptions(options),
      });
      toast(`Individual promotion saved for ${studentDrawer.name}`);
      setStudentDrawer(null);
      setSoloRemarks("");
      students.refetch();
      recentBatches.refetch();
      batchList.refetch();
      setPreviewTick((tick) => tick + 1);
    } catch (error) {
      toast(friendlyApiMessage(apiErrorMessage(error)));
    } finally {
      setBusy(false);
    }
  }

  async function assignSubject() {
    if (!draftSubject || !selectedEnrollStudent || !enrollYear) return;
    setBusy(true);
    try {
      const validation = await academicsApi.validateSubjectEnrollment({
        student_id: selectedEnrollStudent.student_id,
        subject_id: draftSubject.subject_id,
        year_id: Number(enrollYear),
        is_optional: draftSubject.is_required ? false : subjectOptional,
        class_id: Number(destinationClassId),
      });
      if (validation?.problems?.length) {
        toast(validation.problems[0]);
        return;
      }
      await peopleApi.enrollStudentSubject(selectedEnrollStudent.student_id, {
        subject_id: draftSubject.subject_id,
        year_id: Number(enrollYear),
        is_optional: draftSubject.is_required ? false : subjectOptional,
      });
      toast(`${draftSubject.subject_name} assigned to ${selectedEnrollStudent.name}`);
      studentSubjects.refetch();
      setSubjectDrawer(null);
    } catch (error) {
      toast(friendlyApiMessage(apiErrorMessage(error)));
    } finally {
      setBusy(false);
    }
  }

  async function dropSubject(row) {
    if (!selectedEnrollStudent) return;
    setBusy(true);
    try {
      await peopleApi.updateStudentSubject(selectedEnrollStudent.student_id, row.subject_id, {
        state: "dropped",
      });
      toast(`${row.subject_name} dropped (history kept)`);
      studentSubjects.refetch();
    } catch (error) {
      toast(friendlyApiMessage(apiErrorMessage(error)));
    } finally {
      setBusy(false);
    }
  }

  async function setOffering(subject, isRequired) {
    if (!destinationClassId) return;
    setBusy(true);
    try {
      await academicsApi.setClassOffering(Number(destinationClassId), {
        subject_id: subject.subject_id,
        is_required: isRequired,
      });
      toast(`${subject.name} set as ${isRequired ? "compulsory" : "elective"} for ${className(destinationClassId)}`);
      destination.refetch();
    } catch (error) {
      toast(friendlyApiMessage(apiErrorMessage(error)));
    } finally {
      setBusy(false);
    }
  }

  async function removeOffering(subject) {
    if (!destinationClassId) return;
    setBusy(true);
    try {
      await academicsApi.deleteClassOffering(Number(destinationClassId), subject.subject_id);
      toast(`${subject.name} no longer offered by ${className(destinationClassId)}`);
      destination.refetch();
    } catch (error) {
      toast(friendlyApiMessage(apiErrorMessage(error)));
    } finally {
      setBusy(false);
    }
  }

  function exportBatch() {
    const detail = batchDetail.data;
    if (!detail) return;
    const header = "student_id,student_name,admission_no,class,status,remarks";
    const lines = (detail.rows || []).map((row) => [
      row.student_id,
      row.student_name,
      row.admission_no,
      row.class_name || className(row.class_id),
      row.status,
      row.remarks,
    ].map(csvCell).join(","));
    const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `promotion-batch-${detail.batch_id}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const loading = context.loading || years.loading;

  return (
    <AdminShell>
      <div className={styles.page}>
        <header className={styles.pageHeader}>
          <div>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>Promotion</h1>
              <span className={styles.badge}>Academic Management</span>
            </div>
            <p className={styles.subtitle}>
              Promote students to the next class, manage exceptions, and track promotion history.
            </p>
          </div>
          <div className={styles.headerActions}>
            <span className={styles.headerDate}>
              <CalendarDays size={16} aria-hidden="true" />
              {new Date().toLocaleDateString("en-GB", {
                weekday: "short", day: "numeric", month: "short", year: "numeric",
              })}
            </span>
            <a className={styles.helpBtn} href="/admin/support">
              <CircleHelp size={16} aria-hidden="true" />
              Help
            </a>
          </div>
        </header>

        {loading && <Spinner />}
        {(context.error || years.error) && (
          <ErrorBanner message={friendlyApiMessage(context.error || years.error)} />
        )}

        {!loading && !context.error && !years.error && (
          <section className={styles.shell}>
            <div className={styles.yearBar}>
              <div className={styles.yearField}>
                <label>Source Academic Year</label>
                <div className={styles.yearControl}>
                  <CalendarDays className={styles.yearIcon} size={17} aria-hidden="true" />
                  <Select
                    value={sourceYear}
                    onChange={(event) => setSourceYear(event.target.value)}
                    aria-label="Source academic year"
                  >
                    <option value="">Founding-year reconciliation</option>
                    {yearList.map((year) => (
                      <option key={year.year_id} value={year.year_id}>{yearOptionLabel(year)}</option>
                    ))}
                  </Select>
                </div>
              </div>
              <div className={styles.yearField}>
                <label>Target Academic Year</label>
                <div className={styles.yearControl}>
                  <CalendarDays className={styles.yearIcon} size={17} aria-hidden="true" />
                  <Select
                    value={targetYear}
                    onChange={(event) => setTargetYear(event.target.value)}
                    aria-label="Target academic year"
                  >
                    <option value="">Select target year</option>
                    {yearList.map((year) => (
                      <option key={year.year_id} value={year.year_id}>{yearOptionLabel(year)}</option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>

            <nav className={styles.tabs} aria-label="Promotion sections">
              {[
                ["preview", Users, "Promotion Preview"],
                ["individual", Target, "Individual Promotion"],
                ["history", Layers, "Batch History"],
                ["enrollment", BookOpen, "Subject Enrollment"],
              ].map(([key, Icon, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`${styles.tab} ${activeTab === key ? styles.tabActive : ""}`.trim()}
                  onClick={() => setActiveTab(key)}
                  aria-current={activeTab === key ? "page" : undefined}
                >
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </nav>

            {chronologyError && (
              <div className={styles.inlineAlert}>
                <AlertTriangle size={16} aria-hidden="true" />
                {chronologyError}
              </div>
            )}

            {/* ---- Promotion Preview ---------------------------------------- */}
            {activeTab === "preview" && (
              <div className={styles.tabPanel}>
                <div className={styles.previewGrid}>
                  <div className={styles.mainCol}>
                    <div className={styles.sectionHead}>
                      <Layers className={styles.sectionIcon} size={26} aria-hidden="true" />
                      <div>
                        <h2 className={styles.sectionTitle}>Promotion Preview</h2>
                        <p className={styles.sectionSub}>
                          Review class mapping, student counts and exceptions before confirming promotion.
                        </p>
                      </div>
                    </div>

                    <div className={styles.kpis}>
                      <article className={`${styles.kpi} ${styles.kpiBlue}`}>
                        <span className={styles.kpiIcon}><Users size={20} aria-hidden="true" /></span>
                        <div>
                          <div className={styles.kpiValue}>{formatNumber(totalStudents)}</div>
                          <div className={styles.kpiLabel}>Total Students</div>
                          <div className={styles.kpiMeta}>in {sourceYearRow?.name || "current year"}</div>
                        </div>
                      </article>
                      <article className={`${styles.kpi} ${styles.kpiGreen}`}>
                        <span className={styles.kpiIcon}><CheckCircle2 size={20} aria-hidden="true" /></span>
                        <div>
                          <div className={styles.kpiValue}>{formatNumber(eligibleStudents)}</div>
                          <div className={styles.kpiLabel}>Eligible for Promotion</div>
                          <div className={styles.kpiMeta}>({percent(eligibleStudents, totalStudents)})</div>
                        </div>
                      </article>
                      <article className={`${styles.kpi} ${styles.kpiAmber}`}>
                        <span className={styles.kpiIcon}><AlertTriangle size={20} aria-hidden="true" /></span>
                        <div>
                          <div className={styles.kpiValue}>{formatNumber(exceptionCount)}</div>
                          <div className={styles.kpiLabel}>With Exceptions</div>
                          <div className={styles.kpiMeta}>({percent(exceptionCount, totalStudents)})</div>
                        </div>
                      </article>
                      <article className={`${styles.kpi} ${styles.kpiPurple}`}>
                        <span className={styles.kpiIcon}><Layers size={20} aria-hidden="true" /></span>
                        <div>
                          <div className={styles.kpiValue}>{formatNumber(mappingCount)}</div>
                          <div className={styles.kpiLabel}>Class Mappings</div>
                          <div className={styles.kpiMeta}>configured</div>
                        </div>
                      </article>
                    </div>

                    {previewError && <ErrorBanner message={friendlyApiMessage(previewError)} />}

                    <div className={styles.tableCard}>
                      <div className={styles.tableTitleBar}>
                        <h3>Class Mapping (Current → Destination)</h3>
                        {previewLoading && <span className={styles.softStatus}>Updating preview…</span>}
                      </div>
                      <div className={styles.tableScroll}>
                        <table className={styles.table}>
                          <thead>
                            <tr>
                              <th className={styles.indexCell}>#</th>
                              <th>Current Class</th>
                              <th>Destination Class</th>
                              <th>Student Count</th>
                              <th>Status</th>
                              <th className={styles.rightCell}>Exceptions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {mappingRows.map((row) => (
                              <tr key={row.cls.class_id}>
                                <td className={styles.indexCell}>{row.index}</td>
                                <td className={styles.strongCell}>{row.cls.name}</td>
                                <td>
                                  <div className={styles.destinationCell}>
                                    <span className={styles.arrowChip} aria-hidden="true">
                                      <ArrowRight size={14} />
                                    </span>
                                    <button
                                      type="button"
                                      className={`${styles.destinationLink} ${row.ready ? "" : styles.destinationMissing}`.trim()}
                                      onClick={() => {
                                        setMappingDest(row.destination ? String(row.destination.class_id) : "");
                                        setMappingDrawer(row.cls);
                                      }}
                                      title={`Edit mapping for ${row.cls.name}`}
                                    >
                                      {row.destination ? row.destination.name : "Not mapped"}
                                    </button>
                                  </div>
                                </td>
                                <td className={styles.countCell}>
                                  {chronologyError ? "—" : formatNumber(row.studentCount)}
                                </td>
                                <td>
                                  {chronologyError ? (
                                    <span className={styles.tagMuted}>Not previewed</span>
                                  ) : row.ready ? (
                                    <span className={styles.statusReady}>
                                      <Check size={12} aria-hidden="true" />Ready
                                    </span>
                                  ) : (
                                    <span className={styles.statusException}>
                                      <AlertTriangle size={12} aria-hidden="true" />Exception
                                    </span>
                                  )}
                                </td>
                                <td className={styles.rightCell}>
                                  {chronologyError ? (
                                    <span className={styles.exceptionNone}>—</span>
                                  ) : row.exceptionCount > 0 ? (
                                    <button
                                      type="button"
                                      className={styles.exceptionLink}
                                      onClick={() => setExceptionsDrawer({
                                        classId: row.cls.class_id,
                                        name: row.cls.name,
                                      })}
                                    >
                                      {row.exceptionCount} exception{row.exceptionCount === 1 ? "" : "s"}
                                      <Eye size={15} aria-hidden="true" />
                                    </button>
                                  ) : (
                                    <span className={styles.exceptionNone}>None</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className={styles.tableFooter}>
                        <p className={styles.footerNote}>
                          <Info size={15} aria-hidden="true" />
                          Exceptions include: retained students, manual review, incomplete results or other
                          administrative decisions.
                        </p>
                        <div className={styles.actionGroup}>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnSecondary}`}
                            onClick={() => setPreviewTick((tick) => tick + 1)}
                            disabled={previewLoading || !targetYear || Boolean(chronologyError)}
                          >
                            <Eye size={16} aria-hidden="true" />
                            {previewLoading ? "Previewing…" : "Preview Promotion"}
                          </button>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnPrimary}`}
                            onClick={() => setConfirmOpen(true)}
                            disabled={busy || !proposedRows.length}
                          >
                            <Check size={16} aria-hidden="true" />
                            Confirm Promotion
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <aside className={styles.sideCol}>
                    <section className={styles.sideCard}>
                      <div className={styles.sideHead}>
                        <Settings size={19} aria-hidden="true" />
                        <h3 className={styles.sideTitle}>Promotion Options</h3>
                      </div>
                      <div className={styles.options}>
                        {OPTION_DEFS.map(([key, , label]) => (
                          <label key={key} className={styles.optionRow}>
                            <input
                              type="checkbox"
                              checked={options[key]}
                              onChange={(event) => setOptions((previous) => ({
                                ...previous,
                                [key]: event.target.checked,
                              }))}
                            />
                            <span>{label}</span>
                          </label>
                        ))}
                      </div>
                    </section>

                    <section className={styles.sideCard}>
                      <div className={styles.sideHead}>
                        <Clock3 size={19} aria-hidden="true" />
                        <h3 className={styles.sideTitle}>Recent Promotion Activity</h3>
                        <button
                          type="button"
                          className={styles.viewAll}
                          onClick={() => setActiveTab("history")}
                        >
                          View All
                        </button>
                      </div>
                      <div className={styles.activityList}>
                        {(recentBatches.data || []).slice(0, 3).map((batch) => (
                          <button
                            key={batch.batch_id}
                            type="button"
                            className={styles.activityItem}
                            onClick={() => setBatchDrawer({ batchId: batch.batch_id })}
                          >
                            <span className={styles.activityCheck} aria-hidden="true">
                              <Check size={14} />
                            </span>
                            <span className={styles.activityBody}>
                              <span className={styles.activityTitle}>
                                Promotion {yearName(batch.source_year_id)} → {yearName(batch.target_year_id)}
                              </span>
                              <span className={styles.activityMeta}>
                                Completed • {formatNumber(batch.applied)} students • {formatDate(batch.created_at)}
                              </span>
                            </span>
                          </button>
                        ))}
                        {(recentBatches.data || []).length === 0 && (
                          <p className={styles.activityEmpty}>
                            No promotion runs yet. Confirm a promotion to see it here.
                          </p>
                        )}
                      </div>
                    </section>
                  </aside>
                </div>
              </div>
            )}

            {/* ---- Individual Promotion ------------------------------------- */}
            {activeTab === "individual" && (
              <div className={styles.tabPanel}>
                <div className={styles.sectionHead}>
                  <Target className={styles.sectionIcon} size={26} aria-hidden="true" />
                  <div>
                    <h2 className={styles.sectionTitle}>Individual Promotion</h2>
                    <p className={styles.sectionSub}>
                      Review one student's eligibility, then promote, retain, transfer or withdraw them
                      with a recorded reason.
                    </p>
                  </div>
                </div>

                <div className={styles.filtersRow}>
                  <label className={styles.filterField} htmlFor="promotion-student-search">
                    <span className={styles.filterLabel}>Search students</span>
                    <span className={styles.searchWrap}>
                      <Search className={styles.searchIcon} size={16} aria-hidden="true" />
                      <input
                        id="promotion-student-search"
                        className={styles.textInput}
                        value={studentQuery}
                        onChange={(event) => setStudentQuery(event.target.value)}
                        placeholder="Name or admission number"
                      />
                    </span>
                  </label>
                  <div className={styles.filterField}>
                    <span className={styles.filterLabel}>Current class</span>
                    <Select
                      value={studentClassFilter}
                      onChange={(event) => setStudentClassFilter(event.target.value)}
                      aria-label="Filter students by current class"
                    >
                      <option value="">All classes</option>
                      {classList.map((cls) => (
                        <option key={cls.class_id} value={cls.class_id}>{cls.name}</option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className={styles.tableCard}>
                  <div className={styles.tableTitleBar}>
                    <h3>Students</h3>
                    <span className={styles.tableCount}>
                      {(students.data || []).length} student{(students.data || []).length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className={styles.tableScroll}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th className={styles.indexCell}>#</th>
                          <th>Student</th>
                          <th>Current Class</th>
                          <th>Eligibility</th>
                          <th className={styles.rightCell}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(students.data || []).map((student, index) => {
                          const tag = studentTag(student);
                          return (
                            <tr key={student.student_id}>
                              <td className={styles.indexCell}>{index + 1}</td>
                              <td>
                                <span className={styles.strongCell}>{student.name}</span>
                                <span className={styles.subCell}>{student.admission_no || `#${student.student_id}`}</span>
                              </td>
                              <td>{className(student.class_id)}</td>
                              <td>
                                <span className={tag.className}>{tag.text}</span>
                              </td>
                              <td className={styles.rightCell}>
                                <button
                                  type="button"
                                  className={styles.rowBtn}
                                  onClick={() => openStudentDrawer(student)}
                                >
                                  Review
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {students.loading && <Spinner />}
                  {students.error && <ErrorBanner message={friendlyApiMessage(students.error)} />}
                  {!(students.data || []).length && !students.loading && (
                    <div className={styles.empty}>
                      <Search size={22} aria-hidden="true" />
                      <p>No students match this filter.</p>
                    </div>
                  )}
                  <div className={styles.tableFooter}>
                    <p className={styles.footerNote}>
                      <Info size={15} aria-hidden="true" />
                      Individual decisions require remarks and never rewrite previous academic records.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ---- Batch History -------------------------------------------- */}
            {activeTab === "history" && (
              <div className={styles.tabPanel}>
                <div className={styles.sectionHead}>
                  <History className={styles.sectionIcon} size={26} aria-hidden="true" />
                  <div>
                    <h2 className={styles.sectionTitle}>Batch History</h2>
                    <p className={styles.sectionSub}>
                      Every confirmed promotion run, with its class map and per-student result.
                    </p>
                  </div>
                </div>

                <div className={styles.filtersRow}>
                  <label className={styles.filterField} htmlFor="promotion-batch-search">
                    <span className={styles.filterLabel}>Search batches</span>
                    <span className={styles.searchWrap}>
                      <Search className={styles.searchIcon} size={16} aria-hidden="true" />
                      <input
                        id="promotion-batch-search"
                        className={styles.textInput}
                        value={batchQuery}
                        onChange={(event) => setBatchQuery(event.target.value)}
                        placeholder="Batch number or academic year"
                      />
                    </span>
                  </label>
                  <div className={styles.filterField}>
                    <span className={styles.filterLabel}>Status</span>
                    <Select
                      value={batchStatus}
                      onChange={(event) => setBatchStatus(event.target.value)}
                      aria-label="Filter batches by status"
                    >
                      <option value="">All statuses</option>
                      <option value="committed">Completed</option>
                      <option value="failed">Failed</option>
                    </Select>
                  </div>
                </div>

                <div className={styles.tableCard}>
                  <div className={styles.tableTitleBar}>
                    <h3>Promotion batches</h3>
                    <span className={styles.tableCount}>{formatNumber(batchTotal)} total</span>
                  </div>
                  <div className={styles.tableScroll}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Batch</th>
                          <th>Promotion</th>
                          <th>Students</th>
                          <th>Status</th>
                          <th>Committed</th>
                          <th className={styles.rightCell}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchRows.map((batch) => (
                          <tr key={batch.batch_id}>
                            <td className={styles.strongCell}>#{batch.batch_id}</td>
                            <td>
                              {yearName(batch.source_year_id)} <ArrowRight className={styles.inlineArrow} size={13} aria-hidden="true" /> {yearName(batch.target_year_id)}
                            </td>
                            <td>{formatNumber(batch.applied)}</td>
                            <td>
                              <span className={batch.status === "committed" ? styles.statusReady : styles.statusFailed}>
                                <Check size={12} aria-hidden="true" />
                                {batch.status === "committed" ? "Completed" : "Failed"}
                              </span>
                            </td>
                            <td>{formatDate(batch.created_at)}</td>
                            <td className={styles.rightCell}>
                              <button
                                type="button"
                                className={styles.rowBtn}
                                onClick={() => setBatchDrawer({ batchId: batch.batch_id })}
                              >
                                View
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {batchList.loading && <Spinner />}
                  {batchList.error && <ErrorBanner message={friendlyApiMessage(batchList.error)} />}
                  {!batchRows.length && !batchList.loading && (
                    <div className={styles.empty}>
                      <History size={22} aria-hidden="true" />
                      <p>No promotion batches match this filter.</p>
                    </div>
                  )}
                  <div className={styles.pagerRow}>
                    <span className={styles.pagerInfo}>
                      Page {batchPage} of {batchPageCount}
                    </span>
                    <div className={styles.pagerButtons}>
                      <button
                        type="button"
                        className={styles.pagerBtn}
                        onClick={() => setBatchPage((page) => Math.max(1, page - 1))}
                        disabled={batchPage <= 1}
                        aria-label="Previous page"
                      >
                        <ChevronLeft size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={styles.pagerBtn}
                        onClick={() => setBatchPage((page) => Math.min(batchPageCount, page + 1))}
                        disabled={batchPage >= batchPageCount}
                        aria-label="Next page"
                      >
                        <ChevronRight size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ---- Subject Enrollment --------------------------------------- */}
            {activeTab === "enrollment" && (
              <div className={styles.tabPanel}>
                <div className={styles.sectionHead}>
                  <GraduationCap className={styles.sectionIcon} size={26} aria-hidden="true" />
                  <div>
                    <h2 className={styles.sectionTitle}>Subject Enrollment</h2>
                    <p className={styles.sectionSub}>
                      Assign destination subjects to promoted students — compulsory or elective — without
                      duplicating existing enrollment.
                    </p>
                  </div>
                </div>

                <div className={styles.filtersRow}>
                  <div className={styles.filterField}>
                    <span className={styles.filterLabel}>Source class</span>
                    <Select
                      value={enrollClass}
                      onChange={(event) => {
                        setEnrollClass(event.target.value);
                        setEnrollStudent("");
                      }}
                      aria-label="Source class for subject enrollment"
                    >
                      <option value="">Select class</option>
                      {classList.map((cls) => (
                        <option key={cls.class_id} value={cls.class_id}>{cls.name}</option>
                      ))}
                    </Select>
                  </div>
                  <div className={styles.filterField}>
                    <span className={styles.filterLabel}>Target year</span>
                    <Select
                      value={enrollYear}
                      onChange={(event) => {
                        setEnrollYear(event.target.value);
                        setEnrollStudent("");
                      }}
                      aria-label="Target year for subject enrollment"
                    >
                      <option value="">Select year</option>
                      {yearList.map((year) => (
                        <option key={year.year_id} value={year.year_id}>{year.name}</option>
                      ))}
                    </Select>
                  </div>
                  <div className={styles.filterField}>
                    <span className={styles.filterLabel}>Student</span>
                    <Select
                      value={enrollStudent}
                      onChange={(event) => setEnrollStudent(event.target.value)}
                      aria-label="Student to enroll"
                      disabled={!enrollClass || (enrollClassStudents.data || []).length === 0}
                    >
                      <option value="">Select student</option>
                      {(enrollClassStudents.data || []).map((student) => (
                        <option key={student.student_id} value={student.student_id}>
                          {student.name} ({student.admission_no})
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                {!enrollClass && (
                  <div className={styles.empty}>
                    <BookOpen size={22} aria-hidden="true" />
                    <p>Choose a source class to see the subjects its students move into.</p>
                  </div>
                )}

                {enrollClass && !destinationClassId && (
                  <div className={styles.inlineAlert}>
                    <AlertTriangle size={16} aria-hidden="true" />
                    No destination class is mapped for {className(enrollClass)}. Set the mapping on the
                    Promotion Preview tab first.
                  </div>
                )}

                {enrollClass && destinationClassId && (
                  <>
                    <div className={styles.destinationBanner}>
                      <span className={styles.destinationChip}>
                        {className(enrollClass)} <ArrowRight size={13} aria-hidden="true" /> {className(destinationClassId)}
                      </span>
                      <span className={styles.destinationMeta}>
                        {yearName(enrollYear)} • {destination.data?.has_offerings ? "Configured offerings" : "Legacy catalog"}
                      </span>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSecondary} ${styles.pushRight}`}
                        onClick={() => setOfferingDrawer(true)}
                      >
                        <Settings size={15} aria-hidden="true" />
                        Manage offerings
                      </button>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnPrimary}`}
                        onClick={() => openSubjectDrawer(null)}
                        disabled={!selectedEnrollStudent || !availableSubjects.length}
                      >
                        <BookOpen size={15} aria-hidden="true" />
                        Assign Subject
                      </button>
                    </div>

                    <div className={styles.miniStats}>
                      <div className={styles.miniStat}>
                        <span className={styles.miniStatValue}>{(destination.data?.compulsory || []).length}</span>
                        <span className={styles.miniStatLabel}>Compulsory subjects</span>
                      </div>
                      <div className={styles.miniStat}>
                        <span className={styles.miniStatValue}>{(destination.data?.electives || []).length}</span>
                        <span className={styles.miniStatLabel}>Elective subjects</span>
                      </div>
                      <div className={styles.miniStat}>
                        <span className={styles.miniStatValue}>{Object.keys(enrollmentBySubject).length}</span>
                        <span className={styles.miniStatLabel}>Enrolled for this student</span>
                      </div>
                    </div>

                    <div className={styles.tableCard}>
                      <div className={styles.tableTitleBar}>
                        <h3>Destination subjects</h3>
                        <span className={styles.tableCount}>
                          {selectedEnrollStudent ? selectedEnrollStudent.name : "Select a student to assign"}
                        </span>
                      </div>
                      <div className={styles.tableScroll}>
                        <table className={styles.table}>
                          <thead>
                            <tr>
                              <th>Subject</th>
                              <th>Type</th>
                              <th>Compatibility</th>
                              <th>Enrollment</th>
                              <th className={styles.rightCell}>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {destinationRows.map((row) => {
                              const enrolledRow = enrollmentBySubject[row.subject_id];
                              return (
                                <tr key={row.subject_id}>
                                  <td className={styles.strongCell}>{row.subject_name}</td>
                                  <td>
                                    <span className={row.type === "Compulsory" ? styles.typeCompulsory : styles.typeElective}>
                                      {row.type}
                                    </span>
                                  </td>
                                  <td>
                                    {row.compatible ? (
                                      <span className={styles.tagOk}>Offered</span>
                                    ) : (
                                      <span className={styles.tagWarn}>Not offered</span>
                                    )}
                                  </td>
                                  <td>
                                    {enrolledRow ? (
                                      <span className={styles.statusReady}>
                                        <Check size={12} aria-hidden="true" />Enrolled
                                      </span>
                                    ) : (
                                      <span className={styles.tagMuted}>Not enrolled</span>
                                    )}
                                  </td>
                                  <td className={styles.rightCell}>
                                    {enrolledRow ? (
                                      <button
                                        type="button"
                                        className={styles.rowBtn}
                                        onClick={() => dropSubject(row)}
                                        disabled={busy}
                                      >
                                        Drop
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        className={styles.rowBtn}
                                        onClick={() => openSubjectDrawer(row)}
                                        disabled={!selectedEnrollStudent || !row.compatible}
                                      >
                                        Assign
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      {destination.loading && <Spinner />}
                      {destination.error && <ErrorBanner message={friendlyApiMessage(destination.error)} />}
                      {!destinationRows.length && !destination.loading && (
                        <div className={styles.empty}>
                          <BookOpen size={22} aria-hidden="true" />
                          <p>No destination subjects are configured for this class yet.</p>
                        </div>
                      )}
                      <div className={styles.tableFooter}>
                        <p className={styles.footerNote}>
                          <Info size={15} aria-hidden="true" />
                          Offered subjects are enrolled once per student and year; dropping keeps history and
                          non-enrolled subjects are never scored as zero.
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>
        )}

      {/* ---- Drawers ---------------------------------------------------------- */}
      {/* Rendered inside .page so they inherit its design tokens (the drawer
          surface colours resolve from --p-* variables). */}
      {mappingDrawer && (
        <DrawerShell
          title="Edit class mapping"
          subtitle={`${mappingDrawer.name} → ${yearName(targetYear)}`}
          onClose={() => setMappingDrawer(null)}
          footer={(
            <>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnDanger}`}
                onClick={removeMapping}
                disabled={busy || !classMap[mappingDrawer.class_id]}
              >
                Remove mapping
              </button>
              <span className={styles.footerSpacer} />
              <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setMappingDrawer(null)}>
                Cancel
              </button>
              <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={saveMapping} disabled={busy}>
                <Check size={15} aria-hidden="true" />
                Save mapping
              </button>
            </>
          )}
        >
          <div className={styles.statGrid}>
            <div className={styles.stat}>
              <span className={styles.statLabel}>Current class</span>
              <span className={styles.statValue}>{mappingDrawer.name}</span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statLabel}>Source year</span>
              <span className={styles.statValue}>{yearName(sourceYear)}</span>
            </div>
          </div>
          <label className={styles.field} htmlFor="mapping-destination">
            <span>Destination class</span>
            <Select
              value={mappingDest}
              onChange={(event) => setMappingDest(event.target.value)}
              aria-label="Destination class"
            >
              <option value="">Not mapped (exception)</option>
              {classList.map((cls) => (
                <option key={cls.class_id} value={cls.class_id}>{cls.name}</option>
              ))}
            </Select>
          </label>
          <div className={styles.noteBox}>
            <Info size={15} aria-hidden="true" />
            Students in {mappingDrawer.name} move to the destination class in {yearName(targetYear)}.
            Mapping a class to itself retains those students.
          </div>
        </DrawerShell>
      )}

      {exceptionsDrawer && (
        <DrawerShell
          title="Promotion exceptions"
          subtitle={exceptionsDrawer.classId
            ? `${exceptionsDrawer.name} • ${yearName(sourceYear)} → ${yearName(targetYear)}`
            : `${yearName(sourceYear)} → ${yearName(targetYear)}`}
          onClose={() => setExceptionsDrawer(null)}
          footer={(
            <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setExceptionsDrawer(null)}>
              Close
            </button>
          )}
        >
          {drawerExceptions.length ? (
            <div className={styles.list}>
              {drawerExceptions.map((row, index) => (
                <div key={`${row.student_id}-${index}`} className={styles.listRow}>
                  <div>
                    <span className={styles.strongCell}>
                      {row.student_name || `Student #${row.student_id}`}
                    </span>
                    <span className={styles.subCell}>{className(row.from_class_id)}</span>
                  </div>
                  <span className={styles.tagWarn}>{row.reason}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className={styles.empty}>
              <CheckCircle2 size={22} aria-hidden="true" />
              <p>No exceptions for this selection.</p>
            </div>
          )}
        </DrawerShell>
      )}

      {confirmOpen && (
        <DrawerShell
          title="Confirm promotion"
          subtitle={`${yearName(sourceYear)} → ${yearName(targetYear)}`}
          onClose={() => setConfirmOpen(false)}
          footer={(
            <>
              <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setConfirmOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                onClick={commitPromotion}
                disabled={busy || !proposedRows.length}
              >
                <Check size={15} aria-hidden="true" />
                Confirm Promotion
              </button>
            </>
          )}
        >
          <div className={styles.statGrid}>
            <div className={styles.stat}>
              <span className={styles.statLabel}>Students to promote</span>
              <span className={styles.statValue}>{formatNumber(proposedRows.length)}</span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statLabel}>Exceptions skipped</span>
              <span className={styles.statValue}>{formatNumber(exceptionCount)}</span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statLabel}>Class mappings</span>
              <span className={styles.statValue}>{formatNumber(mappingCount)}</span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statLabel}>Target year</span>
              <span className={styles.statValue}>{yearName(targetYear)}</span>
            </div>
          </div>
          <div className={styles.noteBox}>
            <Info size={15} aria-hidden="true" />
            One transaction writes every enrollment row and updates the class cache. Previous
            academic records and published marks are kept.
          </div>
          <section className={styles.drawerSection}>
            <h3>Class map</h3>
            <div className={styles.list}>
              {mapEntries.map((entry) => (
                <div key={entry.from_class_id} className={styles.listRow}>
                  <span>{className(entry.from_class_id)}</span>
                  <span className={styles.mapArrow}>
                    <ArrowRight size={14} aria-hidden="true" />
                    {className(entry.to_class_id)}
                  </span>
                </div>
              ))}
              {!mapEntries.length && <p className={styles.empty}>No class mappings configured.</p>}
            </div>
          </section>
          <section className={styles.drawerSection}>
            <h3>Options applied</h3>
            <div className={styles.list}>
              {OPTION_DEFS.filter(([key]) => options[key]).map(([key, , label]) => (
                <div key={key} className={styles.listRow}>
                  <span>{label}</span>
                  <CheckCircle2 size={16} className={styles.okIcon} aria-hidden="true" />
                </div>
              ))}
            </div>
          </section>
        </DrawerShell>
      )}

      {studentDrawer && (
        <DrawerShell
          title="Individual promotion"
          subtitle={`${studentDrawer.name} • ${studentDrawer.admission_no || `#${studentDrawer.student_id}`}`}
          onClose={() => setStudentDrawer(null)}
          footer={(
            <>
              <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setStudentDrawer(null)}>
                Cancel
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                onClick={saveIndividual}
                disabled={busy || !soloRemarks.trim()}
              >
                <Check size={15} aria-hidden="true" />
                Save promotion
              </button>
            </>
          )}
        >
          {eligibility.loading && <Spinner />}
          {eligibility.error && <ErrorBanner message={friendlyApiMessage(eligibility.error)} />}
          {!eligibility.loading && !eligibility.error && (
            <>
              <div className={`${styles.eligibilityBox} ${eligibility.data?.eligible ? styles.eligibilityOk : styles.eligibilityWarn}`}>
                {eligibility.data?.eligible ? (
                  <>
                    <CheckCircle2 size={17} aria-hidden="true" />
                    <span>
                      Eligible — suggested <b>{eligibility.data.suggested_status}</b> to{" "}
                      <b>{eligibility.data.proposed_class_name || className(eligibility.data.proposed_class_id)}</b>.
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle size={17} aria-hidden="true" />
                    <span>
                      {eligibility.data?.reason || "This student cannot be promoted automatically."}
                    </span>
                  </>
                )}
              </div>

              <div className={styles.statGrid}>
                <div className={styles.stat}>
                  <span className={styles.statLabel}>Current class</span>
                  <span className={styles.statValue}>
                    {eligibility.data?.current_class_name || className(eligibility.data?.current_class_id)}
                  </span>
                </div>
                <div className={styles.stat}>
                  <span className={styles.statLabel}>Target year</span>
                  <span className={styles.statValue}>{yearName(targetYear)}</span>
                </div>
              </div>

              <label className={styles.field} htmlFor="individual-outcome">
                <span>Outcome</span>
                <Select
                  value={soloOutcome}
                  onChange={(event) => {
                    setSoloOutcome(event.target.value);
                    setSoloDest("");
                  }}
                  aria-label="Promotion outcome"
                >
                  {OUTCOMES.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </Select>
              </label>

              {needsClass && (
                <label className={styles.field} htmlFor="individual-destination">
                  <span>Destination class</span>
                  <Select
                    value={soloDest}
                    onChange={(event) => setSoloDest(event.target.value)}
                    aria-label="Destination class"
                  >
                    <option value="">Select destination class</option>
                    {classList
                      .filter((cls) => soloOutcome === "retained" || cls.class_id !== eligibility.data?.current_class_id)
                      .map((cls) => (
                        <option key={cls.class_id} value={cls.class_id}>{cls.name}</option>
                      ))}
                  </Select>
                </label>
              )}

              <label className={styles.field} htmlFor="individual-remarks">
                <span>
                  Remarks <em className={styles.required}>required</em>
                </span>
                <textarea
                  id="individual-remarks"
                  className={styles.textArea}
                  value={soloRemarks}
                  maxLength={500}
                  onChange={(event) => setSoloRemarks(event.target.value)}
                  placeholder="Why was this decision made? e.g. promoted on merit, retained — incomplete results"
                />
                <span className={styles.counter}>{soloRemarks.length}/500</span>
              </label>

              <div className={styles.noteBox}>
                <Info size={15} aria-hidden="true" />
                Statuses: promoted moves to the chosen class, retained stays, transferred and withdrawn end
                enrollment for the target year.
              </div>
            </>
          )}
        </DrawerShell>
      )}

      {batchDrawer && (
        <DrawerShell
          title={`Promotion batch #${batchDrawer.batchId}`}
          subtitle={batchDetail.data
            ? `${yearName(batchDetail.data.source_year_id)} → ${yearName(batchDetail.data.target_year_id)}`
            : "Loading batch…"}
          onClose={() => setBatchDrawer(null)}
          size="wide"
          footer={(
            <>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSecondary}`}
                onClick={exportBatch}
                disabled={!batchDetail.data}
              >
                <Download size={15} aria-hidden="true" />
                Export CSV
              </button>
              <span className={styles.footerSpacer} />
              <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setBatchDrawer(null)}>
                Close
              </button>
            </>
          )}
        >
          {batchDetail.loading && <Spinner />}
          {batchDetail.error && <ErrorBanner message={friendlyApiMessage(batchDetail.error)} />}
          {batchDetail.data && (
            <>
              <div className={styles.statGrid}>
                <div className={styles.stat}>
                  <span className={styles.statLabel}>Students</span>
                  <span className={styles.statValue}>{formatNumber(batchDetail.data.applied)}</span>
                </div>
                <div className={styles.stat}>
                  <span className={styles.statLabel}>Status</span>
                  <span className={styles.statValue}>
                    {batchDetail.data.status === "committed" ? "Completed" : "Failed"}
                  </span>
                </div>
                <div className={styles.stat}>
                  <span className={styles.statLabel}>Committed</span>
                  <span className={styles.statValue}>{formatDate(batchDetail.data.created_at)}</span>
                </div>
                <div className={styles.stat}>
                  <span className={styles.statLabel}>Class mappings</span>
                  <span className={styles.statValue}>{formatNumber((batchDetail.data.class_map || []).length)}</span>
                </div>
              </div>

              <section className={styles.drawerSection}>
                <h3>Class map applied</h3>
                <div className={styles.list}>
                  {(batchDetail.data.class_map || []).map((entry) => (
                    <div key={entry.from_class_id} className={styles.listRow}>
                      <span>{className(entry.from_class_id)}</span>
                      <span className={styles.mapArrow}>
                        <ArrowRight size={14} aria-hidden="true" />
                        {className(entry.to_class_id)}
                      </span>
                    </div>
                  ))}
                  {!(batchDetail.data.class_map || []).length && (
                    <p className={styles.empty}>No class map snapshot stored for this batch.</p>
                  )}
                </div>
              </section>

              <section className={styles.drawerSection}>
                <h3>Options applied</h3>
                <div className={styles.list}>
                  {OPTION_DEFS.filter(([, serverKey]) => batchDetail.data.options?.[serverKey]).map(([key, , label]) => (
                    <div key={key} className={styles.listRow}>
                      <span>{label}</span>
                      <CheckCircle2 size={16} className={styles.okIcon} aria-hidden="true" />
                    </div>
                  ))}
                  {!OPTION_DEFS.some(([, serverKey]) => batchDetail.data.options?.[serverKey]) && (
                    <p className={styles.empty}>No options were recorded for this batch.</p>
                  )}
                </div>
              </section>

              <section className={styles.drawerSection}>
                <h3>Students ({formatNumber((batchDetail.data.rows || []).length)})</h3>
                <div className={styles.drawerTableWrap}>
                  <table className={`${styles.table} ${styles.tableCompact}`}>
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Class</th>
                        <th>Status</th>
                        <th>Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(batchDetail.data.rows || []).map((row) => (
                        <tr key={row.student_id}>
                          <td>
                            <span className={styles.strongCell}>{row.student_name}</span>
                            <span className={styles.subCell}>{row.admission_no}</span>
                          </td>
                          <td>{row.class_name || className(row.class_id)}</td>
                          <td>
                            <span className={row.status === "promoted" || row.status === "enrolled" ? styles.tagOk : styles.tagMuted}>
                              {row.status}
                            </span>
                          </td>
                          <td>{row.remarks || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!(batchDetail.data.rows || []).length && (
                    <p className={styles.empty}>This batch has no enrollment rows.</p>
                  )}
                </div>
              </section>
            </>
          )}
        </DrawerShell>
      )}

      {subjectDrawer && (
        <DrawerShell
          title="Assign subject"
          subtitle={selectedEnrollStudent
            ? `${selectedEnrollStudent.name} • ${className(destinationClassId)} • ${yearName(enrollYear)}`
            : "Select a student first"}
          onClose={() => setSubjectDrawer(null)}
          footer={(
            <>
              <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setSubjectDrawer(null)}>
                Cancel
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                onClick={assignSubject}
                disabled={busy || !draftSubject}
              >
                <Check size={15} aria-hidden="true" />
                Assign subject
              </button>
            </>
          )}
        >
          {availableSubjects.length ? (
            <>
              <label className={styles.field} htmlFor="assign-subject">
                <span>Destination subject</span>
                <Select
                  value={subjectDraftId}
                  onChange={(event) => {
                    const nextId = event.target.value;
                    setSubjectDraftId(nextId);
                    const next = destinationRows.find((row) => row.subject_id === Number(nextId));
                    setSubjectOptional(next ? !next.is_required : false);
                  }}
                  aria-label="Destination subject"
                >
                  {availableSubjects.map((subject) => (
                    <option key={subject.subject_id} value={subject.subject_id}>
                      {subject.subject_name} ({subject.type})
                    </option>
                  ))}
                </Select>
              </label>

              {draftSubject && (
                <div className={styles.statGrid}>
                  <div className={styles.stat}>
                    <span className={styles.statLabel}>Type</span>
                    <span className={styles.statValue}>{draftSubject.type}</span>
                  </div>
                  <div className={styles.stat}>
                    <span className={styles.statLabel}>Offered by</span>
                    <span className={styles.statValue}>{className(destinationClassId)}</span>
                  </div>
                </div>
              )}

              {draftSubject && !draftSubject.is_required && (
                <label className={styles.optionRow}>
                  <input
                    type="checkbox"
                    checked={subjectOptional}
                    onChange={(event) => setSubjectOptional(event.target.checked)}
                  />
                  <span>Record as an optional elective for this student</span>
                </label>
              )}

              <div className={styles.noteBox}>
                <Info size={15} aria-hidden="true" />
                Duplicate assignments are blocked. Re-enrolling a previously dropped subject restores the
                record without duplicating marks.
              </div>
            </>
          ) : (
            <div className={styles.empty}>
              <CheckCircle2 size={22} aria-hidden="true" />
              <p>Every compatible destination subject is already enrolled for this student.</p>
            </div>
          )}
        </DrawerShell>
      )}

      {offeringDrawer && (
        <DrawerShell
          title="Manage subject offerings"
          subtitle={`${className(destinationClassId)} • ${yearName(enrollYear)}`}
          onClose={() => setOfferingDrawer(false)}
          size="wide"
          footer={(
            <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setOfferingDrawer(false)}>
              Close
            </button>
          )}
        >
          <div className={styles.noteBox}>
            <Info size={15} aria-hidden="true" />
            Offerings decide which subjects students can be enrolled in for the destination class. Compulsory
            subjects are assigned automatically; electives are optional. A class with no offerings keeps the
            legacy whole-catalog behaviour.
          </div>

          {subjects.loading && <Spinner />}
          {subjects.error && <ErrorBanner message={friendlyApiMessage(subjects.error)} />}

          {!(subjects.data || []).length && !subjects.loading && (
            <div className={styles.empty}>
              <BookOpen size={22} aria-hidden="true" />
              <p>No subjects are defined for this school yet.</p>
            </div>
          )}

          {(subjects.data || []).length > 0 && (
            <div className={styles.drawerTableWrap}>
              <table className={`${styles.table} ${styles.tableCompact}`}>
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Offering</th>
                    <th className={styles.rightCell}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(subjects.data || []).map((subject) => {
                    const offered = offeredBySubject[subject.subject_id];
                    return (
                      <tr key={subject.subject_id}>
                        <td>
                          <span className={styles.strongCell}>{subject.name}</span>
                        </td>
                        <td>
                          {offered ? (
                            <span className={offered.is_required ? styles.typeCompulsory : styles.typeElective}>
                              {offered.is_required ? "Compulsory" : "Elective"}
                            </span>
                          ) : (
                            <span className={styles.tagMuted}>Not offered</span>
                          )}
                        </td>
                        <td className={styles.rightCell}>
                          <div className={styles.rowActions}>
                            {offered ? (
                              <>
                                <button
                                  type="button"
                                  className={styles.rowBtn}
                                  onClick={() => setOffering(subject, !offered.is_required)}
                                  disabled={busy}
                                >
                                  {offered.is_required ? "Make elective" : "Make compulsory"}
                                </button>
                                <button
                                  type="button"
                                  className={styles.rowBtn}
                                  onClick={() => removeOffering(subject)}
                                  disabled={busy}
                                >
                                  Remove
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className={styles.rowBtn}
                                  onClick={() => setOffering(subject, true)}
                                  disabled={busy}
                                >
                                  Add compulsory
                                </button>
                                <button
                                  type="button"
                                  className={styles.rowBtn}
                                  onClick={() => setOffering(subject, false)}
                                  disabled={busy}
                                >
                                  Add elective
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </DrawerShell>
      )}
      </div>
    </AdminShell>
  );
}
