import { useState, useCallback } from "react";
import { LayoutGrid, List, Target, Plus, Pencil, Trash2, History, Info, Trophy, Award, GraduationCap, CalendarDays, ClipboardList, FileText, Layers, BookOpen } from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import * as academicsApi from "../../api/academics";
import * as schoolsApi from "../../api/schools";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty, Pill } from "../../components/ui/Primitives";
import Tabs from "../../components/ui/Tabs";
import PageHeader from "../../components/ui/PageHeader";
import { apiErrorMessage } from "../../api/client";
import styles from "./AdminExamSettings.module.css";

/**
 * Examination settings: the school's marking system, examination types,
 * and grade scales. Grade scales version on change so published results
 * always render under the rules they were published with.
 */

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
  const toast = useToast();

  const levels = useApi(
    () => (openScale ? academicsApi.listGradeLevels(openScale) : Promise.resolve([])),
    [openScale]
  );

  const marking = school.data?.marking_system || "marks";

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

  const handleToggleScaleStatus = useCallback((scale) => {
    run(
      () => academicsApi.updateGradeScale(scale.scale_id, { is_active: !scale.is_active }),
      scale.is_active ? "Scale deactivated" : "Scale activated"
    );
  }, [run]);

  const handleOpenLevels = useCallback((scaleId) => {
    setOpenScale(openScale === scaleId ? null : scaleId);
  }, [openScale]);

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

  // ---- Render ----
  return (
    <AdminShell>
      {/* Page Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerRow}>
          <div className={styles.headerLeft}>
            <h1 className={styles.headerTitle}>Exam Settings</h1>
            <span className={styles.badgeConfigured}>Configured</span>
          </div>
          <div className={styles.headerRight}>
            <span className={styles.infoPill}>
              <Info size={12} />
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
              variant="pills"
              value={activeTab}
              onChange={setActiveTab}
              className={styles.tabs}
              tabs={[
                { id: "marking", label: "Marking System", icon: Target },
                { id: "types", label: "Examination Types", icon: List },
                { id: "scales", label: "Grade Scales", icon: LayoutGrid },
              ]}
            />
          </div>

          {/* Main Content */}
          <main className={styles.mainContent}>
            {/* ---- Marking System Tab ---- */}
            {activeTab === "marking" && (
              <div className={styles.markingTab}>
                <div className={styles.markingHeader}>
                  <h2>Marking System</h2>
                </div>

                <div className={styles.markingCards}>
                  {/* Marks/Numbers Card */}
                  <div className={`${styles.markingCard} ${marking === "marks" ? styles.markingCardSelected : ""}`}>
                    <div className={styles.cardHeader}>
                      <div className={styles.cardIcon}>
                        <Target size={20} />
                      </div>
                      <h3 className={styles.cardTitle}>Marks / Numbers</h3>
                      <div className={`${styles.cardRadio} ${marking === "marks" ? styles.cardRadioSelected : ""}`} />
                    </div>
                    <div className={styles.cardBody}>
                      <p className={styles.cardDescription}>
                        Teachers enter numeric scores against maximum marks for each question.
                        Ideal for traditional percentage-based assessment.
                      </p>
                      <div className={styles.currentSelection}>
                        <span className={styles.currentSelectionLabel}>Current Selection</span>
                        <span className={styles.currentSelectionValue}>
                          {marking === "marks" ? "✓ Marks / Numbers (Active)" : "Marks / Numbers"}
                        </span>
                        {marking !== "marks" && (
                          <p className={styles.currentSelectionNote}>
                            Switching affects new examinations only. Published results keep their original format.
                          </p>
                        )}
                      </div>
                    </div>
                    <div className={styles.cardFooter}>
                      <button
                        className={styles.btnSelect}
                        disabled={busy || marking === "marks"}
                        onClick={() => handleMarkingSwitch("marks")}
                      >
                        {marking === "marks" ? "Currently Active" : "Select Marks System"}
                      </button>
                    </div>
                  </div>

                  {/* Grades Card */}
                  <div className={`${styles.markingCard} ${marking === "grades" ? styles.markingCardSelected : ""}`}>
                    <div className={styles.cardHeader}>
                      <div className={`${styles.cardIcon} ${styles.cardIconGrades}`}>
                        <LayoutGrid size={20} />
                      </div>
                      <h3 className={styles.cardTitle}>Grades</h3>
                      <div className={`${styles.cardRadio} ${marking === "grades" ? styles.cardRadioSelected : ""}`} />
                    </div>
                    <div className={styles.cardBody}>
                      <p className={styles.cardDescription}>
                        Teachers assign grades from the school's grade scale.
                        Requires at least one active grade scale with levels configured.
                      </p>
                      <div className={styles.currentSelection}>
                        <span className={styles.currentSelectionLabel}>Current Selection</span>
                        <span className={styles.currentSelectionValue}>
                          {marking === "grades" ? "✓ Grades (Active)" : "Grades"}
                        </span>
                        {marking !== "grades" && (
                          <p className={styles.currentSelectionNote}>
                            Switching affects new examinations only. Published results keep their original format.
                          </p>
                        )}
                      </div>
                    </div>
                    <div className={styles.cardFooter}>
                      <button
                        className={styles.btnSelect}
                        disabled={busy || marking === "grades"}
                        onClick={() => handleMarkingSwitch("grades")}
                      >
                        {marking === "grades" ? "Currently Active" : "Select Grades System"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ---- Examination Types Tab ---- */}
            {activeTab === "types" && (
              <div className={styles.typesTab}>
                <div className={styles.typesHeader}>
                  <h2>Examination Types</h2>
                  <button className={styles.btnAddType} onClick={openCreateTypeDrawer}>
                    <Plus size={16} />
                    Add Examination Type
                  </button>
                </div>

                <div className={styles.typesTableWrapper}>
                  {!types.loading && !types.error && (types.data || []).length === 0 ? (
                    <div className={styles.emptyState}>
                      <List className={styles.emptyStateIcon} size={48} />
                      <h3 className={styles.emptyStateTitle}>No examination types yet</h3>
                      <p className={styles.emptyStateText}>
                        Add Unit Test, Half-Yearly, Annual, and other examination types to get started.
                      </p>
                    </div>
                  ) : (
                    <table className={styles.typesTable}>
                      <thead>
                        <tr>
                          <th className={styles.thNumber}>#</th>
                          <th>TYPE</th>
                          <th>DESCRIPTION</th>
                          <th className={styles.thMedium}>DEFAULT MAX MARKS</th>
                          <th className={styles.thSmall}>STATUS</th>
                          <th className={styles.thSmall}>ACTIONS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(types.data || []).map((t, index) => (
                          <tr key={t.type_id}>
                            <td className={styles.typeNumber}>{index + 1}</td>
                            <td className={styles.typeName}>{t.name}</td>
                            <td className={styles.typeDescription}>{t.description || "—"}</td>
                            <td className={styles.typeMaxMarks}>{t.default_max_marks}</td>
                            <td>
                              <span className={`${styles.typeStatus} ${t.is_active ? "active" : "inactive"}`}>
                                {t.is_active ? "Active" : "Inactive"}
                              </span>
                            </td>
                            <td>
                              <div className={styles.typeActions}>
                                <button
                                  className={styles.btnAction}
                                  onClick={() => openEditTypeDrawer(t)}
                                  title="Edit"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  className={`${styles.btnAction} ${!t.is_active ? "deactivate" : "activate"}`}
                                  onClick={() => handleToggleTypeStatus(t)}
                                  title={t.is_active ? "Deactivate" : "Activate"}
                                >
                                  {t.is_active ? "⏸" : "▶"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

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
                          <button
                            type="button"
                            className={styles.btnSecondary}
                            onClick={closeTypeDrawer}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className={styles.btnPrimary}
                            disabled={busy}
                          >
                            {drawerType === "create" ? "Add Type" : "Save Changes"}
                          </button>
                        </div>
                      </form>
                      </div>
                    </div>
                  </div>
                )}

                {/* Delete Confirmation Dialog */}
                {confirmDelete.type === "examType" && (
                  <div className={styles.confirmOverlay} onClick={() => setConfirmDelete({ type: null, id: null, name: "" })}>
                    <div className={styles.confirmDialog} onClick={(e) => e.stopPropagation()}>
                      <div className={styles.confirmHeader}>
                        <h3>Delete Examination Type</h3>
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
                          className={`${styles.btnPrimary} delete`}
                          onClick={executeDeleteType}
                          disabled={busy}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ---- Grade Scales Tab ---- */}
            {activeTab === "scales" && (
              <div className={styles.scalesTab}>
                <div className={styles.scalesHeader}>
                  <div className={styles.headerLeft}>
                    <Trophy className={styles.sectionIcon} size={20} />
                    <h2>Grade Scales</h2>
                    {(scales.data || []).length > 0 && (
                      <span className={styles.countPill}>{(scales.data || []).length} scales</span>
                    )}
                  </div>
                  <div className={styles.headerActions}>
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
                <p className={styles.sectionSubtitle}>
                  Create and manage grade scales for grade-based reporting.
                </p>

                <div className={styles.scalesLayout}>
                  {/* Scales List - Left Sidebar */}
                  <div className={styles.scalesList}>
                    {!scales.loading && !scales.error && (scales.data || []).length === 0 ? (
                      <div className={`${styles.emptyState} ${styles.emptyStateCompact}`}>
                        <LayoutGrid className={styles.emptyStateIcon} size={32} />
                        <h3 className={styles.emptyStateTitle}>No grade scales</h3>
                        <p className={`${styles.emptyStateText} ${styles.emptyStateTextSmall}`}>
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
                          <div
                            key={s.scale_id}
                            className={`${styles.scaleItem} ${Number(openScale) === s.scale_id ? styles.scaleItemActive : ""}`}
                            onClick={() => handleOpenLevels(s.scale_id)}
                          >
                            <span className={`${styles.scaleRadio} ${Number(openScale) === s.scale_id ? styles.scaleRadioSelected : ""}`} />
                            <div className={styles.scaleItemBody}>
                              <div className={styles.scaleItemTitleRow}>
                                <span className={styles.scaleItemName}>
                                  {s.name} — v{s.version}
                                </span>
                                {s.is_active && <span className={styles.currentTag}>(Current)</span>}
                              </div>
                              <div className={styles.scaleItemMeta}>
                                <span className={styles.scaleVersion}>Version {s.version}</span>
                                <span className={`${styles.scaleStatus} ${s.is_active ? "active" : "inactive"}`}>
                                  {s.is_active ? "Active" : "Inactive"}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                        <button className={styles.btnAddScaleGhost} onClick={openCreateScaleDrawer}>
                          <Plus size={14} />
                          Add Grade Scale
                        </button>
                      </>
                    )}
                  </div>

                  {/* Scale Detail - Right Panel */}
                  <div className={styles.scalesDetail}>
                    {openScale ? (
                      <>
                        {levels.loading && <Spinner />}
                        <ErrorBanner message={levels.error} />
                        {(() => {
                          const currentScale = (scales.data || []).find(
                            (s) => s.scale_id === Number(openScale)
                          );
                          return (
                            <div className={styles.scalesDetailHeader}>
                              <div className={styles.scalesDetailTitleRow}>
                                <h3 className={styles.scalesDetailName}>
                                  {currentScale?.name || "Scale"} — v{currentScale?.version || 1}
                                </h3>
                                {currentScale?.is_active && (
                                  <span className={styles.pillActive}>Active</span>
                                )}
                              </div>
                              <p className={styles.scalesDetailMeta}>
                                Version: {currentScale?.version || 1}
                                {currentScale?.effective_from ? (
                                  <> &nbsp;|&nbsp; Effective: {currentScale.effective_from}</>
                                ) : null}
                              </p>
                            </div>
                          );
                        })()}

                        {!levels.loading && !levels.error && (levels.data || []).length === 0 ? (
                          <div className={styles.scalesDetailEmpty}>
                            <LayoutGrid className={styles.emptyStateIcon} size={32} />
                            <h3 className={styles.emptyStateTitle}>No levels yet</h3>
                            <p className={styles.emptyStateText}>
                              Click "Manage Levels" to add grade levels to this scale.
                            </p>
                          </div>
                        ) : (
                          <div className={styles.levelsTableWrapper}>
                            <table className={styles.levelsTable}>
                              <thead>
                                <tr>
                                  <th className={styles.thNumber}>#</th>
                                  <th>PERCENTAGE RANGE</th>
                                  <th>GRADE</th>
                                  <th className={styles.thRank}>GRADE POINT</th>
                                  <th>REMARKS</th>
                                  <th className={styles.thSmall}>ACTIONS</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(levels.data || []).map((l, i) => (
                                  <tr key={l.level_id}>
                                    <td className={styles.typeNumber}>{i + 1}</td>
                                    <td className={styles.levelRange}>
                                      {l.min_score != null && l.max_score != null
                                        ? `${l.min_score.toFixed(2)}% – ${l.max_score.toFixed(2)}%`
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
                                      <div className={styles.typeActions}>
                                        <button
                                          className={styles.btnAction}
                                          title="Edit grade"
                                          onClick={() => openEditLevelDrawer(l)}
                                        >
                                          <Pencil size={14} />
                                        </button>
                                        <button
                                          className={`${styles.btnAction} delete`}
                                          title="Delete grade"
                                          onClick={() => confirmDeleteLevel(l)}
                                        >
                                          <Trash2 size={14} />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className={styles.scalesDetailEmpty}>
                        <LayoutGrid className={styles.emptyStateIcon} size={48} />
                        <h3 className={styles.emptyStateTitle}>Select a grade scale</h3>
                        <p className={styles.emptyStateText}>
                          Choose a scale from the list to view its levels and manage versions.
                        </p>
                      </div>
                    )}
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
                          <button
                            type="button"
                            className={styles.btnSecondary}
                            onClick={closeScaleDrawer}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className={styles.btnPrimary}
                            disabled={busy}
                          >
                            Add Scale
                          </button>
                        </div>
                      </form>
                      </div>
                    </div>
                  </div>
                )}

                {/* Create Level Drawer */}
                {drawerLevel.open && drawerLevel.scaleId && (
                  <div className={styles.drawerOverlay} onClick={closeLevelDrawer}>
                    <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
                      <div className={styles.drawerHeader}>
                        <h3>Add Grade Level</h3>
                        <button className={styles.drawerClose} onClick={closeLevelDrawer}>
                          ✕
                        </button>
                      </div>
                      <div className={styles.drawerContent}>
                        <form className={styles.drawerForm} onSubmit={handleCreateLevel}>
                        <div className={styles.field}>
                          <label className={styles.fieldLabel}>Label (e.g. A+, A, B+)</label>
                          <input
                            className={styles.fieldInput}
                            value={levelDraft[drawerLevel.scaleId]?.label || ""}
                            onChange={(e) => setLevelDraft({
                              ...levelDraft,
                              [drawerLevel.scaleId]: { ...levelDraft[drawerLevel.scaleId], label: e.target.value }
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
                            value={levelDraft[drawerLevel.scaleId]?.rank ?? ""}
                            onChange={(e) => setLevelDraft({
                              ...levelDraft,
                              [drawerLevel.scaleId]: { ...levelDraft[drawerLevel.scaleId], rank: e.target.value }
                            })}
                            required
                          />
                        </div>
                        <div className={styles.field}>
                          <label className={styles.fieldLabel}>Min Score (optional)</label>
                          <input
                            className={styles.fieldInput}
                            type="number"
                            value={levelDraft[drawerLevel.scaleId]?.min_score ?? ""}
                            onChange={(e) => setLevelDraft({
                              ...levelDraft,
                              [drawerLevel.scaleId]: { ...levelDraft[drawerLevel.scaleId], min_score: e.target.value }
                            })}
                          />
                        </div>
                        <div className={styles.field}>
                          <label className={styles.fieldLabel}>Max Score (optional)</label>
                          <input
                            className={styles.fieldInput}
                            type="number"
                            value={levelDraft[drawerLevel.scaleId]?.max_score ?? ""}
                            onChange={(e) => setLevelDraft({
                              ...levelDraft,
                              [drawerLevel.scaleId]: { ...levelDraft[drawerLevel.scaleId], max_score: e.target.value }
                            })}
                          />
                        </div>
                        <div className={styles.field}>
                          <label className={styles.fieldLabel}>Description (optional)</label>
                          <input
                            className={styles.fieldInput}
                            value={levelDraft[drawerLevel.scaleId]?.description || ""}
                            onChange={(e) => setLevelDraft({
                              ...levelDraft,
                              [drawerLevel.scaleId]: { ...levelDraft[drawerLevel.scaleId], description: e.target.value }
                            })}
                          />
                        </div>
                        <div className={styles.drawerActions}>
                          <button
                            type="button"
                            className={styles.btnSecondary}
                            onClick={closeLevelDrawer}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className={styles.btnPrimary}
                            disabled={busy}
                          >
                            Add Grade
                          </button>
                        </div>
                      </form>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </main>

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
                  New examinations use the new system; published results keep their original format.
                </p>
              </div>
              <div className={styles.confirmActions}>
                <button
                  className={styles.btnSecondary}
                  onClick={() => setConfirmSwitch(null)}
                >
                  Cancel
                </button>
                <button
                  className={styles.btnPrimary}
                  onClick={confirmMarkingSwitch}
                  disabled={busy}
                >
                  Switch
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </AdminShell>
  );
}