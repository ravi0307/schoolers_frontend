import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "./AuthContext";
import * as peopleApi from "../api/people";

const TeacherContext = createContext(null);

const asArray = (value) => (Array.isArray(value) ? value : []);

function normalizeResponsibilities(value) {
  // A missing/legacy endpoint answers with `[]`; treat it as an empty snapshot
  // instead of crashing the portal. Identity never comes from this payload —
  // it is only a description of what the signed-in teacher may do.
  const source = value && !Array.isArray(value) ? value : {};
  return {
    staff_id: source.staff_id ?? null,
    class_teacher_classes: asArray(source.class_teacher_classes),
    subject_assignments: asArray(source.subject_assignments),
    permissions: asArray(source.permissions),
  };
}

export function TeacherProvider({ children }) {
  const { user } = useAuth();
  const [load, setLoad] = useState([]);
  const [responsibilities, setResponsibilities] = useState(() => normalizeResponsibilities(null));
  const [selectedClassId, setSelectedClassId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [teachingLoadError, setTeachingLoadError] = useState(null);
  const [responsibilitiesError, setResponsibilitiesError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Keep the last good snapshot so a failed retry cannot erase assignments that
  // were loaded successfully before the retry.
  const loadRef = useRef([]);
  const responsibilitiesRef = useRef(normalizeResponsibilities(null));

  const retryResponsibilities = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    if (!user?.linkedPersonId) {
      loadRef.current = [];
      responsibilitiesRef.current = normalizeResponsibilities(null);
      setLoad([]);
      setResponsibilities(responsibilitiesRef.current);
      setTeachingLoadError(null);
      setResponsibilitiesError(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setTeachingLoadError(null);
    setResponsibilitiesError(null);
    Promise.all([
      // Keep both failures distinguishable from a successful legacy `[]`.
      peopleApi.teachingLoad(user.linkedPersonId)
        .then((value) => ({ ok: true, value }))
        .catch(() => ({ ok: false })),
      peopleApi.myTeacherResponsibilities()
        .then((value) => ({ ok: true, value }))
        .catch(() => ({ ok: false })),
    ]).then(([loadResult, scopeResult]) => {
      if (!active) return;
      const nextLoad = loadResult.ok ? asArray(loadResult.value) : loadRef.current;
      const nextResponsibilities = scopeResult.ok
        ? normalizeResponsibilities(scopeResult.value)
        : responsibilitiesRef.current;
      loadRef.current = nextLoad;
      responsibilitiesRef.current = nextResponsibilities;
      setLoad(nextLoad);
      setResponsibilities(nextResponsibilities);
      setTeachingLoadError(
        loadResult.ok ? null : "Could not load your teaching assignments."
      );
      setResponsibilitiesError(
        scopeResult.ok ? null : "Could not load your teaching responsibilities."
      );
      const classIds = [
        ...nextLoad.map((row) => row.class_id),
        ...nextResponsibilities.class_teacher_classes.map((row) => row.class_id),
        ...nextResponsibilities.subject_assignments.map((row) => row.class_id),
      ].filter((id) => id != null);
      setSelectedClassId((current) => {
        if (current != null && classIds.some((id) => String(id) === String(current))) return current;
        return classIds.length ? classIds[0] : null;
      });
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user?.linkedPersonId, reloadKey]);

  const classTeacherClassIds = useMemo(
    () => responsibilities.class_teacher_classes.map((row) => row.class_id),
    [responsibilities.class_teacher_classes]
  );

  const classIds = useMemo(
    () => [...new Set([
      ...load.map((row) => row.class_id),
      ...classTeacherClassIds,
      ...responsibilities.subject_assignments.map((row) => row.class_id),
    ].filter((id) => id != null))],
    [classTeacherClassIds, load, responsibilities.subject_assignments]
  );

  const subjectsForSelectedClass = useMemo(
    () => [...new Set([
      ...load
        .filter((row) => String(row.class_id) === String(selectedClassId))
        .map((row) => row.subject_id),
      ...responsibilities.subject_assignments
        .filter((row) => String(row.class_id) === String(selectedClassId))
        .map((row) => row.subject_id),
    ].filter((id) => id != null))],
    [load, responsibilities.subject_assignments, selectedClassId]
  );

  const isClassTeacher = classTeacherClassIds.length > 0;

  function canMonitorClass(classId) {
    if (classId == null) return false;
    return classTeacherClassIds.some((id) => String(id) === String(classId));
  }

  // Read scope is deliberately broader than class monitoring: a subject teacher
  // may open the directory for a class they teach without gaining the class
  // teacher's monitoring workflow. The server remains the source of truth.
  function canReadClassStudents(classId) {
    if (classId == null) return false;
    return classIds.some((id) => String(id) === String(classId));
  }

  function canBrowseStudents() {
    return classIds.length > 0;
  }

  function canTeachSubject(classId, subjectId) {
    if (classId == null || subjectId == null) return false;
    const matches = (row) =>
      String(row.class_id) === String(classId) && String(row.subject_id) === String(subjectId);
    return [...load, ...responsibilities.subject_assignments].some(matches);
  }

  // Attendance ownership is narrower than teaching: only the assigned Class
  // Teacher may write. Subject assignments grant a roster read, never a write.
  function canMarkAttendance(classId) {
    return canMonitorClass(classId);
  }

  function hasPermission(permissionKey) {
    return responsibilities.permissions.includes(permissionKey);
  }

  return (
    <TeacherContext.Provider
      value={{
        load,
        classIds,
        selectedClassId,
        setSelectedClassId,
        subjectsForSelectedClass,
        responsibilities,
        classTeacherClassIds,
        staffId: responsibilities.staff_id || user?.linkedPersonId || null,
        isClassTeacher,
        canMonitorClass,
        canReadClassStudents,
        canBrowseStudents,
        canTeachSubject,
        canMarkAttendance,
        hasPermission,
        loading,
        teachingLoadError,
        responsibilitiesError,
        retryResponsibilities,
      }}
    >
      {children}
    </TeacherContext.Provider>
  );
}

export function useTeacherContext() {
  const ctx = useContext(TeacherContext);
  if (!ctx) throw new Error("useTeacherContext must be used within TeacherProvider");
  return ctx;
}
