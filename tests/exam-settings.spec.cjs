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

test('Every grade scale exposes an activate/deactivate control', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE_URL}/admin/exam-settings`);
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });
  await page.locator('button:has-text("Grade Scales")').first().click();
  const rows = page.locator('[class*="scaleRow"]');
  await expect(rows.first()).toBeVisible();
  const count = await rows.count();
  expect(count).toBeGreaterThan(0);

  for (let i = 0; i < count; i += 1) {
    const toggle = rows.nth(i).locator('button[aria-label*="ctivate"]');
    await expect(toggle).toHaveCount(1);
    const label = await toggle.getAttribute('aria-label');
    expect(label).toMatch(/^(Activate|Deactivate) .+ version \d+$/);
  }
});

test('Grade level form accepts fractional scores and grade points', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE_URL}/admin/exam-settings`);
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });
  await page.locator('button:has-text("Grade Scales")').first().click();
  await page.waitForTimeout(1500);
  await page.locator('button:has-text("Manage Levels")').click();
  await page.waitForSelector('h3:has-text("Add Grade Level")', { timeout: 5000 });

  for (const label of ['Min Score (optional)', 'Max Score (optional)', 'Grade Point (optional)']) {
    const input = page.locator(`label:has-text("${label}") + input`);
    await expect(input).toHaveAttribute('type', 'number');
    await expect(input).toHaveAttribute('step', 'any');
  }

  await page.locator('label:has-text("Min Score (optional)") + input').fill('89.99');
  await page.locator('label:has-text("Grade Point (optional)") + input').fill('9.5');
  const valid = await page.evaluate(() => {
    const label = [...document.querySelectorAll('label')].find((l) => l.textContent.includes('Grade Point'));
    return label.nextElementSibling.checkValidity();
  });
  expect(valid).toBe(true);

  await page.locator('[class*="drawerActions"] button:has-text("Cancel")').click();
});

test('The last examination-type row opens its menu in a portal outside the table wrapper', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE_URL}/admin/exam-settings`);
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });
  await page.locator('button:has-text("Examination Types")').first().click();
  await page.waitForTimeout(1200);

  const rows = page.locator('#types tbody tr');
  const last = rows.nth((await rows.count()) - 1);
  await last.locator('[title="More actions"]').click();

  // The row menu is rendered in a portal attached to document.body, so it
  // escapes the table wrapper's clipping boundary. The old test asserted the
  // menu was *inside* the wrapper (the buggy clipped behavior); the new
  // behavior is that the menu is a direct child of body and fully visible.
  // Verify the portal menu exists in the document body (not inside #types)
  // and is visible with its menu items.
  const menu = page.locator('[class*="rowMenuPortal"]').first();
  await expect(menu).toBeVisible();
  // Ensure the menu is not a descendant of the types table (proves portal)
  const menuInTypes = await page.locator('#types [class*="rowMenuPortal"]').count();
  expect(menuInTypes).toBe(0);
  // Verify menu items are present
  for (const item of [menu.getByRole('menuitem').first(), menu.getByRole('menuitem').last()]) {
    await expect(item).toBeInViewport({ ratio: 1 });
    await item.click({ trial: true });
  }
  const items = menu.getByRole('menuitem');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(items.last()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(last.locator('[title="More actions"]')).toBeFocused();
});

test('Mobile scrolling keeps the section tab in sync', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE_URL}/admin/exam-settings`);
  await page.waitForSelector('h1:has-text("Exam Settings")', { timeout: 30000 });
  await page.waitForTimeout(2500);

  // Below the desktop breakpoint the sidebar collapses and the document
  // scrolls, so resize only after the desktop login completed.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(800);

  await page.evaluate(() => {
    const doc = document.scrollingElement || document.documentElement;
    window.scrollTo(0, doc.scrollHeight);
  });
  await page.waitForTimeout(1200);

  const selected = page.locator('[role="tab"][aria-selected="true"]');
  await expect(selected).toContainText('Grade Scales');
});