export const asArray = (value) => (Array.isArray(value) ? value : []);

// The teacher dashboard only lists subjects the signed-in teacher actually
// teaches in a class. A class-teacher-only class has an empty list, while a
// teacher with both roles keeps their subjects here.
export function hasTeachingAssignment(item) {
  return asArray(item?.subjects).length > 0;
}

export function todayIso() {
  const now = new Date();
  const pad = (part) => String(part).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function formatDateTime(value) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

export function classLabel(classId, classes = []) {
  const match = asArray(classes).find(
    (item) => String(item.class_id ?? item.id) === String(classId)
  );
  return match?.name || match?.class_name || `Class #${classId}`;
}

export function subjectLabel(subjectId, subjects = []) {
  const match = asArray(subjects).find(
    (item) => String(item.subject_id ?? item.id) === String(subjectId)
  );
  return match?.name || match?.subject_name || `Subject #${subjectId}`;
}

export function sameId(left, right) {
  return left != null && right != null && String(left) === String(right);
}
