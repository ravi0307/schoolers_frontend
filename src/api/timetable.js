import client from "./client";

export const classTimetable = (classId) => client.get(`/timetable/class/${classId}`).then((r) => r.data);
/**
 * The signed-in teacher's own slots for one calendar week.
 * The staff id comes from the token; no class or teacher id is accepted here.
 */
export const teacherWeek = (weekStart) =>
  client.get("/timetable/teacher/me/week", { params: weekStart ? { week_start: weekStart } : {} }).then((r) => r.data);
/**
 * The signed-in teacher's effective schedule for one calendar date.
 * The server omits entries paused by a holiday unless they are overrides.
 */
export const teacherDay = (day) => client.get("/timetable/teacher/me/day", { params: { day } }).then((r) => r.data);
/**
 * The class timetable for one calendar week, with holiday flags resolved.
 * Omit `weekStart` to let the server pick the current week.
 */
export const classTimetableWeek = (classId, weekStart) =>
  client
    .get(`/timetable/class/${classId}/week`, { params: weekStart ? { week_start: weekStart } : {} })
    .then((r) => r.data);
/**
 * The effective schedule for one date. Closures empty `active_entries` while
 * keeping `regular_entries`, and academic events are reported separately.
 */
export const classTimetableDay = (classId, day) =>
  client
    .get(`/timetable/class/${classId}/day`, { params: { day } })
    .then((r) => r.data);
export const createWeekPeriod = (classId, data) =>
  client.post(`/timetable/class/${classId}/period`, data).then((r) => r.data);
/** Remove every entry for one class while keeping the shared period rows. */
export const clearClassSchedule = (classId) =>
  client.delete(`/timetable/class/${classId}/schedule`).then((r) => r.data);
/** Copy a source class's weekly template onto this class, skipping filled slots. */
export const copyClassSchedule = (classId, sourceClassId) =>
  client
    .post(`/timetable/class/${classId}/copy-from/${sourceClassId}`)
    .then((r) => r.data);
export const updateEntry = (entryId, data) =>
  client.patch(`/timetable/entry/${entryId}`, data).then((r) => r.data);
export const clearOverride = (entryId) =>
  client.patch(`/timetable/entry/${entryId}/clear-override`).then((r) => r.data);
export const deleteEntry = (entryId) =>
  client.delete(`/timetable/entry/${entryId}`).then((r) => r.data);
