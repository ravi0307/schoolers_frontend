const { test, expect } = require('@playwright/test');

test('Academic Calendar page loads and displays correctly', async ({ page }) => {
  // Go to the login page first
  await page.goto('http://localhost:5175/login');
  
  // Wait for login form
  await page.waitForSelector('input[placeholder="e.g. admin1"]');
  
  // Login as admin
  await page.fill('input[placeholder="e.g. admin1"]', 'blue.horizon');
  await page.fill('input[type="password"]', 'admin123');
  await page.click('button:has-text("Log In")');
  
  // Wait for navigation to dashboard
  await page.waitForURL('**/admin/**', { timeout: 30000 });
  
  // Wait for main nav sidebar
  await page.waitForSelector('#portal-sidebar, aside.sidebar', { timeout: 10000 });
  await page.waitForTimeout(3000);
  
  // Navigate to academic calendar
  await page.goto('http://localhost:5175/admin/academic-calendar');
  
  // Wait for the calendar header
  await page.waitForSelector('h1:has-text("Academic Calendar")', { timeout: 30000 });
  
  // Check for "Add Event" button in header
  const addEventBtn = await page.locator('header >> button:has-text("Add Event")').first();
  await expect(addEventBtn).toBeVisible();
  
  // Check for view toggle (Month/Week/List) - in main content
  const monthTab = await page.locator('main >> button:has-text("Month")').first();
  const weekTab = await page.locator('main >> button:has-text("Week")').first();
  const listTab = await page.locator('main >> button:has-text("List")').first();
  await expect(monthTab).toBeVisible();
  await expect(weekTab).toBeVisible();
  await expect(listTab).toBeVisible();
  
  // Check for calendar's sidebar (inside main) with "Academic Years"
  const academicYearsHeader = await page.locator('main >> aside >> text=Academic Years').first();
  await expect(academicYearsHeader).toBeVisible();
  
  // Check for "Event Categories" in calendar sidebar
  const eventCategoriesHeader = await page.locator('main >> aside >> text=Event Categories').first();
  await expect(eventCategoriesHeader).toBeVisible();
  
  // Check for summary cards (4 cards)
  const summaryCards = await page.locator('main >> [class*="card"]').all();
  expect(summaryCards.length).toBeGreaterThanOrEqual(4);
  
  // Wait for calendar grid to load
  await page.waitForSelector('main >> [class*="grid"]', { timeout: 15000 });
  
  // Check for holiday chips (links to /admin/holidays)
  const holidayChips = await page.locator('main >> a[href="/admin/holidays"]').all();
  expect(holidayChips.length).toBeGreaterThan(0);
  
  // Switch to week view
  await weekTab.click();
  await page.waitForTimeout(1000);
  
  // Check week view loaded - look for day headers (uppercase: SAT, SUN, MON, TUE, WED, THU, FRI)
  // Use span selector since day names are in spans
  const weekDayHeaders = await page.locator('main span:has-text("SAT"), main span:has-text("SUN"), main span:has-text("MON"), main span:has-text("TUE"), main span:has-text("WED"), main span:has-text("THU"), main span:has-text("FRI")').all();
  expect(weekDayHeaders.length).toBeGreaterThan(0);
  
  // Switch to list view
  await listTab.click();
  await page.waitForTimeout(1000);
  
  // Check list view loaded - look for "Academic Events" section
  const listSection = await page.locator('main >> text=Academic Events').first();
  await expect(listSection).toBeVisible();
  
  console.log('All checks passed!');
});

test('Create new event via drawer', async ({ page }) => {
  await page.goto('http://localhost:5175/login');
  await page.waitForSelector('input[placeholder="e.g. admin1"]');
  await page.fill('input[placeholder="e.g. admin1"]', 'blue.horizon');
  await page.fill('input[type="password"]', 'admin123');
  await page.click('button:has-text("Log In")');
  await page.waitForURL('**/admin/**', { timeout: 30000 });
  
  // Wait for features to load
  await page.waitForSelector('#portal-sidebar, aside.sidebar', { timeout: 10000 });
  await page.waitForTimeout(3000);
  
  await page.goto('http://localhost:5175/admin/academic-calendar');
  await page.waitForSelector('h1:has-text("Academic Calendar")', { timeout: 30000 });
  
  // Click Add Event button
  await page.locator('header >> button:has-text("Add Event")').first().click();
  
  // Wait for drawer to open
  const drawer = page.locator('aside:has(h3:has-text("New Event"))').first();
  await expect(drawer).toBeVisible({ timeout: 10000 });
  
  // Fill event form - use native selects directly by targeting the select associated with the trigger button
  await drawer.locator('input[placeholder="Event title"]').fill('Test Event from Playwright');
  await drawer.locator('textarea[placeholder="Event description"]').fill('This is a test event created via Playwright');
  
  // Select event type - use the select associated with "Event type" trigger
  await drawer.locator('div[data-select-root="true"]:has(button[aria-label="Event type"]) select[id$="-native"]').selectOption('exam_period');
  
  // Set dates - use dates in the current month (November 2026)
  await drawer.locator('input[aria-label="Event start date"]').fill('2026-11-20');
  await drawer.locator('input[aria-label="Event end date"]').fill('2026-11-22');
  
  // Select academic year - use the select associated with "Academic year" trigger
  await drawer.locator('div[data-select-root="true"]:has(button[aria-label="Academic year"]) select[id$="-native"]').selectOption('1');
  
  // Select classes (multi-select) - use the select associated with "Applicable classes" trigger
  await drawer.locator('div[data-select-root="true"]:has(button[aria-label="Applicable classes"]) select[id$="-native"]').selectOption(['1', '2']);
  
  // Select subjects - use the select associated with "Subjects" trigger
  await drawer.locator('div[data-select-root="true"]:has(button[aria-label="Subjects"]) select[id$="-native"]').selectOption(['1', '2']);
  
  // Submit
  await drawer.locator('button:has-text("Create Event")').click();
  
  // Wait for drawer to close
  await expect(drawer).toBeHidden({ timeout: 10000 });
  
  // Verify event appears in calendar - check for the title in month view
  await expect(page.locator('main >> text=Test Event from Playwright').first()).toBeVisible({ timeout: 10000 });
  
  console.log('Create event test passed!');
});
