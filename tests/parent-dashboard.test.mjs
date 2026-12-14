import assert from "node:assert/strict";
import test from "node:test";
import {
  academicPerformance,
  announcementView,
  attendanceOverview,
  derivedNotifications,
  entryTimeRange,
  formatDashboardDate,
  formatRelativeTime,
  greetingFor,
  leaveOverview,
  localDateKey,
  nextClass,
  pickdropStopText,
  todaySchedule,
  transportStatus,
} from "../src/utils/parentDashboard.js";

const at = (hour, minute = 0, day = 23) => new Date(2026, 10, day, hour, minute);

test("dashboard greeting and date label follow the parent's local clock", () => {
  assert.equal(greetingFor(at(8)), "Good morning");
  assert.equal(greetingFor(at(14)), "Good afternoon");
  assert.equal(greetingFor(at(20)), "Good evening");
  assert.equal(localDateKey(at(23)), "2026-11-23");
  assert.equal(formatDashboardDate(at(10)), "Mon, 23 Nov 2026");
});

test("relative stamps stay readable for minutes, hours and days", () => {
  assert.equal(formatRelativeTime(at(11, 59), at(12)), "1 minute ago");
  assert.equal(formatRelativeTime(at(10), at(12)), "2 hours ago");
  assert.equal(formatRelativeTime(new Date(2026, 10, 22, 12), at(12)), "1 day ago");
  assert.equal(formatRelativeTime(new Date(2026, 10, 21, 12), at(12)), "2 days ago");
});

test("period times fall back from entry columns to the shared period row", () => {
  assert.deepEqual(
    entryTimeRange(
      { period_start_time: "09:00:00", period_end_time: "09:40:00" },
      new Map()
    ),
    { start: "09:00", end: "09:40" }
  );
  assert.deepEqual(
    entryTimeRange(
      { period_id: 3 },
      new Map([["3", { period_time: "09:00 - 09:40" }]])
    ),
    { start: "09:00", end: "09:40" }
  );
  assert.deepEqual(entryTimeRange({ period_id: 9 }, new Map()), { start: "", end: "" });
});

test("today's schedule is ordered by start time and names every subject", () => {
  const names = new Map([["1", "Mathematics"], ["2", "Science"]]);
  const day = {
    active_entries: [
      { entry_id: 2, subject_id: 2, period_start_time: "10:00:00", period_end_time: "10:40:00" },
      { entry_id: 1, subject_id: 1, period_start_time: "09:00:00", period_end_time: "09:40:00" },
    ],
  };
  const schedule = todaySchedule(day, names, new Map());
  assert.deepEqual(
    schedule.map((row) => [row.number, row.subject, row.timeLabel]),
    [
      [1, "Mathematics", "09:00 – 09:40"],
      [2, "Science", "10:00 – 10:40"],
    ]
  );
  assert.equal(nextClass(schedule, at(9, 10)).subject, "Mathematics");
  assert.equal(nextClass(schedule, at(11)), null);
});

test("attendance overview separates the running total from today's status", () => {
  const rows = [
    { attendance_id: 1, date: "2026-11-21", status: "Absent" },
    { attendance_id: 2, date: "2026-11-22", status: "Present" },
    { attendance_id: 3, date: "2026-11-23", status: "Present" },
  ];
  const summary = attendanceOverview(rows, { attendance_status: "present" }, at(12));
  assert.equal(summary.present, 2);
  assert.equal(summary.absent, 1);
  assert.equal(summary.total, 3);
  assert.equal(summary.percent, 67);
  assert.equal(summary.today, "Present");

  // Before today's register is loaded the child record's server status wins.
  assert.equal(attendanceOverview(rows.slice(0, 2), { attendance_status: "absent" }, at(12)).today, "Absent");
});

test("academic performance averages the latest term per subject only", () => {
  const names = new Map([["1", "Mathematics"], ["2", "Science"], ["3", "English"]]);
  const marks = [
    { subject_id: 1, term: "Term 1", score: 80, max_marks: 100 },
    { subject_id: 2, term: "Term 1", score: 90, max_marks: 100 },
    { subject_id: 1, term: "Term 2", score: 75, max_marks: 100 },
    { subject_id: 2, term: "Term 2", score: 95, max_marks: 100 },
    { subject_id: 3, term: "Term 2", score: null, max_marks: 100 },
  ];
  const result = academicPerformance(marks, names);
  assert.equal(result.term, "Term 2");
  assert.equal(result.scored, 2);
  assert.equal(result.overall, 85);
  assert.deepEqual(result.subjects, [
    { name: "Science", percent: 95 },
    { name: "Mathematics", percent: 75 },
  ]);
  assert.equal(academicPerformance([], names).overall, null);
});

test("leave overview keeps only the selected child and counts pending requests", () => {
  const leaves = [
    { leave_id: 1, requester_name: "Priya", status: "Pending", from_date: "2026-11-24", to_date: "2026-11-25" },
    { leave_id: 2, requester_name: "Priya", status: "Approved", from_date: "2026-11-10", to_date: "2026-11-11" },
    { leave_id: 3, requester_name: "Rohan", status: "Pending", from_date: "2026-11-24", to_date: "2026-11-24" },
  ];
  const summary = leaveOverview(leaves, "Priya");
  assert.equal(summary.total, 2);
  assert.equal(summary.pendingCount, 1);
  assert.equal(summary.pending[0].leave_id, 1);
});

test("announcement view derives a headline, body and audience from the message", () => {
  const view = announcementView({
    broadcast_id: 7,
    scope: "school",
    sender_name: "Principal",
    message: "Annual Sports Day is on 25 Nov. All students should report by 08:00.",
    created_at: "2026-11-20T10:00:00",
  });
  assert.equal(view.title, "Annual Sports Day is on 25 Nov.");
  assert.equal(view.body, "All students should report by 08:00.");
  assert.equal(view.category, "School-wide");
  assert.equal(view.tone, "info");
  assert.equal(view.dateLabel, "20 Nov");
});

test("notifications combine real leave decisions, absences and gallery uploads", () => {
  const events = derivedNotifications({
    leaves: [
      {
        leave_id: 1,
        requester_name: "Priya",
        status: "Approved",
        from_date: "2026-11-10",
        to_date: "2026-11-11",
        reviewed_at: "2026-11-23T10:00:00",
      },
      { leave_id: 2, requester_name: "Priya", status: "Pending", from_date: "2026-11-24", to_date: "2026-11-24" },
    ],
    attendance: [{ attendance_id: 5, date: "2026-11-21", status: "Absent" }],
    gallery: [{ media_id: 9, title: "Sports Day", created_at: "2026-11-20T09:00:00" }],
    childName: "Priya",
    now: at(12),
  });
  assert.deepEqual(
    events.map((event) => event.title),
    [
      "Leave request approved",
      "Attendance marked absent on 21 Nov",
      "New photos uploaded in Gallery",
    ]
  );
  assert.equal(events[0].timeLabel, "2 hours ago");
  assert.equal(events[0].to, "/parent/leave");
  assert.equal(events[1].to, "/parent/attendance");
  assert.equal(events[2].to, "/parent/gallery");
});

test("pick & drop text names the next stop and its time", () => {
  const row = {
    stops: [
      { stop_name: "MG Road", pickup_time: "08:00" },
      { stop_name: "Central Park", pickup_time: "08:30" },
    ],
  };
  assert.equal(pickdropStopText(row, at(8, 15)), "Central Park · next 08:30");
  assert.equal(pickdropStopText(row, at(9)), "Central Park · last pickup 08:30");
  assert.equal(pickdropStopText({ stops: [] }), "");
});

test("transport status maps every persisted state to a label and tone", () => {
  assert.deepEqual(transportStatus({ status: "pending" }), { label: "Pickup pending", tone: "warn" });
  assert.deepEqual(transportStatus({ status: "picked" }), { label: "On board", tone: "ok" });
  assert.deepEqual(transportStatus({ status: "not_assigned" }), { label: "No route assigned", tone: "mute" });
  assert.deepEqual(transportStatus(null), { label: "Not linked", tone: "mute" });
});
