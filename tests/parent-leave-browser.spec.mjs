import { expect, test } from "@playwright/test";

const PARENT = {
  userId: 3,
  linkedPersonId: 3,
  role: "parent",
  username: "demo.guardian",
  displayName: "Demo Guardian",
  name: "Demo Guardian",
  schoolId: 1,
};

const CHILD = {
  student_id: 10,
  name: "Aarav Sharma",
  class_id: 1,
  class_name: "Grade 6",
  admission_no: "BHA-010",
};

const today = new Date();
const targetDate = new Date(today.getFullYear(), today.getMonth(), 16);
const targetIso = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, "0")}-16`;
const targetLabel = targetDate.toLocaleDateString("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function leave(overrides = {}) {
  return {
    leave_id: 1,
    school_id: 1,
    requester_type: "Student",
    requester_name: CHILD.name,
    student_id: CHILD.student_id,
    from_date: targetIso,
    to_date: targetIso,
    leave_type: "Sick Leave",
    reason: "Fever",
    status: "Rejected",
    created_at: "2026-11-14T10:00:00",
    ...overrides,
  };
}

async function installApiFixtures(page, overrides = {}) {
  await page.addInitScript((user) => {
    localStorage.setItem("schoolers_access_token", "leave-browser-token");
    localStorage.setItem("schoolers_refresh_token", "leave-browser-refresh");
    localStorage.setItem("schoolers_user", JSON.stringify(user));
  }, PARENT);

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const respond = (body, status = 200) => route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body),
    });

    if (path.endsWith("/auth/me")) {
      return respond({
        user_id: PARENT.userId,
        role: "parent",
        username: PARENT.username,
        display_name: PARENT.displayName,
        email: "parent@example.test",
        school_name: "Test School",
        school_logo_url: null,
        linked_person_id: PARENT.linkedPersonId,
      });
    }
    if (path.endsWith("/parents/me/children") || path.endsWith(`/parents/${PARENT.userId}/children`)) {
      return respond(overrides.kids || [CHILD, { ...CHILD, student_id: 11, name: "Neha Sharma" }]);
    }
    if (path.endsWith("/leave/mine")) return respond(overrides.leaves || [leave()]);
    if (path.endsWith("/academic-years")) return respond([]);
    if (path.endsWith("/holidays")) return respond(overrides.holidays || []);
    if (path.includes("/notifications")) {
      return respond({ items: [], total: 0, page: 1, total_pages: 1 });
    }
    return respond({});
  });
}

test("a rejected leave on a school holiday keeps both calendar markers", async ({ page }) => {
  await installApiFixtures(page, {
    leaves: [leave()],
    holidays: [{ holiday_date: targetIso, title: "School holiday" }],
  });

  await page.goto("/parent/leave");
  const cell = page.locator(`td[aria-label^="${targetLabel}"]`);
  await expect(cell).toHaveAttribute("aria-label", /Rejected leave/);
  await expect(cell).toHaveAttribute("aria-label", /school holiday/);
  await expect(cell.locator('[class*="calendarLeaveRejected"]')).toHaveCount(1);
  await expect(cell.locator('[class*="calendarHolidayMark"]')).toHaveCount(1);
});

test("cancelled leave does not describe an active review in the timeline", async ({ page }) => {
  await installApiFixtures(page, {
    leaves: [
      leave({ leave_id: 1, leave_type: "Casual Leave", status: "Cancelled" }),
      leave({ leave_id: 2, from_date: targetIso, to_date: targetIso, status: "Pending" }),
    ],
  });

  await page.goto("/parent/leave");
  await page.getByRole("button", { name: "View details for LV-0001" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Request Cancelled")).toBeVisible();
  await expect(dialog.getByText("Request no longer active")).toBeVisible();
  await expect(dialog.getByText("No decision needed")).toBeVisible();
  await expect(dialog.getByText("Request closed by cancellation")).toBeVisible();
  await expect(dialog.getByText("Under Review")).toHaveCount(0);
  await expect(dialog.getByText("Awaiting school admin")).toHaveCount(0);
  await expect(dialog.getByText("Awaiting decision")).toHaveCount(0);

  await dialog.getByRole("button", { name: "Close leave drawer" }).click();
  await page.getByRole("button", { name: "View details for LV-0002" }).click();
  await expect(dialog.getByText("Under Review")).toBeVisible();
  await expect(dialog.getByText("Awaiting decision")).toBeVisible();
});

test("an inherited leave-type name falls back to the neutral icon", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await installApiFixtures(page, {
    leaves: [leave({ status: "Pending", leave_type: "constructor" })],
  });

  await page.goto("/parent/leave");
  await expect(page.getByRole("heading", { level: 1, name: "Leave Management" })).toBeVisible();
  await expect(page.getByRole("button", { name: "View details for LV-0001" })).toBeVisible();
  await expect(page.locator('[class*="typeOther"]').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("clicking the student chevron reaches the native select", async ({ page }) => {
  await installApiFixtures(page);
  await page.goto("/parent/leave");
  await page.getByRole("button", { name: "Apply for Leave" }).first().click();

  const select = page.locator("#parent-leave-student");
  const chevron = page.locator('[class*="studentChevron"]');
  await expect(select).toBeVisible();
  const selectBox = await select.boundingBox();
  const chevronBox = await chevron.boundingBox();
  expect(selectBox).not.toBeNull();
  expect(chevronBox).not.toBeNull();

  const chevronCenterX = chevronBox.x + chevronBox.width / 2;
  expect(chevronCenterX).toBeGreaterThan(selectBox.x);
  expect(chevronCenterX).toBeLessThan(selectBox.x + selectBox.width);
  await page.mouse.click(chevronCenterX, chevronBox.y + chevronBox.height / 2);
  await expect(select).toBeFocused();
});

test("leave renders at desktop and mobile widths without JS errors", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("favicon")) {
      errors.push(message.text());
    }
  });
  await installApiFixtures(page);

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/parent/leave");
    await expect(page.getByRole("heading", { level: 1, name: "Leave Management" })).toBeVisible();
  }

  expect(errors).toEqual([]);
});
