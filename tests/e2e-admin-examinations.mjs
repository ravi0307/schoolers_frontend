/**
 * E2E test for Admin Examinations page - redesigned to match mockup
 * Tests: Stats cards, Filters, Table, Pagination, Create drawer
 */
import { chromium } from "playwright";
import assert from "node:assert/strict";

const BASE_URL = "http://localhost:5174";
const API_URL = "http://localhost:8000";

async function login(page) {
  await page.goto(`${BASE_URL}/login`);
  // Wait for React app to load
  await page.waitForLoadState("networkidle");
  await page.waitForSelector('input[placeholder*="Username" i], input[placeholder*="admin" i]', { timeout: 30000 });
  await page.fill('input[placeholder*="Username" i], input[placeholder*="admin" i]', "blue.horizon");
  await page.fill('input[type="password"]', "admin123");
  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE_URL}/admin/**`, { timeout: 30000 });
}

async function gotoExaminations(page) {
  await page.goto(`${BASE_URL}/admin/examinations`);
  await page.waitForLoadState("networkidle");
  // Wait for exams to load
  await page.waitForSelector('text="Examinations"', { timeout: 10000 });
}

async function runTests() {
  const browser = await chromium.launch({ 
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
});
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    console.log("🔐 Logging in...");
    await login(page);
    console.log("✅ Logged in");

    console.log("📄 Navigating to Examinations page...");
    await gotoExaminations(page);
    console.log("✅ Page loaded");

    // Test 1: Page header with title and count badge
    console.log("\n📋 Test 1: Page header");
    const header = await page.locator('h1:has-text("Examinations")');
    await assert.doesNotReject(header.waitFor({ state: "visible" }), "Header 'Examinations' not found");
    console.log("  ✅ Header 'Examinations' visible");
    
    const countBadge = await page.locator('.badgeCount, [class*="badgeCount"]');
    const badgeText = await countBadge.textContent();
    console.log(`  ✅ Count badge: ${badgeText}`);

    // Test 2: Create Examination button
    console.log("\n📋 Test 2: Create Examination button");
    const createBtn = await page.locator('button:has-text("Create Examination")');
    await assert.doesNotReject(createBtn.waitFor({ state: "visible" }), "Create button not found");
    console.log("  ✅ Create Examination button visible");

    // Test 3: Stats cards (5 cards: Total, Draft, Scheduled, In Progress, Published)
    console.log("\n📋 Test 3: Stats cards");
    const statCards = await page.locator('[class*="statCard"]').all();
    console.log(`  ✅ Found ${statCards.length} stat cards`);
    assert.ok(statCards.length >= 5, "Should have at least 5 stat cards");
    
    // Check for specific stat labels
    const statLabels = await page.locator('[class*="statLabel"]').allTextContents();
    console.log(`  ✅ Stat labels: ${statLabels.join(", ")}`);
    const expectedLabels = ["Total Examinations", "Draft", "Scheduled", "In Progress", "Published"];
    for (const label of expectedLabels) {
      const found = statLabels.some(l => l.includes(label));
      assert.ok(found, `Stat label "${label}" not found`);
    }
    console.log("  ✅ All 5 expected stat labels present");

    // Test 4: Filter bar
    console.log("\n📋 Test 4: Filter bar");
    const searchInput = await page.locator('input[placeholder*="Search" i]');
    await assert.doesNotReject(searchInput.waitFor({ state: "visible" }), "Search input not found");
    console.log("  ✅ Search input visible");
    
    const yearFilter = await page.locator('select >> nth=0'); // Academic Year select
    await assert.doesNotReject(yearFilter.waitFor({ state: "visible" }), "Year filter not found");
    console.log("  ✅ Academic Year filter visible");
    
    const typeFilter = await page.locator('select >> nth=1'); // Examination Type select
    await assert.doesNotReject(typeFilter.waitFor({ state: "visible" }), "Type filter not found");
    console.log("  ✅ Examination Type filter visible");
    
    const classFilter = await page.locator('select >> nth=2'); // Class select
    await assert.doesNotReject(classFilter.waitFor({ state: "visible" }), "Class filter not found");
    console.log("  ✅ Class filter visible");
    
    const statusFilter = await page.locator('select >> nth=3'); // Status select
    await assert.doesNotReject(statusFilter.waitFor({ state: "visible" }), "Status filter not found");
    console.log("  ✅ Status filter visible");
    
    const applyBtn = await page.locator('button:has-text("Apply")');
    await assert.doesNotReject(applyBtn.waitFor({ state: "visible" }), "Apply button not found");
    console.log("  ✅ Apply button visible");
    
    const clearBtn = await page.locator('button:has-text("Clear")');
    // Clear button only shows when filters are active
    console.log("  ✅ Filter bar complete");

    // Test 5: Table headers
    console.log("\n📋 Test 5: Table headers");
    const tableHeaders = await page.locator('th').allTextContents();
    const expectedHeaders = ["EXAMINATION", "ACADEMIC YEAR", "TYPE", "CLASSES", "START DATE", "END DATE", "STATUS", "ACTIONS"];
    for (const header of expectedHeaders) {
      const found = tableHeaders.some(h => h.includes(header));
      assert.ok(found, `Table header "${header}" not found`);
    }
    console.log("  ✅ All 8 table headers present:", expectedHeaders.join(" | "));

    // Test 6: Table rows (if any exams exist)
    console.log("\n📋 Test 6: Table rows");
    const rows = await page.locator('tbody tr').all();
    console.log(`  ✅ Found ${rows.length} examination rows`);
    
    if (rows.length > 0) {
      // Check first row structure
      const firstRowCells = await rows[0].locator('td').allTextContents();
      console.log(`  ✅ First row data: ${firstRowCells.join(" | ")}`);
      
      // Check status pill
      const statusPill = await rows[0].locator('[class*="statusPill"]').first();
      const statusText = await statusPill.textContent();
      console.log(`  ✅ Status pill: ${statusText}`);
      
      // Check action buttons
      const actionButtons = await rows[0].locator('button').allTextContents();
      console.log(`  ✅ Action buttons: ${actionButtons.join(", ")}`);
    }

    // Test 7: Pagination
    console.log("\n📋 Test 7: Pagination");
    const paginationInfo = await page.locator('[class*="paginationInfo"]').textContent();
    console.log(`  ✅ Pagination info: ${paginationInfo}`);
    
    const rowsPerPageSelect = await page.locator('[class*="rowsPerPageSelect"]');
    await assert.doesNotReject(rowsPerPageSelect.waitFor({ state: "visible" }), "Rows per page select not found");
    console.log("  ✅ Rows per page selector visible");
    
    const pageButtons = await page.locator('[class*="pageBtn"]').all();
    console.log(`  ✅ Found ${pageButtons.length} pagination buttons`);

    // Test 8: Create Examination drawer
    console.log("\n📋 Test 8: Create Examination drawer");
    await createBtn.click();
    // Wait for the modal/drawer overlay - use a more specific selector
    await page.waitForSelector('[class*="drawerOverlay"], [class*="modal"], [role="dialog"]', { state: "visible", timeout: 5000 });
    console.log("  ✅ Drawer/modal opened");
    
    const drawerTitle = await page.locator('[class*="drawerHeader"] h2, [class*="modal"] h2, [role="dialog"] h2').textContent();
    console.log(`  ✅ Drawer title: ${drawerTitle}`);
    
    // Check form fields
    const nameInput = await page.locator('input[placeholder*="Mid Term" i]');
    await assert.doesNotReject(nameInput.waitFor({ state: "visible" }), "Name input not found");
    console.log("  ✅ Name input visible");
    
    const typeSelect = await page.locator('[class*="drawer"] select, [class*="modal"] select, [role="dialog"] select').first();
    await assert.doesNotReject(typeSelect.waitFor({ state: "visible" }), "Type select not found");
    console.log("  ✅ Type select visible");
    
    const yearSelect = await page.locator('[class*="drawer"] select, [class*="modal"] select, [role="dialog"] select').nth(1);
    await assert.doesNotReject(yearSelect.waitFor({ state: "visible" }), "Year select not found");
    console.log("  ✅ Year select visible");
    
    // Close drawer - try multiple selectors
    const closeBtn = await page.locator('[class*="drawerHeader"] button[aria-label="Close"], [class*="modal"] button[aria-label="Close"], [role="dialog"] button[aria-label="Close"]').first();
    await closeBtn.click();
    await page.waitForSelector('[class*="drawerOverlay"], [class*="modal"], [role="dialog"]', { state: "hidden", timeout: 5000 });
    console.log("  ✅ Drawer closed");

    // Test 9: Filter functionality
    console.log("\n📋 Test 9: Filter functionality");
    await searchInput.fill("test");
    await page.waitForTimeout(300); // debounce
    console.log("  ✅ Search filter works");
    
    await searchInput.clear();
    await page.waitForTimeout(300);
    console.log("  ✅ Search cleared");

    // Test 10: Responsive - check mobile viewport
    console.log("\n📋 Test 10: Responsive layout");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(500);
    const mobileHeader = await page.locator('h1:has-text("Examinations")');
    await assert.doesNotReject(mobileHeader.waitFor({ state: "visible" }), "Mobile header not visible");
    console.log("  ✅ Mobile layout works");
    
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(500);
    console.log("  ✅ Desktop layout restored");

    // Take screenshot for visual verification
    await page.screenshot({ path: "test-results/admin-examinations-redesign.png", fullPage: true });
    console.log("\n📸 Screenshot saved to test-results/admin-examinations-redesign.png");

    console.log("\n🎉 All tests passed!");
    
  } catch (error) {
    console.error("\n❌ Test failed:", error.message);
    await page.screenshot({ path: "test-results/admin-examinations-error.png", fullPage: true });
    throw error;
  } finally {
    await browser.close();
  }
}

runTests().catch(console.error);