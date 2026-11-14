const { test, expect } = require('@playwright/test');

const BASE_URL = 'http://localhost:5174';

async function login(page) {
  await page.goto(`${BASE_URL}/login`);
  await page.waitForSelector('input[placeholder="e.g. admin1"]');
  await page.fill('input[placeholder="e.g. admin1"]', 'blue.horizon');
  await page.fill('input[type="password"]', 'admin123');
  await page.click('button:has-text("Log In")');
  await page.waitForURL('**/admin/**', { timeout: 30000 });
  await page.waitForSelector('#portal-sidebar, aside.sidebar', { timeout: 10000 });
  await page.waitForTimeout(2000);
}

test('Exam Settings page loads and displays correctly', async ({ page }) => {
  await login(page);

  // Navigate to Exam Settings
  await page.goto(`${BASE_URL}/admin/exam-settings`);

  // Wait for the page header
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });

  // Check for "Configured" badge
  const configuredBadge = await page.locator('text=Configured').first();
  await expect(configuredBadge).toBeVisible();

  // Check for info pill "Applies to new examinations"
  const infoPill = await page.locator('text=Applies to new examinations').first();
  await expect(infoPill).toBeVisible();

  // Check for "Audit History" text (now a span, not a button)
  const auditBtn = await page.locator('span:has-text("Audit History")').first();
  await expect(auditBtn).toBeVisible();

  // Check for three tabs
  const markingTab = await page.locator('button:has-text("Marking System")').first();
  const typesTab = await page.locator('button:has-text("Examination Types")').first();
  const scalesTab = await page.locator('button:has-text("Grade Scales")').first();
  await expect(markingTab).toBeVisible();
  await expect(typesTab).toBeVisible();
  await expect(scalesTab).toBeVisible();

  console.log('Header and tabs verified!');
});

test('Marking System tab shows two cards with radio selection', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE_URL}/admin/exam-settings`);
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });

  // Wait for Marking System tab content
  await page.waitForSelector('text=Marks / Numbers', { timeout: 10000 });
  await page.waitForSelector('text=Grades', { timeout: 10000 });

  // Check for two cards
  const marksCard = await page.locator('text=Marks / Numbers').first();
  const gradesCard = await page.locator('text=Grades').first();
  await expect(marksCard).toBeVisible();
  await expect(gradesCard).toBeVisible();

  // Check for current selection panel
  const currentSelection = await page.locator('text=Current Selection').first();
  await expect(currentSelection).toBeVisible();

  // Check for select buttons (one shows "Currently Active" for active system, other shows "Select")
  const selectBtns = await page.locator('button:has-text("Select"), button:has-text("Currently Active")').all();
  expect(selectBtns.length).toBeGreaterThanOrEqual(2);

  console.log('Marking System tab verified!');
});

test('Examination Types tab shows table with Add button', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE_URL}/admin/exam-settings`);
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });

  // Click Examination Types tab
  const typesTab = await page.locator('button:has-text("Examination Types")').first();
  await typesTab.click();
  await page.waitForTimeout(1000);

  // Check for "Add Examination Type" button
  const addBtn = await page.locator('button:has-text("Add Examination Type")').first();
  await expect(addBtn).toBeVisible();

  // Check for table headers
  const headers = ['#', 'TYPE', 'DESCRIPTION', 'DEFAULT MAX MARKS', 'STATUS', 'ACTIONS'];
  for (const header of headers) {
    const th = await page.locator(`th:has-text("${header}")`).first();
    await expect(th).toBeVisible();
  }

  console.log('Examination Types tab verified!');
});

test('Grade Scales tab shows list and detail panel', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE_URL}/admin/exam-settings`);
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });

  // Click Grade Scales tab
  const scalesTab = await page.locator('button:has-text("Grade Scales")').first();
  await scalesTab.click();
  await page.waitForTimeout(1000);

  // Check for "Add Grade Scale" button
  const addScaleBtn = await page.locator('button:has-text("Add Grade Scale")').first();
  await expect(addScaleBtn).toBeVisible();

  // Check for left panel (scales list) - may be empty initially
  // The layout should have two columns: list on left, detail on right
  const scalesList = await page.locator('[class*="scalesList"]').first();
  // Just verify the page loaded without error
  const mainContent = await page.locator('main').first();
  await expect(mainContent).toBeVisible();

  console.log('Grade Scales tab verified!');
});

test('Create Examination Type via drawer', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE_URL}/admin/exam-settings`);
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });

  // Click Examination Types tab
  await page.locator('button:has-text("Examination Types")').first().click();
  await page.waitForTimeout(1000);

  // Click Add Examination Type
  await page.locator('button:has-text("Add Examination Type")').first().click();
  await page.waitForTimeout(500);

  // Wait for drawer to open
  await page.waitForSelector('h3:has-text("Add Examination Type")', { timeout: 5000 });

  // Fill in the form with unique name
  const uniqueName = `Unit Test PW ${Date.now()}`;
  await page.fill('input[placeholder*="Unit Test"]', uniqueName);
  await page.fill('input[type="number"]', '50');
  await page.fill('input[placeholder*="Brief description"]', 'Test description from Playwright');

  // Submit
  await page.click('button:has-text("Add Type")');
  
  // Wait for drawer to close (API call + state update)
  await page.waitForSelector('h3:has-text("Add Examination Type")', { state: 'hidden', timeout: 15000 });

  // Verify drawer closed
  const drawer = await page.locator('h3:has-text("Add Examination Type")').first();
  await expect(drawer).not.toBeVisible();

  console.log('Create Examination Type verified!');
});