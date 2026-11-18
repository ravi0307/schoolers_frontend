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
  await page.waitForTimeout(2000);
}

test('Exam Settings page loads and displays correctly', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE_URL}/admin/exam-settings`);
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });
  const configuredBadge = await page.locator('text=Configured').first();
  await expect(configuredBadge).toBeVisible();
  const infoPill = await page.locator('text=Applies to new examinations').first();
  await expect(infoPill).toBeVisible();
  const auditBtn = await page.locator('span:has-text("Audit History")').first();
  await expect(auditBtn).toBeVisible();
  const markingTab = await page.locator('button:has-text("Marking System")').first();
  const typesTab = await page.locator('button:has-text("Examination Types")').first();
  const scalesTab = await page.locator('button:has-text("Grade Scales")').first();
  await expect(markingTab).toBeVisible();
  await expect(typesTab).toBeVisible();
  await expect(scalesTab).toBeVisible();
});

test('Marking System tab shows two cards with radio selection', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE_URL}/admin/exam-settings`);
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });
  await page.waitForSelector('text=Marks / Numbers', { timeout: 10000 });
  await page.waitForSelector('text=Grades', { timeout: 10000 });
  const marksCard = await page.locator('text=Marks / Numbers').first();
  const gradesCard = await page.locator('text=Grades').first();
  await expect(marksCard).toBeVisible();
  await expect(gradesCard).toBeVisible();
  const currentSelection = await page.locator('text=Current Selection').first();
  await expect(currentSelection).toBeVisible();
  // Selection happens by clicking the whole option card (the card footer
  // "Select" buttons were removed in the redesign).
  const optionCards = page.locator("main button[aria-pressed]");
  await expect(optionCards).toHaveCount(2);
  const activeCount = await optionCards.evaluateAll(
    (els) => els.filter((e) => e.getAttribute('aria-pressed') === 'true').length
  );
  expect(activeCount).toBe(1);
});

test('Clicking the other marking option opens the switch confirmation', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE_URL}/admin/exam-settings`);
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });
  const cards = page.locator("main button[aria-pressed]");
  await expect(cards).toHaveCount(2);
  const inactive = page.locator("main button[aria-pressed=\"false\"]").first();
  await inactive.click();
  await expect(page.locator('h3:has-text("Switch marking system")')).toBeVisible();
  await expect(page.locator('text=published results keep their original format')).toBeVisible();
  await page.click('button:has-text("Cancel")');
  await expect(page.locator('h3:has-text("Switch marking system")')).toBeHidden();
});

test('Examination Types tab shows table with Add button', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE_URL}/admin/exam-settings`);
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });
  await page.locator('button:has-text("Examination Types")').first().click();
  await page.waitForTimeout(1000);
  const addBtn = await page.locator('button:has-text("Add Examination Type")').first();
  await expect(addBtn).toBeVisible();
  const headers = ['#', 'EXAMINATION TYPE', 'DESCRIPTION', 'DEFAULT MAX MARKS', 'STATUS', 'ACTIONS'];
  for (const header of headers) {
    const th = await page.locator(`th:has-text("${header}")`).first();
    await expect(th).toBeVisible();
  }
});

test('Grade Scales tab shows list and detail panel', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE_URL}/admin/exam-settings`);
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });
  await page.locator('button:has-text("Grade Scales")').first().click();
  await page.waitForTimeout(1000);
  const addScaleBtn = await page.locator('button:has-text("Add Grade Scale")').first();
  await expect(addScaleBtn).toBeVisible();
  const mainContent = await page.locator('main').first();
  await expect(mainContent).toBeVisible();
});

test('Create Examination Type via drawer', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE_URL}/admin/exam-settings`);
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });
  await page.locator('button:has-text("Examination Types")').first().click();
  await page.waitForTimeout(1000);
  await page.locator('button:has-text("Add Examination Type")').first().click();
  await page.waitForTimeout(500);
  await page.waitForSelector('h3:has-text("Add Examination Type")', { timeout: 5000 });
  const uniqueName = `Unit Test PW ${Date.now()}`;
  await page.fill('input[placeholder*="Unit Test"]', uniqueName);
  await page.fill('input[type="number"]', "50");
  await page.fill('input[placeholder*="Brief description"]', "Test description from Playwright");
  await page.click('button:has-text("Add Type")');
  await page.waitForSelector('h3:has-text("Add Examination Type")', { state: 'hidden', timeout: 15000 });
  const drawer = await page.locator('h3:has-text("Add Examination Type")').first();
  await expect(drawer).not.toBeVisible();
});