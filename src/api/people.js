import client from "./client";

export const listTeachers = () => client.get("/teachers").then((r) => r.data);
export const createTeacher = (data) => client.post("/teachers", data).then((r) => r.data);
export const updateTeacher = (id, data) => client.patch(`/teachers/${id}`, data).then((r) => r.data);
export const deleteTeacher = (id) => client.delete(`/teachers/${id}`);
export const teachingLoad = (id) => client.get(`/teachers/${id}/load`).then((r) => r.data);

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
export const createStudent = (data) => client.post("/students", data).then((r) => r.data);
export const updateStudent = (id, data) => client.patch(`/students/${id}`, data).then((r) => r.data);
export const deleteStudent = (id) => client.delete(`/students/${id}`);

// Promotion and carry-forward (Phase 5, marks_feature): preview proposes
// moves plus exceptions without writing; commit applies enrollment rows
// plus the class-cache update atomically under an idempotency key.
export const previewPromotion = (data) => client.post("/promotions/preview", data).then((r) => r.data);
export const commitPromotion = (data) => client.post("/promotions/commit", data).then((r) => r.data);
export const listPromotionBatches = () => client.get("/promotions/batches").then((r) => r.data);
export const getPromotionBatch = (id) => client.get(`/promotions/batches/${id}`).then((r) => r.data);

// Per-student subject enrollment (writes are admin-only server-side).
export const enrollStudentSubject = (studentId, data) =>
  client.post(`/students/${studentId}/subjects`, data).then((r) => r.data);
export const updateStudentSubject = (studentId, subjectId, data) =>
  client.patch(`/students/${studentId}/subjects/${subjectId}`, data).then((r) => r.data);
