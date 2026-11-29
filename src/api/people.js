import client from "./client";

export const listTeachers = () => client.get("/teachers").then((r) => r.data);
export const createTeacher = (data) => client.post("/teachers", data).then((r) => r.data);
export const updateTeacher = (id, data) => client.patch(`/teachers/${id}`, data).then((r) => r.data);
export const deleteTeacher = (id) => client.delete(`/teachers/${id}`);
export const teachingLoad = (id) => client.get(`/teachers/${id}/load`).then((r) => r.data);

// Teacher Portal responsibilities. The server derives the actor from the JWT,
// so the "me" route takes no teacher id and cannot be pointed at someone else.
export const myTeacherResponsibilities = () =>
  client.get("/teachers/me/responsibilities").then((r) => r.data);
export const teacherResponsibilities = (teacherId, academicYearId) =>
  client
    .get(`/teachers/${teacherId}/responsibilities`, {
      params: academicYearId ? { academic_year_id: academicYearId } : undefined,
    })
    .then((r) => r.data);
export const listClassTeacherAssignments = (params) =>
  client.get("/teacher-responsibilities/class", { params }).then((r) => r.data);
export const assignClassTeacher = (data) =>
  client.post("/teacher-responsibilities/class", data).then((r) => r.data);
export const deactivateClassTeacherAssignment = (assignmentId) =>
  client.patch(`/teacher-responsibilities/class/${assignmentId}`).then((r) => r.data);
export const grantTeacherPermission = (teacherId, permissionKey) =>
  client.put(`/teacher-permissions/${teacherId}/${permissionKey}`).then((r) => r.data);
export const revokeTeacherPermission = (teacherId, permissionKey) =>
  client.delete(`/teacher-permissions/${teacherId}/${permissionKey}`).then((r) => r.data);

export const listStaff = (search) => client.get("/staff", { params: { search } }).then((r) => r.data);
export const createStaff = (data) => client.post("/staff", data).then((r) => r.data);
export const updateStaff = (id, data) => client.patch(`/staff/${id}`, data).then((r) => r.data);
export const deleteStaff = (id) => client.delete(`/staff/${id}`);

export const listParents = () => client.get("/parents").then((r) => r.data);
export const createParent = (data) => client.post("/parents", data).then((r) => r.data);
export const childrenOfParent = (parentId) =>
  client.get(`/parents/${parentId}/children`).then((r) => r.data);
export const myChildren = () => client.get("/parents/me/children").then((r) => r.data);

// Paginated student list. Returns the `{ students, total, page, page_size }` envelope.
export const listStudentsPage = (params) =>
  client.get("/students", { params }).then((r) => r.data);

// Backwards-compatible helper: returns a flat array of every student matching the
// filters, walking the paginated endpoint when a school has more than one page.
export const listStudents = async (params = {}) => {
  const pageSize = 100;
  let page = 1;
  let students = [];
  let total = Infinity;
  while (students.length < total) {
    const data = await listStudentsPage({ ...params, page, page_size: pageSize });
    if (Array.isArray(data)) return data;
    const batch = data?.students || [];
    students = students.concat(batch);
    total = typeof data?.total === "number" ? data.total : students.length;
    if (!batch.length) break;
    page += 1;
    if (page > 1000) break; // defensive guard against a misbehaving server
  }
  return students;
};
export const getStudentsSummary = (params) => client.get("/students/summary", { params }).then((r) => r.data);

// Teacher-scoped directory. The server derives the teacher and school from the
// JWT; no teacher or school id is accepted from the browser.
export const teacherStudentsPage = (params) =>
  client.get("/teacher/me/students", { params }).then((r) => r.data);
export const teacherStudentDetail = (studentId, params) =>
  client.get(`/teacher/me/students/${studentId}`, { params }).then((r) => r.data);
export const createStudent = (data) => client.post("/students", data).then((r) => r.data);
export const updateStudent = (id, data) => client.patch(`/students/${id}`, data).then((r) => r.data);
export const deleteStudent = (id) => client.delete(`/students/${id}`);

// Promotion and carry-forward (Phase 5, marks_feature): preview proposes
// moves plus exceptions without writing; commit applies enrollment rows
// plus the class-cache update atomically under an idempotency key.
export const previewPromotion = (data) => client.post("/promotions/preview", data).then((r) => r.data);
export const previewPromotionWithKpis = (data) =>
  client.post("/promotions/preview-with-kpis", data).then((r) => r.data);
export const commitPromotion = (data) => client.post("/promotions/commit", data).then((r) => r.data);
export const promoteIndividual = (data) => client.post("/promotions/individual", data).then((r) => r.data);
export const listPromotionBatchesPaginated = (params) =>
  client.get("/promotions/batches", { params }).then((r) => r.data);
// Defaults for the promotion screen: the active year plus the next one. The
// next year is provisioned idempotently, hence POST.
export const promotionContext = () => client.post("/promotions/context").then((r) => r.data);
// Saved source→destination class mappings for a promotion cycle.
export const listClassMappings = (sourceYearId, targetYearId) =>
  client
    .get("/promotions/class-mappings", {
      params: { source_year_id: sourceYearId, target_year_id: targetYearId },
    })
    .then((r) => r.data);
export const upsertClassMapping = (data) =>
  client.post("/promotions/class-mappings", data).then((r) => r.data);
export const deleteClassMapping = (data) =>
  client.delete("/promotions/class-mappings", { params: data }).then((r) => r.data);
// `/promotions/batches` is served by the paginated route, so normalise the
// envelope here: array call sites get `items`, paged call sites keep `total`.
export const listPromotionBatches = () =>
  client.get("/promotions/batches").then((r) => {
    if (Array.isArray(r.data)) return r.data;
    return Array.isArray(r.data?.items) ? r.data.items : [];
  });
export const getPromotionBatch = (id) => client.get(`/promotions/batches/${id}`).then((r) => r.data);
export const getStudentEligibility = (data) =>
  client.post("/promotions/individual-eligibility", data).then((r) => r.data);

// Per-student subject enrollment (writes are admin-only server-side).
export const enrollStudentSubject = (studentId, data) =>
  client.post(`/students/${studentId}/subjects`, data).then((r) => r.data);
export const updateStudentSubject = (studentId, subjectId, data) =>
  client.patch(`/students/${studentId}/subjects/${subjectId}`, data).then((r) => r.data);
