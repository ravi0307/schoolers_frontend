import { expect, test } from "@playwright/test";

/**
 * Behavioural coverage for /admin/attendance.
 *
 * The failed-photo reset effect must stay stable while the attendance range is
 * missing or failed; otherwise every render resets failedPhotos and schedules
 * another render forever. React's devtools commit hook lets us observe that
 * the page stops committing instead of trying to measure CPU usage.
 */

const ADMIN_USER = {
  userId: 1,
  role: "admin",
  schoolId: 1,
  username: "blue.horizon",
  displayName: "Blue Horizon Admin",
  name: "Blue Horizon Admin",
  schoolName: "Blue Horizon Academy",
};

const FEATURES = {
  examinations_enabled: true,
  route_enabled: true,
  website_enabled: true,
  fees_enabled: true,
  salary_enabled: true,
  library_enabled: true,
};

async function preparePage(page, { classes, range }) {
  await page.addInitScript((user) => {
    localStorage.setItem("schoolers_access_token", "attendance-browser-token");
    localStorage.setItem("schoolers_user", JSON.stringify(user));

    window.__reactCommitCount = 0;
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      renderers: new Map(),
      inject() {
        return 1;
      },
      onCommitFiberRoot() {
        window.__reactCommitCount += 1;
      },
      onCommitFiberUnmount() {},
      onPostCommitFiberRoot() {},
    };
  }, ADMIN_USER);

  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const pathname = url.pathname;

    if (pathname.endsWith("/auth/me")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          user_id: 1,
          role: "admin",
          username: "blue.horizon",
          display_name: "Blue Horizon Admin",
          school_name: "Blue Horizon Academy",
          school_logo_url: null,
          linked_person_id: null,
          features: FEATURES,
        }),
      });
    }
    if (pathname.endsWith("/schools/1/features")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(FEATURES),
      });
    }
    if (pathname.endsWith("/classes")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(classes),
      });
    }
    if (/\/attendance\/classes\/\d+\/range$/.test(pathname)) {
      return range(route);
    }
    if (pathname.endsWith("/attendance/corrections")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "[]",
      });
    }
    if (pathname.includes("/media/")) {
      return route.fulfill({ status: 404, contentType: "text/plain", body: "missing" });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "{}",
    });
  });
}

async function expectStableCommits(page) {
  await expect(page.getByRole("heading", { name: "Attendance & Corrections", level: 1 })).toBeVisible();
  await page.waitForTimeout(250);
  const before = await page.evaluate(() => window.__reactCommitCount);
  expect(before).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => window.__reactCommitCount);
  expect(after).toBe(before);
}

test("admin attendance does not loop when there is no range data", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await preparePage(page, {
    classes: [],
    range: (route) => route.fulfill({ status: 200, contentType: "application/json", body: "null" }),
  });
  await page.goto("/admin/attendance", { waitUntil: "networkidle" });

  await expect(page.getByText("No classes yet")).toBeVisible();
  await expectStableCommits(page);
  expect(pageErrors).toEqual([]);
});

test("admin attendance does not loop when the range request fails", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await preparePage(page, {
    classes: [{ class_id: 1, name: "Grade 6", is_active: true }],
    range: (route) => route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Attendance range unavailable" }),
    }),
  });
  await page.goto("/admin/attendance", { waitUntil: "networkidle" });

  await expect(page.getByRole("alert").filter({ hasText: "Attendance range unavailable" })).toBeVisible();
  await expect(page.getByText("No attendance records yet")).toBeVisible();
  await expectStableCommits(page);
  expect(pageErrors).toEqual([]);
});

test("admin attendance avatar falls back to the student initial when the photo fails", async ({ page }) => {
  await preparePage(page, {
    classes: [{ class_id: 1, name: "Grade 6", is_active: true }],
    range: (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        class_id: 1,
        present: 1,
        absent: 0,
        marked_days: 1,
        students: [{
          student_id: 10,
          student_name: "Aarav Sharma",
          admission_no: "BHA-010",
          roll_number: "10",
          photo_url: "/uploads/missing-aarav.jpg",
          present: 1,
          absent: 0,
          unmarked_days: 0,
          percentage: 100,
        }],
      }),
    }),
  });
  await page.goto("/admin/attendance", { waitUntil: "networkidle" });

  const row = page.getByRole("row").filter({ hasText: "Aarav Sharma" });
  await expect(row).toBeVisible();
  await expect(row.locator("img")).toHaveCount(0);
  await expect(row.locator('[class*="face"]')).toHaveText("A");
});
