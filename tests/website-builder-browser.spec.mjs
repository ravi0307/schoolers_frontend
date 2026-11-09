import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

const BASE_URL = "http://localhost:5173";
const API_URL = "http://localhost:8000/api/v1";
const ADMIN = { username: "blue.horizon", password: "admin123" };
const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const RESULTS_DIR = path.join(process.cwd(), "test-results", "website-builder");

fs.mkdirSync(RESULTS_DIR, { recursive: true });

const KNOWN_MISSING_ASSETS = [
  "/schools/uploads/1-blue-horizon-academy/images/school-logo.png",
];

// 1x1 transparent PNG; the upload endpoint verifies the file signature.
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

function watchBrowser(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    if (message.text().startsWith("Failed to load resource")) return;
    if (message.text().includes("Download the React DevTools")) return;
    errors.push(`console: ${message.text()}`);
  });
  page.on("requestfailed", (request) => {
    if (request.failure()?.errorText === "net::ERR_ABORTED") return;
    errors.push(`requestfailed: ${request.url()} ${request.failure()?.errorText}`);
  });
  page.on("response", (response) => {
    const status = response.status();
    if (status < 400) return;
    if (response.url().endsWith("/favicon.ico")) return;
    if (KNOWN_MISSING_ASSETS.some((asset) => response.url().endsWith(asset))) return;
    errors.push(`response: ${status} ${response.url()}`);
  });
  return errors;
}

async function openBuilder(browser, viewport) {
  const context = await browser.newContext({ viewport });
  const loginResponse = await context.request.post(`${API_URL}/auth/login`, {
    data: ADMIN,
  });
  assert.equal(loginResponse.status(), 200, "test admin login must succeed");
  const login = await loginResponse.json();

  await context.addInitScript((session) => {
    localStorage.setItem("schoolers_access_token", session.access_token);
    localStorage.setItem("schoolers_refresh_token", session.refresh_token);
    localStorage.setItem("schoolers_user", JSON.stringify(session.user));
  }, {
    ...login,
    user: {
      userId: login.user_id,
      role: login.role,
      schoolId: login.school_id,
      linkedPersonId: login.linked_person_id,
      username: ADMIN.username,
      schoolName: "Blue Horizon Academy",
    },
  });

  const page = await context.newPage();
  const errors = watchBrowser(page);
  await page.goto(`${BASE_URL}/admin/build-your-site`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-builder-section]").first()).toBeVisible();
  return { context, page, login, errors };
}

async function sectionIds(page) {
  return page.locator("[data-builder-section]").evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("data-section-id")),
  );
}

async function layerIds(page) {
  return page.locator("[data-layer-id]").evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("data-layer-id")),
  );
}

const VIEWPORTS = [
  { name: "desktop-1600", width: 1600, height: 1000 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
];

test.describe("Build Your Site browser tests", () => {
  for (const viewport of VIEWPORTS) {
    test(`renders the visual builder — ${viewport.name}`, async () => {
      const browser = await chromium.launch({ executablePath: CHROME_PATH });
      try {
        const { context, page, errors } = await openBuilder(browser, {
          width: viewport.width,
          height: viewport.height,
        });

        await expect(page.locator('[class*="builderHeader"]')).toBeVisible();
        await expect(page.getByRole("button", { name: /Build Your Site/ }).or(page.locator('[class*="builderTitle"]')).first()).toBeVisible();
        await expect(page.getByRole("tab", { name: /^Add$/ })).toBeVisible();
        await expect(page.getByRole("tab", { name: /^Layers$/ })).toBeVisible();
        await expect(page.getByRole("tab", { name: /^Assets$/ })).toBeVisible();

        const sectionCount = await page.locator("[data-builder-section]").count();
        assert.ok(sectionCount >= 10, `expected at least 10 starter sections, got ${sectionCount}`);
        await expect(page.getByRole("complementary", { name: "Properties panel" })).toBeVisible();
        await expect(page.locator('[class*="canvasMeta"]')).toContainText("visible sections");

        await page.screenshot({
          path: path.join(RESULTS_DIR, `builder-${viewport.name}.png`),
          fullPage: true,
        });

        assert.deepEqual(errors, [], `no browser errors at ${viewport.name}`);
        await context.close();
      } finally {
        await browser.close();
      }
    });
  }

  test("edits sections, previews, saves, publishes and shows version history", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    try {
      const { context, page, errors } = await openBuilder(browser, { width: 1600, height: 1000 });

      // --- Add a section from the library ---------------------------------
      const idsBefore = await sectionIds(page);
      await page.getByRole("tab", { name: /^Add$/ }).click();
      await page.locator('[class*="libraryItem"]').filter({ hasText: "Text block" }).click();
      await expect.poll(async () => page.locator("[data-builder-section]").count()).toBe(idsBefore.length + 1);
      const idsAfter = await sectionIds(page);
      const newSectionId = idsAfter.find((id) => !idsBefore.includes(id));
      assert.ok(newSectionId, "new section id should be discoverable");

      // --- Inline-edit the new section ------------------------------------
      const newSection = page.locator(`[data-section-id="${newSectionId}"]`);
      await newSection.scrollIntoViewIfNeeded();
      const newHeading = newSection.locator("h2").first();
      await newHeading.click();
      await newHeading.click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.type("Admissions open for 2026");
      await page.keyboard.press("Tab");
      await expect(newSection.locator("h2").first()).toHaveText("Admissions open for 2026");

      // --- Reorder, hide and show via the Layers tab ----------------------
      await page.getByRole("tab", { name: /^Layers$/ }).click();
      await expect(page.locator(`[data-layer-id="${newSectionId}"]`)).toBeVisible();
      let layers = await layerIds(page);
      const originalIndex = layers.indexOf(newSectionId);
      assert.ok(originalIndex > 0, "new section should not already be first");
      await page.locator(`[data-layer-id="${newSectionId}"]`).getByTitle("Move up").click();
      await expect.poll(async () => (await layerIds(page)).indexOf(newSectionId)).toBe(originalIndex - 1);

      await page.locator(`[data-layer-id="${newSectionId}"]`).getByTitle("Hide section").click();
      await expect(page.locator(`[data-section-id="${newSectionId}"]`)).toHaveClass(/sectionHidden/);
      await page.locator(`[data-layer-id="${newSectionId}"]`).getByTitle("Show section").click();
      await expect(page.locator(`[data-section-id="${newSectionId}"]`)).not.toHaveClass(/sectionHidden/);

      // --- Duplicate and delete -------------------------------------------
      const layersBeforeDuplicate = await layerIds(page);
      await page.locator(`[data-layer-id="${newSectionId}"]`).getByTitle("Duplicate").click();
      await expect.poll(async () => page.locator("[data-layer-id]").count()).toBe(layersBeforeDuplicate.length + 1);
      const layersAfterDuplicate = await layerIds(page);
      const duplicateId = layersAfterDuplicate.find((id) => !layersBeforeDuplicate.includes(id));
      assert.ok(duplicateId, "duplicate section id should be discoverable");

      page.once("dialog", (dialog) => dialog.accept());
      await page.locator(`[data-layer-id="${duplicateId}"]`).getByTitle("Delete").click();
      await expect.poll(async () => page.locator("[data-layer-id]").count()).toBe(layersBeforeDuplicate.length);

      // --- Inline-edit the hero heading -----------------------------------
      const heroSection = page.locator('[data-section-type="hero"]').first();
      await heroSection.scrollIntoViewIfNeeded();
      const heroHeading = heroSection.locator("h1").first();
      await heroHeading.click();
      await heroHeading.click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.type("Welcome to Blue Horizon Academy");
      await page.keyboard.press("Tab");
      await expect(heroSection.locator("h1").first()).toHaveText("Welcome to Blue Horizon Academy");

      // --- Upload an image to Assets --------------------------------------
      await page.getByRole("tab", { name: /^Assets$/ }).click();
      await page.locator('[class*="sidebarBody"] input[type="file"]').setInputFiles({
        name: "builder-test.png",
        mimeType: "image/png",
        buffer: TINY_PNG,
      });
      await expect(page.locator('[class*="assetCard"]').filter({ hasText: "builder-test.png" })).toBeVisible();

      // --- Device preview modes -------------------------------------------
      await page.getByTitle("Tablet preview").click();
      await expect(page.locator('[class*="canvasFrame"]')).toHaveClass(/frame-tablet/);
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(RESULTS_DIR, "builder-tablet-canvas.png"), fullPage: true });

      await page.getByTitle("Mobile preview").click();
      await expect(page.locator('[class*="canvasFrame"]')).toHaveClass(/frame-mobile/);
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(RESULTS_DIR, "builder-mobile-canvas.png"), fullPage: true });

      await page.getByTitle("Desktop preview").click();
      await expect(page.locator('[class*="canvasFrame"]')).toHaveClass(/frame-desktop/);

      // --- Full-site preview ----------------------------------------------
      await page.getByRole("button", { name: /^Preview$/ }).click();
      const preview = page.locator('[class*="previewDialog"]');
      await expect(preview).toBeVisible();
      await expect(page.getByRole("heading", { name: "Website preview" })).toBeVisible();
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(RESULTS_DIR, "preview-desktop.png") });

      await preview.getByTitle("Mobile preview").click();
      await expect(preview.locator('[class*="previewFrame"]')).toHaveClass(/preview-mobile/);
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(RESULTS_DIR, "preview-mobile.png") });
      await preview.getByLabel("Close preview").click();
      await expect(preview).toBeHidden();

      // --- Save + publish --------------------------------------------------
      await page.getByRole("button", { name: /Save draft/ }).click();
      await expect(page.locator('[class*="stateBadge"]')).toContainText("All changes saved");
      await page.screenshot({ path: path.join(RESULTS_DIR, "builder-saved.png"), fullPage: true });

      await page.getByRole("button", { name: /Publish website/ }).click();
      await expect(page.locator('[class*="stateBadge"]')).toContainText("All changes saved");
      await expect(page.getByRole("link", { name: /View live site/ })).toBeVisible();

      // --- Version history -------------------------------------------------
      await page.getByRole("button", { name: /^History$/ }).click();
      await expect(page.getByRole("heading", { name: "Version history" })).toBeVisible();
      await expect(page.locator('[class*="versionCard"]').first()).toBeVisible();
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(RESULTS_DIR, "version-history.png") });
      await page.getByLabel("Close version history").click();

      assert.deepEqual(errors, [], "no browser errors during the editing workflow");
      await context.close();
    } finally {
      await browser.close();
    }
  });

  test("moderates testimonials and responds to a published contact query", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    try {
      const { context, page, login, errors } = await openBuilder(browser, { width: 1600, height: 1000 });

      // --- Testimonial moderation -----------------------------------------
      await page.getByRole("tab", { name: /Testimonials/ }).click();
      await expect(page.getByRole("heading", { name: "Testimonial approvals" })).toBeVisible();
      await page.getByRole("tab", { name: /Pending/ }).click();

      const pendingCards = page.locator('[class*="testimonialCard"]');
      let pendingCount = await pendingCards.count();
      if (pendingCount === 0) {
        // A previous run may already have approved every queued story. Move one
        // back to pending so this test still exercises the approval transition.
        await page.getByRole("tab", { name: /Approved/ }).click();
        const moveBack = page.getByRole("button", { name: "Move to pending" }).first();
        await expect(moveBack).toBeVisible();
        await moveBack.click();
        await page.getByRole("tab", { name: /Pending/ }).click();
        pendingCount = await pendingCards.count();
      }
      assert.ok(pendingCount > 0, "there must be a pending testimonial to approve");

      await page.getByRole("button", { name: "Approve" }).first().click();
      await expect.poll(async () => {
        await page.getByRole("tab", { name: /Pending/ }).click();
        return pendingCards.count();
      }).toBe(pendingCount - 1);

      await page.getByRole("tab", { name: /Approved/ }).click();
      await expect(page.locator('[class*="testimonialCard"]').first()).toBeVisible();
      await page.screenshot({ path: path.join(RESULTS_DIR, "testimonial-moderation.png"), fullPage: true });

      await page.getByRole("button", { name: /Save draft/ }).click();
      await expect(page.locator('[class*="stateBadge"]')).toContainText("All changes saved");

      // --- Public contact query -------------------------------------------
      const stamp = Date.now();
      const queryName = `Playwright Parent ${stamp}`;
      const queryResponse = await context.request.post(
        `${API_URL}/public/sites/${login.school_id}/queries`,
        {
          data: {
            name: queryName,
            email: `parent-${stamp}@example.com`,
            message: "We would like to arrange a campus visit for our daughter next week.",
          },
        },
      );
      assert.equal(queryResponse.status(), 201, "public contact query should be accepted once the site is published");

      await page.getByRole("tab", { name: /User queries/ }).click();
      await expect(page.getByRole("heading", { name: "Contact form submissions" })).toBeVisible();
      const queryCard = page.locator('[class*="queryCard"]').filter({ hasText: queryName }).first();
      await expect(queryCard).toBeVisible();
      await page.screenshot({ path: path.join(RESULTS_DIR, "user-queries.png"), fullPage: true });

      await queryCard.getByRole("button", { name: /Respond/ }).click();
      const dialog = page.getByRole("dialog", { name: /Respond to/ });
      await expect(dialog).toBeVisible();
      const reply = `Thank you for reaching out. Our admissions team will call you about a visit (ref ${stamp}).`;
      await dialog.locator("textarea").fill(reply);
      await dialog.getByRole("button", { name: "Save response" }).click();
      await expect(queryCard.getByText("School reply").first()).toBeVisible();
      await expect(queryCard).toContainText(reply);

      await queryCard.getByRole("button", { name: /Mark resolved/ }).click();
      await expect(queryCard.locator('[class*="statusBadge"]')).toContainText("Resolved");
      await page.screenshot({ path: path.join(RESULTS_DIR, "query-responded.png"), fullPage: true });

      assert.deepEqual(errors, [], "no browser errors during moderation and query handling");
      await context.close();
    } finally {
      await browser.close();
    }
  });
});
