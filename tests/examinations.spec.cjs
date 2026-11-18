const { test, expect } = require('@playwright/test');

const BASE_URL = 'http://localhost:5174';

async function login(page) {
  await page.goto(`${BASE_URL}/login`);
  await page.waitForSelector('input[placeholder="e.g. admin1"]');
  await page.fill('input[placeholder="e.g. admin1"]', 'blue.horizon');
  await page.fill('input[type="password"]', 'Admin@12345');
  await page.click('button:has-text("Log In")');
  await page.waitForURL('**/admin/**', { timeout: 30000 });
  await page.waitForSelector('#portal-sidebar, aside.sidebar', { timeout: 10000 });
  await page.waitForTimeout(1500);
}

async function gotoExaminations(page) {
  await login(page);
  await page.goto(`${BASE_URL}/admin/examinations`);
  await page.waitForSelector('h1:has-text("Examinations")', { timeout: 30000 });
  await page.waitForTimeout(1500);
}

test('Examinations page shows header, stat cards and filters', async ({ page }) => {
  await gotoExaminations(page);

  await expect(page.locator('h1:has-text("Examinations")')).toBeVisible();
  await expect(page.locator('text=Create and manage school examinations, sessions and publications.')).toBeVisible();
  await expect(page.locator('button:has-text("Create Examination")').first()).toBeVisible();

  // Count pill mirrors the number of rows the backend returned.
  await expect(page.locator('[class*="countPill"]')).toContainText('examinations');

  for (const label of ['Total Examinations', 'Draft', 'Scheduled', 'In Progress', 'Published']) {
    await expect(page.locator(`[class*="statLabel"]:has-text("${label}")`).first()).toBeVisible();
  }
  await expect(page.locator('[class*="statCard"]')).toHaveCount(5);

  await expect(page.locator('#examSearch')).toBeVisible();
  await expect(page.locator('#examYear')).toBeVisible();
  await expect(page.locator('#examType')).toBeVisible();
  await expect(page.locator('#examClass')).toBeVisible();
  await expect(page.locator('#examStatus')).toBeVisible();
  await expect(page.locator('button:has-text("Apply Filters")')).toBeVisible();
  await expect(page.locator('button:has-text("Clear Filters")')).toBeVisible();
});

test('Examinations table exposes the full column set and pagination footer', async ({ page }) => {
  await gotoExaminations(page);

  const headers = ['EXAMINATION', 'ACADEMIC YEAR', 'TYPE', 'CLASSES', 'START DATE', 'END DATE', 'STATUS', 'ACTIONS'];
  for (const header of headers) {
    await expect(page.locator(`th:has-text("${header}")`).first()).toBeVisible();
  }

  const rows = page.locator('tbody tr');
  expect(await rows.count()).toBeGreaterThan(0);

  const firstRow = rows.first();
  await expect(firstRow.locator('button[title="View examination"]')).toBeVisible();
  await expect(firstRow.locator('button[title="More actions"]')).toBeVisible();
  await expect(firstRow.locator('[class*="statusPill"]')).toBeVisible();
  await expect(firstRow.locator('[class*="typeChip"]')).toBeVisible();

  await expect(page.locator('[class*="footerInfo"]')).toContainText('examinations');
  await expect(page.locator('#rowsPerPage')).toBeVisible();
});

test('Filters apply and clear', async ({ page }) => {
  await gotoExaminations(page);
  const total = await page.locator('tbody tr').count();
  expect(total).toBeGreaterThan(0);

  await page.fill('#examSearch', 'zzz-no-such-exam');
  await page.click('button:has-text("Apply Filters")');
  await page.waitForTimeout(400);
  await expect(page.locator('text=No examinations found')).toBeVisible();

  await page.click('button:has-text("Clear Filters")');
  await page.waitForTimeout(400);
  expect(await page.locator('tbody tr').count()).toBe(total);
});

test('Status filter narrows the table to drafts', async ({ page }) => {
  await gotoExaminations(page);
  const draftCount = Number(
    (await page.locator('[class*="statLabel"]:has-text("Draft")').first()
      .locator('xpath=preceding-sibling::*[1]').innerText()).trim()
  );

  await page.selectOption('#examStatus', 'draft');
  await page.click('button:has-text("Apply Filters")');
  await page.waitForTimeout(400);

  // The stat card reports the full filtered count, but the default page size
  // is 10, so compare against the page row count and assert every displayed
  // row is actually a draft. The footer carries the full count when the
  // table is non-empty; the empty state carries it when there are none.
  const rows = page.locator('tbody tr');
  const pageRows = await rows.count();
  const expected = Math.min(draftCount, 10);
  expect(pageRows).toBe(expected);
  for (let i = 0; i < pageRows; i += 1) {
    await expect(rows.nth(i).locator('[class*="statusPill"]')).toContainText('Draft');
  }
  if (draftCount > 0) {
    await expect(page.locator('[class*="footerInfo"]')).toHaveText(`Showing 1–${expected} of ${draftCount} examinations`);
  } else {
    await expect(page.locator('text=No examinations found')).toBeVisible();
  }

  await page.click('button:has-text("Clear Filters")');
});

test('Create drawer opens with the examination fields', async ({ page }) => {
  await gotoExaminations(page);
  await page.locator('button:has-text("Create Examination")').first().click();
  await expect(page.locator('h2:has-text("Create Examination")')).toBeVisible();
  await expect(page.locator('#examName')).toBeVisible();
  await expect(page.locator('#examTypeField')).toBeVisible();
  await expect(page.locator('#examYearField')).toBeVisible();
  await expect(page.locator('#examPeriodField')).toBeVisible();
  await expect(page.locator('#examDescription')).toBeVisible();

  await page.click('button[aria-label="Close"]');
  await expect(page.locator('h2:has-text("Create Examination")')).toBeHidden();
});

test('View drawer shows the examination details', async ({ page }) => {
  await gotoExaminations(page);
  const name = (await page.locator('tbody tr').first().locator('[class*="examName"]').innerText()).trim();

  await page.locator('button[title="View examination"]').first().click();
  await expect(page.locator('h2:has-text("Examination Details")')).toBeVisible();
  await expect(page.locator('dd').first()).toHaveText(name);
  await expect(page.locator('dt:has-text("Status")')).toBeVisible();
  await expect(page.locator('dt:has-text("Academic year")')).toBeVisible();

  await page.click('button[aria-label="Close"]');
});

test('Row actions menu opens with the available actions', async ({ page }) => {
  await page.route('**/api/v1/examinations*', async (route) => {
    await route.fulfill({ json: [{
      exam_id: 987654, name: 'Menu fixture examination', status: 'draft',
      year_id: 1, type_id: 1, classes: [],
      start_date: '2026-01-01', end_date: '2026-01-02',
    }] });
  });
  await gotoExaminations(page);

  const target = page.locator('tbody tr').filter({ hasText: 'Menu fixture examination' });
  await expect(target).toHaveCount(1);

  await target.locator('button[title="More actions"]').click();
  const menu = page.locator('[role="menu"]').first();
  await expect(menu).toBeVisible();
  await expect(menu.locator('[role="menuitem"]').first()).toBeVisible();
  const items = menu.getByRole('menuitem');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(target.locator('button[title="More actions"]')).toBeFocused();
});
