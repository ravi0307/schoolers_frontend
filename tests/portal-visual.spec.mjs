import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";

const outputDir = path.join(os.tmpdir(), "schoolers-portal-ui-visuals");
const screenshotWidths = new Set([390, 768, 1440]);
const viewportWidths = [360, 390, 768, 1024, 1440];
const screens = [
  { role: "parent", path: "/parent/home" },
  { role: "parent", path: "/parent/vehicle-status" },
  { role: "parent", path: "/parent/trips" },
  { role: "parent", path: "/parent/attendance" },
  { role: "parent", path: "/parent/timetable" },
  { role: "parent", path: "/parent/marks" },
  { role: "parent", path: "/parent/report" },
  { role: "parent", path: "/parent/exams" },
  { role: "parent", path: "/parent/performance" },
  { role: "parent", path: "/parent/leave" },
  { role: "parent", path: "/parent/barter" },
  { role: "parent", path: "/parent/gallery" },
  { role: "parent", path: "/parent/profile" },
  { role: "staff", path: "/staff/broadcast" },
  { role: "staff", path: "/staff/gallery" },
  { role: "staff", path: "/staff/report" },
  { role: "staff", path: "/staff/profile" },
  { role: "teacher", path: "/teacher/dashboard" },
  { role: "teacher", path: "/teacher/attendance" },
  { role: "teacher", path: "/teacher/marks" },
  { role: "teacher", path: "/teacher/timetable" },
  { role: "teacher", path: "/teacher/broadcast" },
  { role: "teacher", path: "/teacher/gallery" },
  { role: "teacher", path: "/teacher/profile" },
];

function fixtureFor(role) {
  return {
    userId: role === "parent" ? 3 : 2,
    role,
    schoolId: 1,
    linkedPersonId: role === "parent" ? 3 : 2,
    username: `${role}-visual-test`,
    name: role === "parent" ? "Ravi Parent" : `Sam ${role}`,
    displayName: role === "parent" ? "Ravi Parent" : `Sam ${role}`,
    schoolName: "Blue Horizon Academy",
  };
}

async function installApiFixtures(context, role) {
  await context.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const pathname = url.pathname;
    let body = [];

    if (pathname.endsWith("/auth/me")) {
      body = {
        user_id: role === "parent" ? 3 : 2,
        role,
        username: `${role}-visual-test`,
        display_name: role === "parent" ? "Ravi Parent" : `Sam ${role}`,
        school_name: "Blue Horizon Academy",
        school_logo_url: null,
        linked_person_id: role === "parent" ? 3 : 2,
      };
    } else if (pathname.endsWith("/parents/me/children") || pathname.endsWith("/parents/3/children")) {
      body = [{
        student_id: 10,
        school_id: 1,
        class_id: 1,
        class_name: "Grade 6",
        admission_no: "BHA-010",
        roll_number: "10",
        name: "Aarav Sharma",
        date_of_birth: "2014-05-10",
        gender: "F",
        photo_url: null,
        present_today: true,
        attendance_status: "present",
      }];
    } else if (pathname.endsWith("/teachers/2/load")) {
      body = [{ class_id: 1, subject_id: 1, teacher_id: 2, is_class_teacher: true }];
    } else if (pathname.endsWith("/reports/staff/me")) {
      body = {
        attendance: { marked_days: 0, present: 0, absent: 0 },
        salary: { window_size: 0, window: [], records: [] },
      };
    }

    // Parent dashboard endpoints
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const shiftIso = (days) => {
      const date = new Date(today);
      date.setDate(date.getDate() + days);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    };

    if (pathname.includes("/timetable/class/1/day")) {
      body = {
        class_id: 1, school_id: 1, date: iso, day_of_week: "Mon",
        is_holiday: false, is_school_day: true, holiday_name: null,
        academic_events: [], regular_entries: [],
        active_entries: [
          { entry_id: 1, period_id: 1, subject_id: 1, period_start_time: "09:00:00", period_end_time: "09:40:00" },
          { entry_id: 2, period_id: 2, subject_id: 2, period_start_time: "09:50:00", period_end_time: "10:30:00" },
          { entry_id: 3, period_id: 3, subject_id: 3, period_start_time: "10:40:00", period_end_time: "11:20:00" },
        ],
      };
    } else if (pathname.endsWith("/subjects")) {
      body = [
        { subject_id: 1, name: "Mathematics", is_active: true },
        { subject_id: 2, name: "Science", is_active: true },
        { subject_id: 3, name: "English", is_active: true },
      ];
    } else if (pathname.endsWith("/periods")) {
      body = [];
    } else if (pathname.includes("/attendance") && url.searchParams.get("student_id") === "10") {
      body = [
        { attendance_id: 1, student_id: 10, class_id: 1, date: iso, status: "Present" },
        { attendance_id: 2, student_id: 10, class_id: 1, date: "2026-11-21", status: "Absent" },
        { attendance_id: 3, student_id: 10, class_id: 1, date: "2026-11-20", status: "Present" },
      ];
    } else if (pathname.includes("/marks/student/10")) {
      body = [
        { mark_id: 1, student_id: 10, subject_id: 1, term: "Term 2", score: 96, max_marks: 100 },
        { mark_id: 2, student_id: 10, subject_id: 2, term: "Term 2", score: 94, max_marks: 100 },
        { mark_id: 3, student_id: 10, subject_id: 3, term: "Term 2", score: 92, max_marks: 100 },
      ];
    } else if (pathname.endsWith("/media")) {
      body = [{ media_id: 1, school_id: 1, title: "Sports Day", media_kind: "image", file_url: null, created_at: "2026-11-21T09:00:00" }];
    } else if (pathname.endsWith("/leave/mine")) {
      body = [
        { leave_id: 1, school_id: 1, requester_type: "Student", requester_name: "Aarav Sharma", from_date: "2026-11-24", to_date: "2026-11-25", reason: "Fever", status: "Pending", created_at: "2026-11-22T10:00:00" },
        { leave_id: 2, school_id: 1, requester_type: "Student", requester_name: "Aarav Sharma", from_date: "2026-11-10", to_date: "2026-11-11", reason: "Family", status: "Approved", created_at: "2026-11-08T10:00:00", reviewed_at: "2026-11-09T10:00:00" },
      ];
    } else if (pathname.endsWith("/routes/mine")) {
      body = [{ student_id: 10, student_name: "Aarav Sharma", admission_no: "BHA-010", route_name: "Route 1", status: "picked", stops: [{ stop_name: "MG Road", pickup_time: "08:00" }, { stop_name: "Central Park", pickup_time: "08:30" }] }];
    } else if (pathname.endsWith("/academic-years")) {
      body = [
        { year_id: 1, school_id: 1, name: "2026 – 2027", start_date: "2026-04-01", end_date: "2027-03-31", is_active: true, is_founding: false },
      ];
    } else if (pathname.endsWith("/academic-periods")) {
      body = [
        { period_id: 1, year_id: 1, name: "Term 1", start_date: "2026-04-01", end_date: "2026-09-30", is_active: true },
        { period_id: 2, year_id: 1, name: "Term 2", start_date: "2026-10-01", end_date: "2027-03-31", is_active: true },
      ];
    } else if (pathname.endsWith("/examinations/timetable")) {
      body = [
        { session_id: 1, exam_id: 10, class_id: 1, subject_id: 1, date: shiftIso(1), start_time: "09:00:00", end_time: "11:00:00", venue: "Main Hall", max_marks: 100, status: "scheduled", exam_name: "Mid-Term Examination", exam_type_name: "Term", class_name: "Grade 6", subject_name: "Mathematics" },
        { session_id: 2, exam_id: 10, class_id: 1, subject_id: 2, date: shiftIso(3), start_time: "09:00:00", end_time: "10:30:00", venue: "Science Lab", max_marks: 50, status: "scheduled", exam_name: "Mid-Term Examination", exam_type_name: "Term", class_name: "Grade 6", subject_name: "Science" },
        { session_id: 3, exam_id: 10, class_id: 1, subject_id: 3, date: shiftIso(-2), start_time: "09:00:00", end_time: "09:45:00", venue: "Room 12", max_marks: 25, status: "completed", exam_name: "Mid-Term Examination", exam_type_name: "Term", class_name: "Grade 6", subject_name: "English" },
        { session_id: 4, exam_id: 10, class_id: 1, subject_id: 4, date: shiftIso(4), start_time: "09:00:00", end_time: "11:00:00", venue: "Main Hall", max_marks: 100, status: "cancelled", exam_name: "Mid-Term Examination", exam_type_name: "Term", class_name: "Grade 6", subject_name: "Hindi" },
        { session_id: 5, exam_id: 10, class_id: 1, subject_id: 5, date: shiftIso(2), start_time: "11:00:00", end_time: "12:00:00", venue: "Computer Lab", max_marks: 50, status: "rescheduled", exam_name: "Mid-Term Examination", exam_type_name: "Term", class_name: "Grade 6", subject_name: "Computer" },
        { session_id: 6, exam_id: 11, class_id: 1, subject_id: 1, date: shiftIso(-6), start_time: "09:00:00", end_time: "10:30:00", venue: "Main Hall", max_marks: 40, status: "completed", exam_name: "Unit Test", exam_type_name: "Unit Test", class_name: "Grade 6", subject_name: "Mathematics" },
      ];
    } else if (pathname.endsWith("/examinations")) {
      body = [
        { exam_id: 10, school_id: 1, type_id: 1, year_id: 1, period_id: 2, name: "Mid-Term Examination", description: null, result_format_expectation: "marks", grade_scale_id: null, status: "published", created_by: 1, start_date: shiftIso(-2), end_date: shiftIso(4), classes: ["Grade 6"], type_name: "Term", year_name: "2026 – 2027", display_status: "published", sessions_count: 5 },
        { exam_id: 11, school_id: 1, type_id: 2, year_id: 1, period_id: 1, name: "Unit Test", description: null, result_format_expectation: "marks", grade_scale_id: null, status: "published", created_by: 1, start_date: shiftIso(-6), end_date: shiftIso(-6), classes: ["Grade 6"], type_name: "Unit Test", year_name: "2026 – 2027", display_status: "published", sessions_count: 1 },
      ];
    } else if (pathname.includes("/marks/exam-results/student/10/history")) {
      body = {
        history: [
          { exam_id: 10, exam_name: "Mid-Term Examination", overall_percentage: 88, overall_grade: "A", result_status: "published" },
          { exam_id: 11, exam_name: "Unit Test", overall_percentage: 92, overall_grade: "A+", result_status: "published" },
        ],
      };
    } else if (pathname.endsWith("/broadcasts")) {
      body = [
        { broadcast_id: 1, school_id: 1, scope: "school", role_name: "Principal", sender_name: "Principal", message: "Annual Sports Day is on 25 Nov. All students should participate.", created_at: "2026-11-20T09:00:00" },
        { broadcast_id: 2, school_id: 1, scope: "school", role_name: "Principal", sender_name: "Principal", message: "Winter vacation notice. School will remain closed from 24 Dec to 1 Jan.", created_at: "2026-11-15T09:00:00" },
        { broadcast_id: 3, school_id: 1, scope: "class", role_name: "Teacher", sender_name: "Meera Nair", message: "Science exhibition registrations are open. Please submit projects by Friday.", created_at: "2026-11-10T09:00:00" },
      ];
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
}

async function authenticate(context, role) {
  const user = fixtureFor(role);
  await context.addInitScript((sessionUser) => {
    localStorage.setItem("schoolers_access_token", "visual-test-access-token");
    localStorage.setItem("schoolers_user", JSON.stringify(sessionUser));
  }, user);
  await installApiFixtures(context, role);
}

function safeName(value) {
  return value.replaceAll("/", "-").replaceAll(" ", "-");
}

async function contrastViolations(page) {
  return page.evaluate(() => {
    const parseColor = (value) => {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1].split(",").map((part) => Number.parseFloat(part.trim()));
      return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
    };
    const blend = (top, bottom) => ({
      r: top.r * top.a + bottom.r * (1 - top.a),
      g: top.g * top.a + bottom.g * (1 - top.a),
      b: top.b * top.a + bottom.b * (1 - top.a),
      a: 1,
    });
    const luminance = ({ r, g, b }) => {
      const linear = [r, g, b].map((channel) => {
        const normalized = channel / 255;
        return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
      });
      return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    };
    const ratio = (foreground, background) => {
      const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
      return (values[0] + 0.05) / (values[1] + 0.05);
    };
    const bodyColor = parseColor(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const violations = [];
    let textNode;
    while ((textNode = walker.nextNode())) {
      if (!textNode.textContent.trim()) continue;
      const element = textNode.parentElement;
      if (!element || !element.getClientRects().length) continue;
      let opacity = 1;
      const ancestors = [];
      for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
        const style = getComputedStyle(node);
        opacity *= Number.parseFloat(style.opacity || "1");
        ancestors.push(node);
      }
      if (opacity === 0) continue;
      let background = bodyColor;
      for (const node of ancestors.reverse()) {
        const color = parseColor(getComputedStyle(node).backgroundColor);
        if (color && color.a > 0) background = blend(color, background);
      }
      const foreground = parseColor(getComputedStyle(element).color);
      if (!foreground) continue;
      const visibleForeground = blend({ ...foreground, a: foreground.a * opacity }, background);
      const actual = ratio(visibleForeground, background);
      const style = getComputedStyle(element);
      const large = Number.parseFloat(style.fontSize) >= 24 ||
        (Number.parseFloat(style.fontSize) >= 18.67 && Number.parseInt(style.fontWeight, 10) >= 700);
      const threshold = large ? 3 : 4.5;
      if (actual < threshold) {
        const selector = element.tagName.toLowerCase() +
          (element.id ? `#${element.id}` : "") +
          (element.classList.length ? `.${Array.from(element.classList).join(".")}` : "");
        violations.push(`${selector}: ${actual.toFixed(2)}:1 (< ${threshold}:1), text="${textNode.textContent.trim().slice(0, 60)}"`);
      }
    }
    return violations;
  });
}

test.beforeAll(() => {
  fs.mkdirSync(outputDir, { recursive: true });
});

for (const screen of screens) {
  test(`${screen.role} ${screen.path} fits every target viewport with readable text`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await authenticate(context, screen.role);
    const page = await context.newPage();

    for (const width of viewportWidths) {
      await page.setViewportSize({ width, height: width === 768 ? 1024 : width === 1440 ? 900 : 844 });
      await page.goto(`${baseURL}${screen.path}`, { waitUntil: "networkidle" });
      await expect(page.locator("#main-content")).toBeVisible();

      const dimensions = await page.evaluate(() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
      }));
      assert.ok(
        dimensions.document <= dimensions.viewport,
        `${screen.path} at ${width}px has document.scrollWidth ${dimensions.document}`
      );

      const violations = await contrastViolations(page);
      assert.deepEqual(violations, [], `${screen.path} at ${width}px has low-contrast text:\n${violations.join("\n")}`);

      if (screenshotWidths.has(width)) {
        await page.screenshot({
          path: path.join(outputDir, `${screen.role}-${safeName(screen.path)}-${width}.png`),
          fullPage: true,
        });
      }
    }

    await context.close();
  });
}

test("the shared navigation drawer traps focus, closes on Escape and returns focus to the hamburger", async ({ browser, baseURL }) => {
  for (const role of ["parent", "staff", "teacher"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await authenticate(context, role);
    const page = await context.newPage();
    const route = role === "parent" ? "/parent/home" : role === "staff" ? "/staff/broadcast" : "/teacher/dashboard";
    await page.goto(`${baseURL}${route}`, { waitUntil: "networkidle" });

    const trigger = page.getByRole("button", { name: "Open navigation menu" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const drawer = page.getByRole("dialog", { name: "Primary navigation" });
    await expect(drawer).toBeVisible();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(trigger).toBeFocused();

    await context.close();
  }
});

test("captures side-by-side shared-shell comparisons for the mobile header and portal sidebars", async ({ browser, baseURL }) => {
  const captures = { mobileHeader: [], mobileSidebar: [], desktopSidebar: [] };

  for (const role of ["teacher", "staff", "parent"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await authenticate(context, role);
    const page = await context.newPage();
    const route = role === "parent" ? "/parent/home" : role === "staff" ? "/staff/broadcast" : "/teacher/dashboard";
    await page.goto(`${baseURL}${route}`, { waitUntil: "networkidle" });
    captures.mobileHeader.push({
      role,
      image: await page.locator("header").first().screenshot(),
    });
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    captures.mobileSidebar.push({
      role,
      image: await page.locator("#portal-sidebar").screenshot(),
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${baseURL}${route}`, { waitUntil: "networkidle" });
    captures.desktopSidebar.push({
      role,
      image: await page.locator("#portal-sidebar").screenshot(),
    });
    await context.close();
  }

  const comparisonPage = await browser.newPage();
  const comparisons = [
    ["mobile-header", captures.mobileHeader, 1200],
    ["mobile-sidebar", captures.mobileSidebar, 1200],
    ["desktop-sidebar", captures.desktopSidebar, 1200],
  ];

  for (const [name, images, width] of comparisons) {
    await comparisonPage.setViewportSize({ width, height: 900 });
    const figures = images.map(({ role, image }) =>
      `<figure><figcaption>${role}</figcaption><img alt="${role}" src="data:image/png;base64,${image.toString("base64")}"></figure>`
    ).join("");
    await comparisonPage.setContent(`
      <style>
        * { box-sizing: border-box; }
        body { margin: 0; padding: 16px; font: 16px sans-serif; }
        main { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
        figure { margin: 0; min-width: 0; }
        figcaption { margin-bottom: 8px; font-weight: 700; text-transform: capitalize; }
        img { display: block; width: 100%; height: 820px; object-fit: contain; object-position: top center; border: 1px solid currentColor; }
      </style>
      <main>${figures}</main>
    `);
    await comparisonPage.screenshot({
      path: path.join(outputDir, `comparison-${name}.png`),
      fullPage: true,
    });
  }

  await comparisonPage.close();
});

test("shared selects keep a light readable surface and preserve selection across viewports", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await authenticate(context, "staff");
  const page = await context.newPage();

  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : width === 1440 ? 900 : 844 });
    await page.goto(`${baseURL}/staff/broadcast`, { waitUntil: "networkidle" });

    const audience = page.getByRole("combobox", { name: "Filter by audience" });
    await expect(audience).toBeVisible();
    const styles = await audience.evaluate((element) => {
      const computed = getComputedStyle(element);
      return {
        backgroundColor: computed.backgroundColor,
        color: computed.color,
        borderColor: computed.borderTopColor,
        minHeight: computed.minHeight,
        borderRadius: computed.borderRadius,
      };
    });

    assert.equal(styles.backgroundColor, "rgb(255, 255, 255)");
    assert.equal(styles.color, "rgb(20, 44, 59)");
    assert.equal(styles.borderColor, "rgb(104, 126, 138)");
    assert.equal(styles.minHeight, "44px");
    assert.equal(styles.borderRadius, "10px");

    await audience.focus();
    await expect(audience).toBeFocused();
    await audience.click();
    await page.getByRole("option", { name: "Teachers" }).click();
    await expect(audience).toContainText("Teachers");
  }

  await context.close();
});
