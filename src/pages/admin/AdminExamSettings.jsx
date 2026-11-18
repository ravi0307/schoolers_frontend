import { useState, useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  LayoutGrid,
  List,
  Calculator,
  Plus,
  Pencil,
  Trash2,
  History,
  Info,
  Trophy,
  CalendarDays,
  ClipboardList,
  MoreHorizontal,
  GraduationCap,
  Power,
  PowerOff,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import * as academicsApi from "../../api/academics";
import * as schoolsApi from "../../api/schools";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner } from "../../components/ui/Primitives";
import Tabs from "../../components/ui/Tabs";
import { apiErrorMessage } from "../../api/client";
import styles from "./AdminExamSettings.module.css";

/**
 * Examination settings: the school's marking system, examination types,
 * and grade scales. Grade scales version on change so published results
 * always render under the rules they were published with.
 */

function formatDate(value) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function AdminExamSettings() {
  const { user } = useAuth();
  const school = useApi(() => (user?.schoolId ? schoolsApi.getSchool(user.schoolId) : Promise.resolve(null)), [user?.schoolId]);
  const types = useApi(() => academicsApi.listExaminationTypes(), []);
  const scales = useApi(() => academicsApi.listGradeScales(), []);
  const [typeDraft, setTypeDraft] = useState({ name: "", description: "", default_max_marks: 100 });
  const [scaleDraft, setScaleDraft] = useState({ name: "" });
  const [levelDraft, setLevelDraft] = useState({});
  const [openScale, setOpenScale] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmSwitch, setConfirmSwitch] = useState(null);
  const [activeTab, setActiveTab] = useState("marking");
  const [drawerType, setDrawerType] = useState(null); // 'create' | 'edit'
  const [editingType, setEditingType] = useState(null);
  const [drawerScale, setDrawerScale] = useState(false);
  const [drawerLevel, setDrawerLevel] = useState({ open: false, scaleId: null });
  const [editingLevel, setEditingLevel] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState({ type: null, id: null, name: "" });
  const [openTypeMenu, setOpenTypeMenu] = useState(null);
  const [typeMenuAnchor, setTypeMenuAnchor] = useState(null); // DOM node of the trigger
  const toast = useToast();

  // The row menu floats outside the table's clipping containers, so it is
  // rendered in a portal positioned from the trigger's own bounding box.
  const openTypeMenuAt = useCallback((typeId, trigger) => {
    setTypeMenuAnchor(trigger);
    setOpenTypeMenu(typeId);
  }, []);

  const closeTypeMenu = useCallback(() => {
    setTypeMenuAnchor(null);
    setOpenTypeMenu(null);
  }, []);

  const typeMenuRef = useRef(null);

  // Look up an examination type by id so the portal can render the same menu
  // items without re-deriving them per row.
  const typeById = (id) => (types.data || []).find((t) => t.type_id === id) || null;

  // The portal menu opens upward when the trigger sits in the last two rows,
  // so it clears the table wrapper's clipping boundary.
  const typeMenuUpFor = (typeId) => {
    const list = types.data || [];
    const idx = list.findIndex((t) => t.type_id === typeId);
    return idx >= list.length - 2;
  };

  useEffect(() => {
    if (openTypeMenu == null) return undefined;
    const onDown = (e) => {
      if (typeMenuRef.current?.contains(e.target)) return;
      if (typeMenuAnchor?.contains(e.target)) return;
      closeTypeMenu();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [openTypeMenu, typeMenuAnchor, closeTypeMenu]);

  const levels = useApi(
    () => (openScale ? academicsApi.listGradeLevels(openScale) : Promise.resolve([])),
    [openScale]
  );

  const marking = school.data?.marking_system || "marks";

  // Land on the active scale so the detail panel opens populated, as in the
  // reference layout.
  useEffect(() => {
    if (openScale != null) return;
    const list = scales.data || [];
    if (list.length === 0) return;
    const active = list.find((s) => s.is_active) || list[0];
    setOpenScale(active.scale_id);
  }, [scales.data, openScale]);

  async function run(action, message) {
    setBusy(true);
    try {
      await action();
      toast(message);
      school.refetch();
      types.refetch();
      scales.refetch();
      levels.refetch();
      return true;
    } catch (err) {
      toast(apiErrorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  // ---- Marking System handlers ----
  const handleMarkingSwitch = useCallback((target) => {
    setConfirmSwitch(target);
  }, []);

  const selectMarking = useCallback((target) => {
    if (target !== marking) handleMarkingSwitch(target);
  }, [marking, handleMarkingSwitch]);

  const confirmMarkingSwitch = useCallback(() => {
    const target = confirmSwitch;
    setConfirmSwitch(null);
    run(
      () => schoolsApi.updateMarkingSystem(user.schoolId, target, false)
        .catch((err) => {
          if (String(apiErrorMessage(err)).includes("confirm")) {
            return schoolsApi.updateMarkingSystem(user.schoolId, target, true);
          }
          throw err;
        }),
      "Marking system switched"
    );
  }, [confirmSwitch, run, user?.schoolId]);

  // ---- Examination Types handlers ----
  const openCreateTypeDrawer = useCallback(() => {
    setTypeDraft({ name: "", description: "", default_max_marks: 100 });
    setEditingType(null);
    setDrawerType("create");
  }, []);

  const openEditTypeDrawer = useCallback((type) => {
    setTypeDraft({
      name: type.name,
      description: type.description || "",
      default_max_marks: type.default_max_marks,
    });
    setEditingType(type);
    setDrawerType("edit");
  }, []);

  const closeTypeDrawer = useCallback(() => {
    setDrawerType(null);
    setEditingType(null);
    setTypeDraft({ name: "", description: "", default_max_marks: 100 });
  }, []);

  const handleCreateType = useCallback((e) => {
    e.preventDefault();
    if (!typeDraft.name.trim()) {
      toast("Name the examination type");
      return;
    }
    run(
      () => academicsApi.createExaminationType({
        name: typeDraft.name.trim(),
        description: typeDraft.description.trim() || "",
        default_max_marks: Number(typeDraft.default_max_marks) || 100,
      }).then(() => closeTypeDrawer()),
      "Examination type created"
    );
  }, [typeDraft, run, closeTypeDrawer, toast]);

  const handleUpdateType = useCallback((e) => {
    e.preventDefault();
    if (!editingType || !typeDraft.name.trim()) {
      toast("Name the examination type");
      return;
    }
    run(
      () => academicsApi.updateExaminationType(editingType.type_id, {
        name: typeDraft.name.trim(),
        description: typeDraft.description.trim() || "",
        default_max_marks: Number(typeDraft.default_max_marks) || 100,
      }).then(() => closeTypeDrawer()),
      "Examination type updated"
    );
  }, [editingType, typeDraft, run, closeTypeDrawer, toast]);

  const handleToggleTypeStatus = useCallback((type) => {
    run(
      () => academicsApi.updateExaminationType(type.type_id, { is_active: !type.is_active }),
      type.is_active ? "Type deactivated" : "Type activated"
    );
  }, [run]);

  const confirmDeleteType = useCallback((type) => {
    setConfirmDelete({ type: "examType", id: type.type_id, name: type.name });
  }, []);

  const executeDeleteType = useCallback(() => {
    if (!confirmDelete.id) return;
    run(
      () => academicsApi.deleteExaminationType(confirmDelete.id),
      "Examination type deleted"
    ).then(() => setConfirmDelete({ type: null, id: null, name: "" }));
  }, [confirmDelete.id, run]);

  // ---- Grade Scales handlers ----
  const openCreateScaleDrawer = useCallback(() => {
    setScaleDraft({ name: "" });
    setDrawerScale(true);
  }, []);

  const closeScaleDrawer = useCallback(() => {
    setDrawerScale(false);
    setScaleDraft({ name: "" });
  }, []);

  const handleCreateScale = useCallback((e) => {
    e.preventDefault();
    if (!scaleDraft.name.trim()) {
      toast("Name the grade scale");
      return;
    }
    run(
      () => academicsApi.createGradeScale({ name: scaleDraft.name.trim() })
        .then(() => closeScaleDrawer()),
      "Grade scale created — add its levels below"
    );
  }, [scaleDraft, run, closeScaleDrawer, toast]);

  const handleNewScaleVersion = useCallback((scaleId) => {
    run(
      () => academicsApi.newGradeScaleVersion(scaleId),
      "New scale version opened; the old version stays frozen for history"
    );
  }, [run]);

  // A scale is only usable for new examinations while it is active, so the
  // list keeps an explicit activate/deactivate control per scale.
  const handleToggleScaleStatus = useCallback((scale) => {
    run(
      () => academicsApi.updateGradeScale(scale.scale_id, { is_active: !scale.is_active }),
      scale.is_active ? "Scale deactivated" : "Scale activated"
    );
  }, [run]);

  const handleOpenLevels = useCallback((scaleId) => {
    setOpenScale(openScale === scaleId ? null : scaleId);
  }, [openScale]);

  // Levels belong to exactly one scale; drop the previous selection's rows as
  // soon as the selection changes so stale grades are never shown — or edited
  // — under the new scale's heading.
  const { setData: setLevelsData } = levels;
  useEffect(() => {
    setLevelsData(null);
  }, [openScale, setLevelsData]);

  const openCreateLevelDrawer = useCallback((scaleId) => {
    setLevelDraft({ [scaleId]: { label: "", rank: 0, min_score: "", max_score: "", description: "" } });
    setDrawerLevel({ open: true, scaleId });
  }, []);

  const closeLevelDrawer = useCallback(() => {
    setDrawerLevel({ open: false, scaleId: null });
    setEditingLevel(null);
    setLevelDraft({});
  }, []);

  const handleCreateLevel = useCallback((e) => {
    e.preventDefault();
    const d = levelDraft[drawerLevel.scaleId] || {};
    if (!d.label?.trim()) {
      toast("Give the grade a label");
      return;
    }
    run(
      () => academicsApi.createGradeLevel(drawerLevel.scaleId, {
        label: d.label.trim(),
        rank: Number(d.rank) || 0,
        min_score: d.min_score === "" || d.min_score == null ? null : Number(d.min_score),
        max_score: d.max_score === "" || d.max_score == null ? null : Number(d.max_score),
        description: d.description?.trim() || null,
        grade_point: d.grade_point === "" || d.grade_point == null ? null : Number(d.grade_point),
        remark: d.remark?.trim() || null,
      }).then(() => closeLevelDrawer()),
      "Grade added"
    );
  }, [drawerLevel, levelDraft, run, closeLevelDrawer, toast]);

  const openEditLevelDrawer = useCallback((level) => {
    setLevelDraft({ [level.level_id]: {
      label: level.label,
      rank: level.rank,
      min_score: level.min_score ?? "",
      max_score: level.max_score ?? "",
      description: level.description || "",
      grade_point: level.grade_point ?? "",
      remark: level.remark || "",
    }});
    setEditingLevel(level);
    setDrawerLevel({ open: true, scaleId: level.scale_id });
  }, []);

  const handleUpdateLevel = useCallback((e) => {
    e.preventDefault();
    if (!editingLevel) return;
    const d = levelDraft[editingLevel.level_id] || {};
    if (!d.label?.trim()) {
      toast("Give the grade a label");
      return;
    }
    run(
      () => academicsApi.updateGradeLevel(editingLevel.level_id, {
        label: d.label.trim(),
        rank: Number(d.rank) || 0,
        min_score: d.min_score === "" || d.min_score == null ? null : Number(d.min_score),
        max_score: d.max_score === "" || d.max_score == null ? null : Number(d.max_score),
        description: d.description?.trim() || null,
        grade_point: d.grade_point === "" || d.grade_point == null ? null : Number(d.grade_point),
        remark: d.remark?.trim() || null,
      }).then(() => closeLevelDrawer()),
      "Grade updated"
    );
  }, [editingLevel, levelDraft, run, closeLevelDrawer, toast]);

  const confirmDeleteLevel = useCallback((level) => {
    setConfirmDelete({ type: "gradeLevel", id: level.level_id, name: level.label, scaleId: level.scale_id });
  }, []);

  const executeDeleteLevel = useCallback(() => {
    if (!confirmDelete.id) return;
    run(
      () => academicsApi.deleteGradeLevel(confirmDelete.id),
      "Grade deleted"
    ).then(() => setConfirmDelete({ type: null, id: null, name: "" }));
  }, [confirmDelete.id, run]);

  const currentScale = (scales.data || []).find((s) => s.scale_id === Number(openScale));

  // The reference lays the three sections out on one page, so the tab strip
  // navigates to a section instead of swapping panels.
  const sectionRefs = useRef({});
  const tabNavLock = useRef(0);

  const handleTabChange = useCallback((id) => {
    setActiveTab(id);
    tabNavLock.current = Date.now() + 900;
    const el = sectionRefs.current[id];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  // Keep the active tab in sync while the user scrolls the section stack.
  useEffect(() => {
    const anchor = sectionRefs.current.marking;
    if (!anchor) return undefined;
    let scrollParent = anchor.parentElement;
    while (scrollParent) {
      const { overflowY } = window.getComputedStyle(scrollParent);
      if (overflowY === "auto" || overflowY === "scroll") break;
      scrollParent = scrollParent.parentElement;
    }

    // Below the desktop breakpoint the content pane stops scrolling and the
    // document does instead, so pick whichever element actually scrolls now.
    const readScroll = () => {
      const paneScrolls = scrollParent && scrollParent.scrollHeight > scrollParent.clientHeight + 4;
      if (paneScrolls) {
        return {
          scrollTop: scrollParent.scrollTop,
          clientHeight: scrollParent.clientHeight,
          scrollHeight: scrollParent.scrollHeight,
        };
      }
      const doc = document.scrollingElement || document.documentElement;
      return {
        scrollTop: window.scrollY || doc.scrollTop,
        clientHeight: window.innerHeight || doc.clientHeight,
        scrollHeight: doc.scrollHeight,
      };
    };

    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        if (Date.now() < tabNavLock.current) return;
        let current = "marking";
        for (const id of ["marking", "types", "scales"]) {
          const el = sectionRefs.current[id];
          if (el && el.getBoundingClientRect().top <= 160) current = id;
        }
        // The last section can never reach the top of the scroll box, so
        // treat "scrolled to the bottom" as "Grade Scales".
        const { scrollTop, clientHeight, scrollHeight } = readScroll();
        if (scrollTop + clientHeight >= scrollHeight - 8) current = "scales";
        setActiveTab(current);
      });
    };
    // Scroll events do not bubble, so a capture-phase window listener sees
    // both the desktop pane and the document at the mobile breakpoint — the
    // tab therefore stays in sync even when the viewport is resized.
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true });
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [school.loading]);

  // ---- Render ----
  return (
    <AdminShell>
      <div className={styles.pageShell}>
        {/* Page Header */}
        <div className={styles.pageHeader}>
          <div className={styles.headerRow}>
            <div className={styles.headerLeft}>
              <h1 className={styles.headerTitle}>Exam Settings</h1>
              <span className={styles.badgeConfigured}>Configured</span>
            </div>
            <div className={styles.headerRight}>
              <span className={styles.infoPill}>
                <Info size={14} />
                Applies to new examinations
              </span>
              <span className={styles.btnAudit} title="Audit history coming soon">
                <History size={14} />
                Audit History
              </span>
            </div>
          </div>
          <p className={styles.headerSubtitle}>
            Configure marking system, examination types, and grade scales for your school
          </p>
        </div>

        {school.loading && <Spinner />}
        <ErrorBanner message={school.error || types.error || scales.error} />

        {!school.loading && !school.error && (
          <>
            {/* Tabs */}
            <div className={styles.tabsContainer}>
              <Tabs
                hidePanel
                value={activeTab}
                onChange={handleTabChange}
                className={styles.tabs}
                tabs={[
                  { id: "marking", label: "Marking System", icon: GraduationCap },
                  { id: "types", label: "Examination Types", icon: ClipboardList },
                  { id: "scales", label: "Grade Scales", icon: Trophy },
                ]}
              />
            </div>

            {/* Main Content */}
            <main className={styles.mainContent}>
              {/* ---- Marking System ---- */}
              <section
                id="marking"
                className={styles.section}
                ref={(el) => { sectionRefs.current.marking = el; }}
              >
                <div className={styles.markingPanel}>
                  <div className={styles.markingIntro}>
                    <h2 className={styles.markingTitle}>
                      Marking System
                      <Info className={styles.markingInfo} size={16} />
                    </h2>
                    <p className={styles.markingIntroText}>
                      Choose how student performance is recorded and reported for
                      examinations in your school.
                    </p>
                  </div>

                  <button
                    type="button"
                    className={`${styles.markOption} ${marking === "marks" ? styles.markOptionActive : ""}`}
                    onClick={() => selectMarking("marks")}
                    aria-pressed={marking === "marks"}
                  >
                    <span className={`${styles.markRadio} ${marking === "marks" ? styles.markRadioActive : ""}`} />
                    <span className={`${styles.markIcon} ${styles.markIconMarks}`}>
                      <Calculator size={22} />
                    </span>
                    <span className={styles.markBody}>
                      <span className={styles.markName}>Marks / Numbers</span>
                      <span className={styles.markDesc}>
                        Record marks, calculate percentage and rank students.
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.markOption} ${marking === "grades" ? styles.markOptionActive : ""}`}
                    onClick={() => selectMarking("grades")}
                    aria-pressed={marking === "grades"}
                  >
                    <span className={`${styles.markRadio} ${marking === "grades" ? styles.markRadioActive : ""}`} />
                    <span className={`${styles.markIcon} ${styles.markIconGrades}`}>
                      <LayoutGrid size={22} />
                    </span>
                    <span className={styles.markBody}>
                      <span className={styles.markName}>Grades</span>
                      <span className={styles.markDesc}>
                        Assign grades (e.g., A+, A, B) using a defined grade scale.
                      </span>
                    </span>
                  </button>

                  <div className={styles.markSelection}>
                    <span className={styles.markSelectionCheck} aria-hidden="true" />
                    <div className={styles.markSelectionText}>
                      <span className={styles.markSelectionLabel}>Current Selection</span>
                      <span className={styles.markSelectionValue}>
                        {marking === "marks" ? "Marks / Numbers" : "Grades"}
                      </span>
                      <span className={styles.markSelectionNote}>
                        <CalendarDays size={14} />
                        Effective for new examinations.
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              {/* ---- Examination Types ---- */}
              <section
                id="types"
                className={styles.section}
                ref={(el) => { sectionRefs.current.types = el; }}
              >
                <div className={styles.sectionCard}>
                  <div className={styles.cardHead}>
                    <div className={styles.cardHeadLeft}>
                      <span className={styles.headIcon}>
                        <ClipboardList size={20} />
                      </span>
                      <div className={styles.cardHeadCopy}>
                        <div className={styles.titleRow}>
                          <h2 className={styles.sectionTitle}>Examination Types</h2>
                          {(types.data || []).length > 0 && (
                            <span className={styles.countPill}>
                              {(types.data || []).length} types
                            </span>
                          )}
                        </div>
                        <p className={styles.sectionSubtitle}>
                          Define the different types of examinations conducted in your school.
                        </p>
                      </div>
                    </div>
                    <button className={styles.btnPrimary} onClick={openCreateTypeDrawer}>
                      <Plus size={16} />
                      Add Examination Type
                    </button>
                  </div>

                  {!types.loading && !types.error && (types.data || []).length === 0 ? (
                    <div className={styles.emptyState}>
                      <List className={styles.emptyStateIcon} size={44} />
                      <h3 className={styles.emptyStateTitle}>No examination types yet</h3>
                      <p className={styles.emptyStateText}>
                        Add Unit Test, Half-Yearly, Annual, and other examination types to get started.
                      </p>
                    </div>
                  ) : (
                    <div className={styles.tableWrapper}>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th className={styles.thNumber}>#</th>
                            <th>EXAMINATION TYPE</th>
                            <th>DESCRIPTION</th>
                            <th className={styles.thMedium}>DEFAULT MAX MARKS</th>
                            <th className={styles.thStatus}>STATUS</th>
                            <th className={styles.thActions}>ACTIONS</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(types.data || []).map((t, index) => {
                            // The wrapper clips vertical overflow, so the last
                            // rows open their menu upward instead.
                            const menuUp = index >= (types.data || []).length - 2;
                            return (
                            <tr key={t.type_id}>
                              <td className={styles.typeNumber}>{index + 1}</td>
                              <td className={styles.typeName}>{t.name}</td>
                              <td className={styles.typeDescription}>{t.description || "—"}</td>
                              <td className={styles.typeMaxMarks}>{t.default_max_marks}</td>
                              <td>
                                <span className={`${styles.statusPill} ${t.is_active ? styles.statusActive : styles.statusInactive}`}>
                                  <span className={styles.statusDot} />
                                  {t.is_active ? "Active" : "Inactive"}
                                </span>
                              </td>
                              <td>
                                <div className={styles.rowActions}>
                                  <button
                                    className={styles.iconBtn}
                                    onClick={() => openEditTypeDrawer(t)}
                                    title="Edit"
                                  >
                                    <Pencil size={15} />
                                  </button>
                                  <div className={styles.menuWrap}>
                                    <button
                                      className={styles.iconBtn}
                                      onClick={(e) => {
                                        if (openTypeMenu === t.type_id) closeTypeMenu();
                                        else openTypeMenuAt(t.type_id, e.currentTarget);
                                      }}
                                      title="More actions"
                                      aria-haspopup="menu"
                                      aria-expanded={openTypeMenu === t.type_id}
                                    >
                                      <MoreHorizontal size={18} />
                                    </button>
                                    {menuUp && openTypeMenu === t.type_id && (
                                      <span className={styles.rowMenuUpMarker} aria-hidden="true" />
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* ---- Row menu (rendered in a portal so the table wrapper's
                  ---- clipping never hides it) ---- */}
                  {openTypeMenu && typeMenuAnchor && createPortal(
                    (() => {
                      const rect = typeMenuAnchor.getBoundingClientRect();
                      const menuWidth = 180;
                      const gap = 6;
                      // Menu height is ~100px (2 items × ~40px + padding). Use a
                      // fixed estimate for upward positioning since we can't
                      // measure before render.
                      const menuHeight = 110;
                      const openUp = typeMenuUpFor(openTypeMenu);
                      const left = rect.right - menuWidth;
                      // rect.top/bottom are viewport-relative; with position:fixed
                      // the style top must also be viewport-relative.
                      const top = openUp
                        ? rect.top - gap - menuHeight
                        : rect.bottom + gap;
                      const style = {
                        position: "fixed",
                        top: `${top}px`,
                        left: `${Math.max(8, left)}px`,
                        width: `${menuWidth}px`,
                        zIndex: 60,
                      };
                      const t = typeById(openTypeMenu);
                      if (!t) return null;
                      return (
                        <div
                          ref={typeMenuRef}
                          className={styles.rowMenuPortal}
                          style={style}
                          role="menu"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            className={styles.rowMenuItem}
                            onClick={() => { closeTypeMenu(); handleToggleTypeStatus(t); }}
                          >
                            {t.is_active ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className={`${styles.rowMenuItem} ${styles.rowMenuDanger}`}
                            onClick={() => { closeTypeMenu(); confirmDeleteType(t); }}
                          >
                            Delete
                          </button>
                        </div>
                      );
                    })(),
                    document.body
                  )}

                  {/* Create/Edit Type Drawer */}
                  {drawerType && (
                    <div className={styles.drawerOverlay} onClick={closeTypeDrawer}>
                      <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
                        <div className={styles.drawerHeader}>
                          <h3>{drawerType === "create" ? "Add Examination Type" : "Edit Examination Type"}</h3>
                          <button className={styles.drawerClose} onClick={closeTypeDrawer}>
                            ✕
                          </button>
                        </div>
                        <div className={styles.drawerContent}>
                          <form
                            className={styles.drawerForm}
                            onSubmit={drawerType === "create" ? handleCreateType : handleUpdateType}
                          >
                            <div className={styles.field}>
                              <label className={styles.fieldLabel}>Name</label>
                              <input
                                className={styles.fieldInput}
                                value={typeDraft.name}
                                onChange={(e) => setTypeDraft({ ...typeDraft, name: e.target.value })}
                                placeholder="e.g. Unit Test, Half-Yearly, Annual"
                                required
                                autoFocus
                              />
                            </div>
                            <div className={styles.field}>
                              <label className={styles.fieldLabel}>Default Max Marks</label>
                              <input
                                className={styles.fieldInput}
                                type="number"
                                min="1"
                                value={typeDraft.default_max_marks}
                                onChange={(e) => setTypeDraft({ ...typeDraft, default_max_marks: e.target.value })}
                                required
                              />
                            </div>
                            <div className={styles.field}>
                              <label className={styles.fieldLabel}>Description (optional)</label>
                              <input
                                className={styles.fieldInput}
                                value={typeDraft.description}
                                onChange={(e) => setTypeDraft({ ...typeDraft, description: e.target.value })}
                                placeholder="Brief description of this examination type"
                              />
                            </div>
                            <div className={styles.drawerActions}>
                              <button type="button" className={styles.btnSecondary} onClick={closeTypeDrawer}>
                                Cancel
                              </button>
                              <button type="submit" className={styles.btnPrimary} disabled={busy}>
                                {drawerType === "create" ? "Add Type" : "Save Changes"}
                              </button>
                            </div>
                          </form>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* ---- Grade Scales ---- */}
              <section
                id="scales"
                className={styles.section}
                ref={(el) => { sectionRefs.current.scales = el; }}
              >
                <div className={styles.sectionCard}>
                  <div className={styles.cardHead}>
                    <div className={styles.cardHeadLeft}>
                      <span className={`${styles.headIcon} ${styles.headIconTrophy}`}>
                        <Trophy size={20} />
                      </span>
                      <div className={styles.cardHeadCopy}>
                        <div className={styles.titleRow}>
                          <h2 className={styles.sectionTitle}>Grade Scales</h2>
                          {(scales.data || []).length > 0 && (
                            <span className={styles.countPill}>
                              {(scales.data || []).length} scales
                            </span>
                          )}
                        </div>
                        <p className={styles.sectionSubtitle}>
                          Create and manage grade scales for grade-based reporting.
                        </p>
                      </div>
                    </div>
                    <div className={styles.cardHeadActions}>
                      <button
                        className={styles.btnOutline}
                        onClick={() => openScale && handleNewScaleVersion(openScale)}
                        disabled={busy || !openScale}
                      >
                        <Plus size={14} />
                        New Scale Version
                      </button>
                      <button
                        className={styles.btnOutline}
                        onClick={() => openScale && openCreateLevelDrawer(openScale)}
                        disabled={busy || !openScale}
                      >
                        <List size={14} />
                        Manage Levels
                      </button>
                    </div>
                  </div>

                  <div className={styles.scalesLayout}>
                    {/* Scales List - Left */}
                    <div className={styles.scalesList}>
                      {!scales.loading && !scales.error && (scales.data || []).length === 0 ? (
                        <div className={`${styles.emptyState} ${styles.emptyStateCompact}`}>
                          <LayoutGrid className={styles.emptyStateIcon} size={32} />
                          <h3 className={styles.emptyStateTitle}>No grade scales</h3>
                          <p className={styles.emptyStateText}>
                            Create a grade scale to use the Grades marking system.
                          </p>
                          <button className={styles.btnAddScale} onClick={openCreateScaleDrawer}>
                            <Plus size={16} />
                            Add Grade Scale
                          </button>
                        </div>
                      ) : (
                        <>
                          {(scales.data || []).map((s) => (
                            <div key={s.scale_id} className={styles.scaleRow}>
                              <button
                                type="button"
                                className={`${styles.scaleOption} ${Number(openScale) === s.scale_id ? styles.scaleOptionActive : ""}`}
                                onClick={() => handleOpenLevels(s.scale_id)}
                              >
                                <span className={`${styles.scaleRadio} ${Number(openScale) === s.scale_id ? styles.scaleRadioActive : ""}`} />
                                <span className={styles.scaleContent}>
                                  <span className={styles.scaleTitleRow}>
                                    <span className={styles.scaleName}>{s.name} — v{s.version}</span>
                                    {s.is_active && <span className={styles.currentTag}>(Current)</span>}
                                    <span className={`${styles.statusPill} ${s.is_active ? styles.statusActive : styles.statusInactive}`}>
                                      <span className={styles.statusDot} />
                                      {s.is_active ? "Active" : "Inactive"}
                                    </span>
                                  </span>
                                  <span className={styles.scaleDesc}>
                                    {s.description || `Version ${s.version} grade scale`}
                                  </span>
                                </span>
                              </button>
                              <button
                                type="button"
                                className={`${styles.scaleToggle} ${s.is_active ? styles.scaleToggleActive : ""}`}
                                onClick={() => handleToggleScaleStatus(s)}
                                disabled={busy}
                                title={s.is_active ? `Deactivate ${s.name} v${s.version}` : `Activate ${s.name} v${s.version}`}
                                aria-label={s.is_active ? `Deactivate ${s.name} version ${s.version}` : `Activate ${s.name} version ${s.version}`}
                              >
                                {s.is_active ? <PowerOff size={14} /> : <Power size={14} />}
                              </button>
                            </div>
                          ))}
                          <button className={styles.btnAddScale} onClick={openCreateScaleDrawer}>
                            <Plus size={14} />
                            Add Grade Scale
                          </button>
                        </>
                      )}
                    </div>

                    {/* Scale Detail - Right */}
                    <div className={styles.scalesDetail}>
                      {openScale ? (
                        <>
                          {levels.loading && <Spinner />}
                          <ErrorBanner message={levels.error} />
                          <div className={styles.detailHead}>
                            <div className={styles.detailTitleRow}>
                              <h3 className={styles.detailName}>
                                {currentScale?.name || "Scale"} — v{currentScale?.version || 1}
                              </h3>
                              {currentScale?.is_active && (
                                <span className={`${styles.statusPill} ${styles.statusActive}`}>
                                  <span className={styles.statusDot} />
                                  Active
                                </span>
                              )}
                            </div>
                            <p className={styles.detailMeta}>
                              Version: {currentScale?.version || 1}
                              {currentScale?.effective_from ? (
                                <> &nbsp;|&nbsp; Effective: {formatDate(currentScale.effective_from)}</>
                              ) : null}
                              {currentScale?.modified_at ? (
                                <> &nbsp;|&nbsp; Last updated: {formatDate(currentScale.modified_at)}</>
                              ) : null}
                            </p>
                          </div>

                          {!levels.loading && !levels.error && (
                            (levels.data || []).length === 0 ? (
                            <div className={styles.scalesDetailEmpty}>
                              <LayoutGrid className={styles.emptyStateIcon} size={32} />
                              <h3 className={styles.emptyStateTitle}>No levels yet</h3>
                              <p className={styles.emptyStateText}>
                                Click "Manage Levels" to add grade levels to this scale.
                              </p>
                            </div>
                          ) : (
                            <div className={styles.tableWrapper}>
                              <table className={styles.table}>
                                <thead>
                                  <tr>
                                    <th className={styles.thNumber}>#</th>
                                    <th>PERCENTAGE RANGE</th>
                                    <th>GRADE</th>
                                    <th className={styles.thMedium}>GRADE POINT</th>
                                    <th>REMARKS</th>
                                    <th className={styles.thActions}>ACTIONS</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {(levels.data || []).map((l, i) => (
                                    <tr key={l.level_id}>
                                      <td className={styles.typeNumber}>{i + 1}</td>
                                      <td className={styles.levelRange}>
                                        {l.min_score != null && l.max_score != null
                                          ? `${Number(l.min_score).toFixed(2)}% – ${Number(l.max_score).toFixed(2)}%`
                                          : "Direct grade"}
                                      </td>
                                      <td className={styles.levelLabel}>{l.label}</td>
                                      <td className={styles.levelRank}>
                                        {l.grade_point != null ? l.grade_point : "—"}
                                      </td>
                                      <td className={styles.levelDescription}>
                                        {l.remark || l.description || "—"}
                                      </td>
                                      <td>
                                        <div className={styles.rowActions}>
                                          <button
                                            className={styles.iconBtn}
                                            title="Edit grade"
                                            onClick={() => openEditLevelDrawer(l)}
                                          >
                                            <Pencil size={15} />
                                          </button>
                                          <button
                                            className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                                            title="Delete grade"
                                            onClick={() => confirmDeleteLevel(l)}
                                          >
                                            <Trash2 size={15} />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )
                          )}
                        </>
                      ) : (
                        <div className={styles.scalesDetailEmpty}>
                          <LayoutGrid className={styles.emptyStateIcon} size={44} />
                          <h3 className={styles.emptyStateTitle}>Select a grade scale</h3>
                          <p className={styles.emptyStateText}>
                            Choose a scale from the list to view its levels and manage versions.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            </main>
          </>
        )}

        {/* Confirm Dialog for Marking System Switch */}
        <div
          className={`${styles.confirmOverlay} ${confirmSwitch ? "" : styles.confirmOverlayHidden}`}
          onClick={() => setConfirmSwitch(null)}
        >
          <div className={styles.confirmDialog} onClick={(e) => e.stopPropagation()}>
            <div className={styles.confirmHeader}>
              <h3>Switch marking system</h3>
            </div>
            <div className={styles.confirmBody}>
              <p className={styles.confirmMessage}>
                Switch to {confirmSwitch === "marks" ? "marks / numbers" : "grades"}?
                New examinations use the new system. Published results keep their original format.
              </p>
            </div>
            <div className={styles.confirmActions}>
              <button className={styles.btnSecondary} onClick={() => setConfirmSwitch(null)}>
                Cancel
              </button>
              <button className={styles.btnPrimary} onClick={confirmMarkingSwitch} disabled={busy}>
                Switch
              </button>
            </div>
          </div>
        </div>

        {/* Create Scale Drawer */}
        {drawerScale && (
          <div className={styles.drawerOverlay} onClick={closeScaleDrawer}>
            <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
              <div className={styles.drawerHeader}>
                <h3>Add Grade Scale</h3>
                <button className={styles.drawerClose} onClick={closeScaleDrawer}>
                  ✕
                </button>
              </div>
              <div className={styles.drawerContent}>
                <form className={styles.drawerForm} onSubmit={handleCreateScale}>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>Scale Name</label>
                    <input
                      className={styles.fieldInput}
                      value={scaleDraft.name}
                      onChange={(e) => setScaleDraft({ name: e.target.value })}
                      placeholder="e.g. CBSE 9-point, ICSE 7-point, Custom"
                      required
                      autoFocus
                    />
                  </div>
                  <div className={styles.drawerActions}>
                    <button type="button" className={styles.btnSecondary} onClick={closeScaleDrawer}>
                      Cancel
                    </button>
                    <button type="submit" className={styles.btnPrimary} disabled={busy}>
                      Add Scale
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Create/Edit Level Drawer */}
        {drawerLevel.open && drawerLevel.scaleId && (
          <div className={styles.drawerOverlay} onClick={closeLevelDrawer}>
            <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
              <div className={styles.drawerHeader}>
                <h3>{editingLevel ? "Edit Grade Level" : "Add Grade Level"}</h3>
                <button className={styles.drawerClose} onClick={closeLevelDrawer}>
                  ✕
                </button>
              </div>
              <div className={styles.drawerContent}>
                <form
                  className={styles.drawerForm}
                  onSubmit={editingLevel ? handleUpdateLevel : handleCreateLevel}
                >
                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>Label (e.g. A+, A, B+)</label>
                    <input
                      className={styles.fieldInput}
                      value={levelDraft[editingLevel ? editingLevel.level_id : drawerLevel.scaleId]?.label || ""}
                      onChange={(e) => setLevelDraft({
                        ...levelDraft,
                        [editingLevel ? editingLevel.level_id : drawerLevel.scaleId]: {
                          ...levelDraft[editingLevel ? editingLevel.level_id : drawerLevel.scaleId],
                          label: e.target.value,
                        },
                      })}
                      required
                      autoFocus
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>Rank (lower = better)</label>
                    <input
                      className={styles.fieldInput}
                      type="number"
                      value={levelDraft[editingLevel ? editingLevel.level_id : drawerLevel.scaleId]?.rank ?? ""}
                      onChange={(e) => setLevelDraft({
                        ...levelDraft,
                        [editingLevel ? editingLevel.level_id : drawerLevel.scaleId]: {
                          ...levelDraft[editingLevel ? editingLevel.level_id : drawerLevel.scaleId],
                          rank: e.target.value,
                        },
                      })}
                      required
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>Min Score (optional)</label>
                    <input
                      className={styles.fieldInput}
                      type="number"
                      step="any"
                      value={levelDraft[editingLevel ? editingLevel.level_id : drawerLevel.scaleId]?.min_score ?? ""}
                      onChange={(e) => setLevelDraft({
                        ...levelDraft,
                        [editingLevel ? editingLevel.level_id : drawerLevel.scaleId]: {
                          ...levelDraft[editingLevel ? editingLevel.level_id : drawerLevel.scaleId],
                          min_score: e.target.value,
                        },
                      })}
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>Max Score (optional)</label>
                    <input
                      className={styles.fieldInput}
                      type="number"
                      step="any"
                      value={levelDraft[editingLevel ? editingLevel.level_id : drawerLevel.scaleId]?.max_score ?? ""}
                      onChange={(e) => setLevelDraft({
                        ...levelDraft,
                        [editingLevel ? editingLevel.level_id : drawerLevel.scaleId]: {
                          ...levelDraft[editingLevel ? editingLevel.level_id : drawerLevel.scaleId],
                          max_score: e.target.value,
                        },
                      })}
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>Grade Point (optional)</label>
                    <input
                      className={styles.fieldInput}
                      type="number"
                      step="any"
                      value={levelDraft[editingLevel ? editingLevel.level_id : drawerLevel.scaleId]?.grade_point ?? ""}
                      onChange={(e) => setLevelDraft({
                        ...levelDraft,
                        [editingLevel ? editingLevel.level_id : drawerLevel.scaleId]: {
                          ...levelDraft[editingLevel ? editingLevel.level_id : drawerLevel.scaleId],
                          grade_point: e.target.value,
                        },
                      })}
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>Remarks (optional)</label>
                    <input
                      className={styles.fieldInput}
                      value={levelDraft[editingLevel ? editingLevel.level_id : drawerLevel.scaleId]?.remark || ""}
                      onChange={(e) => setLevelDraft({
                        ...levelDraft,
                        [editingLevel ? editingLevel.level_id : drawerLevel.scaleId]: {
                          ...levelDraft[editingLevel ? editingLevel.level_id : drawerLevel.scaleId],
                          remark: e.target.value,
                        },
                      })}
                      placeholder="e.g. Outstanding"
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>Description (optional)</label>
                    <input
                      className={styles.fieldInput}
                      value={levelDraft[editingLevel ? editingLevel.level_id : drawerLevel.scaleId]?.description || ""}
                      onChange={(e) => setLevelDraft({
                        ...levelDraft,
                        [editingLevel ? editingLevel.level_id : drawerLevel.scaleId]: {
                          ...levelDraft[editingLevel ? editingLevel.level_id : drawerLevel.scaleId],
                          description: e.target.value,
                        },
                      })}
                    />
                  </div>
                  <div className={styles.drawerActions}>
                    <button type="button" className={styles.btnSecondary} onClick={closeLevelDrawer}>
                      Cancel
                    </button>
                    <button type="submit" className={styles.btnPrimary} disabled={busy}>
                      {editingLevel ? "Save Changes" : "Add Grade"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Dialog */}
        {(confirmDelete.type === "examType" || confirmDelete.type === "gradeLevel") && (
          <div className={styles.confirmOverlay} onClick={() => setConfirmDelete({ type: null, id: null, name: "" })}>
            <div className={styles.confirmDialog} onClick={(e) => e.stopPropagation()}>
              <div className={styles.confirmHeader}>
                <h3>
                  {confirmDelete.type === "examType" ? "Delete Examination Type" : "Delete Grade Level"}
                </h3>
              </div>
              <div className={styles.confirmBody}>
                <p className={styles.confirmMessage}>
                  Are you sure you want to delete <strong>"{confirmDelete.name}"</strong>?
                  This action cannot be undone.
                </p>
              </div>
              <div className={styles.confirmActions}>
                <button
                  className={styles.btnSecondary}
                  onClick={() => setConfirmDelete({ type: null, id: null, name: "" })}
                >
                  Cancel
                </button>
                <button
                  className={`${styles.btnPrimary} ${styles.btnDanger}`}
                  onClick={confirmDelete.type === "examType" ? executeDeleteType : executeDeleteLevel}
                  disabled={busy}
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
