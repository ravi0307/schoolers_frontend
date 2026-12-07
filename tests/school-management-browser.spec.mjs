import assert from "node:assert/strict";
import { expect, test } from "@playwright/test";
import { assertNoWrites, authenticate } from "./dropdown-fixtures.mjs";

async function chooseOption(page, combobox, label) {
  await combobox.click();
  const menu = page.getByRole("listbox").last();
  await expect(menu).toBeVisible();
  await menu.getByRole("option", { name: label, exact: true }).click();
}

test("master school listing and details use the reference right-drawer flow", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const api = await authenticate(context, "master");
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });

  try {
    await page.goto(`${baseURL}/master/schools`, { waitUntil: "networkidle" });
    await expect(page.locator("#main-content")).toBeVisible();
    await expect(page.getByText("Manage school onboarding, configuration and operational status.")).toBeVisible();
    await expect(page.getByText("Total Schools")).toBeVisible();
    await expect(page.getByText("Active Schools", { exact: true })).toBeVisible();
    await expect(page.getByText("Inactive Schools", { exact: true })).toBeVisible();
    await expect(page.getByText("Recently Added (Last 30 Days)")).toBeVisible();

    await page.getByRole("searchbox", { name: "Search by school name or code" }).fill("BHAA01");
    await expect(page.getByRole("row", { name: /Blue Horizon Academy/ })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search by school name or code" }).clear();
    await page.getByRole("button", { name: "View Blue Horizon Academy details" }).click();

    const drawer = page.getByRole("dialog", { name: /School Details/ });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText("School Information")).toBeVisible();
    await expect(drawer.getByText("Administrator Information")).toBeVisible();
    await expect(drawer.getByText("Reports / Statistics")).toBeVisible();
    await expect(drawer.getByText("53")).toBeVisible();

    await drawer.getByRole("tab", { name: "Feature Access" }).click();
    await expect(drawer.getByText("Route", { exact: true })).toBeVisible();
    await drawer.getByRole("tab", { name: "Notification History" }).click();
    await expect(drawer.getByText("Welcome to the Schoolers platform.")).toBeVisible();

    await drawer.getByRole("tab", { name: "Overview" }).click();
    await drawer.getByRole("button", { name: /Edit Details/ }).click();
    await expect(page.getByRole("heading", { name: "Edit School Details" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "School Name *" })).toHaveValue("Blue Horizon Academy");
    await page.locator("#edit-school-country").fill("United States");
    await page.locator("#edit-school-state").fill("Massachusetts");
    await page.locator("#edit-school-city").fill("Cambridge");
    await expect(page.locator("#edit-school-city")).toHaveValue("Cambridge");
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("heading", { name: "School Details" })).toBeVisible();
    await page.getByRole("button", { name: "Close drawer" }).click();
    await expect(page).toHaveURL(/\/master\/schools$/);

    assertNoWrites(api, assert);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("school onboarding advances through basic, address, admin, features, and review steps", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const api = await authenticate(context, "master");
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });

  try {
    await page.goto(`${baseURL}/master/schools`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Add School/ }).click();
    await expect(page.getByRole("heading", { name: "Add New School" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "School onboarding steps" })).toBeVisible();
    const uploadLogo = page.getByRole("button", { name: "Upload school logo" });
    await uploadLogo.focus();
    await expect(uploadLogo).toBeFocused();
    const fileChooser = page.waitForEvent("filechooser");
    await uploadLogo.press("Enter");
    await fileChooser;

    await page.getByRole("textbox", { name: "School Name *" }).fill("Review Academy");
    await page.getByRole("textbox", { name: "School Code *" }).fill("REVIEW01");
    await page.getByRole("textbox", { name: "School Type *" }).fill("Co-educational");
    await page.getByRole("textbox", { name: "School Category *" }).fill("Private");
    await page.getByRole("button", { name: /Next: Address/ }).click();
    assertNoWrites(api, assert);

    await page.getByRole("textbox", { name: "Address *" }).fill("1 Review Road");
    await page.getByRole("textbox", { name: "Pincode *" }).fill("560001");
    const country = page.getByRole("combobox", { name: "Country *", exact: true });
    const state = page.getByRole("combobox", { name: "State *", exact: true });
    const city = page.getByRole("combobox", { name: "City *", exact: true });
    await chooseOption(page, country, "United States");
    await chooseOption(page, state, "California");
    await chooseOption(page, city, "Los Angeles");
    await page.getByRole("button", { name: /Next: Administrator/ }).click();
    assertNoWrites(api, assert);

    await page.getByRole("textbox", { name: "Admin First Name *" }).fill("Asha");
    await page.getByRole("textbox", { name: "Admin Last Name *" }).fill("Rao");
    await page.getByRole("textbox", { name: "Primary Contact *" }).fill("9876543210");
    await page.getByRole("textbox", { name: "Primary Email *" }).fill("asha@example.test");
    await page.getByRole("button", { name: /Next: Feature Access/ }).click();
    assertNoWrites(api, assert);

    await page.getByRole("checkbox", { name: "Route" }).check();
    await page.getByRole("button", { name: /Next: Review & Create/ }).click();
    assertNoWrites(api, assert);
    await expect(page.getByRole("heading", { name: "Review & Create" })).toBeVisible();
    await expect(page.getByText("Review Academy (REVIEW01)")).toBeVisible();
    await expect(page.getByText("Route", { exact: true })).toBeVisible();

    assertNoWrites(api, assert);
    await page.getByRole("button", { name: "Create School" }).click();
    await expect(page.getByRole("heading", { name: "School Details" })).toBeVisible();
    await page.getByRole("button", { name: "Close drawer" }).click();
    await expect(page).toHaveURL(/\/master\/schools$/);
    await expect(page.getByRole("dialog", { name: "Add New School" })).toHaveCount(0);
    assert.equal(api.writes.length, 1);
    assert.equal(api.writes[0].method, "POST");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("notification date filtering follows the displayed browser timezone", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    timezoneId: "America/Los_Angeles",
  });
  const api = await authenticate(context, "master");
  const page = await context.newPage();

  try {
    await page.goto(`${baseURL}/master/schools/1`, { waitUntil: "networkidle" });
    const drawer = page.getByRole("dialog", { name: /School Details/ });
    await drawer.getByRole("tab", { name: "Notification History" }).click();
    await page.getByRole("textbox", { name: "Filter notifications by sent date" }).fill("2026-12-06");
    await expect(drawer.getByText("Welcome to the Schoolers platform.")).toBeVisible();
    await expect(drawer.getByText(/Dec 6, 2026/)).toBeVisible();

    assertNoWrites(api, assert);
  } finally {
    await context.close();
  }
});

test("school status drawer cannot be closed while its update is pending", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const api = await authenticate(context, "master", {
    delays: { "/api/v1/schools/1/status": 1500 },
  });
  const page = await context.newPage();

  try {
    await page.goto(`${baseURL}/master/schools/1`, { waitUntil: "networkidle" });
    const detailDrawer = page.getByRole("dialog", { name: /School Details/ });
    await detailDrawer.getByRole("button", { name: "Deactivate School" }).click();
    const drawer = page.getByRole("dialog", { name: "Change School Status" });
    await expect(drawer.getByRole("heading", { name: "Change School Status" })).toBeVisible();
    const confirmButton = drawer.getByRole("button", { name: "Confirm Deactivate" });
    await confirmButton.click();
    await expect(drawer.getByRole("button", { name: "Updating…" })).toBeDisabled();
    await expect(drawer.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await expect(drawer.getByRole("button", { name: "Close drawer" })).toBeDisabled();
    await expect(drawer.getByRole("heading", { name: "Change School Status" })).toBeVisible();
    await expect(page.getByRole("dialog", { name: "School Details" })).toBeVisible();
    await expect.poll(() => api.writes.length).toBe(1);
    assert.equal(api.writes.length, 1);
    assert.equal(api.writes[0].method, "PATCH");
  } finally {
    await context.close();
  }
});

test("school drawers remain viewport-sized on mobile and direct links open the same flow", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const api = await authenticate(context, "master");
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });

  try {
    await page.goto(`${baseURL}/master/schools/new`, { waitUntil: "networkidle" });
    const addDrawer = page.getByRole("dialog", { name: "Add New School" });
    await expect(addDrawer).toBeVisible();
    const addBox = await addDrawer.boundingBox();
    assert.ok(addBox && addBox.width <= 390, `Add drawer width should fit 390px, got ${addBox?.width}`);
    await page.getByRole("button", { name: "Close drawer" }).click();
    await expect(page).toHaveURL(/\/master\/schools$/);

    await page.goto(`${baseURL}/master/schools/1`, { waitUntil: "networkidle" });
    const detailDrawer = page.getByRole("dialog", { name: /School Details/ });
    await expect(detailDrawer).toBeVisible();
    const detailBox = await detailDrawer.boundingBox();
    assert.ok(detailBox && detailBox.width <= 390, `Details drawer width should fit 390px, got ${detailBox?.width}`);
    const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(pageWidth <= 390, `school management page should not overflow horizontally (${pageWidth}px)`);

    assertNoWrites(api, assert);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
