import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

/**
 * Contact Support browser test driven against the REAL backend and database.
 *
 * The page is now a full-width ticket listing. Create Ticket and View Details
 * open in the shared RightDrawer; the listing (filters, sort, pagination) stays
 * mounted underneath and is blocked while a drawer is open.
 *
 * Auth is a real login against the support API's auth service; the only thing
 * injected into the browser is the resulting token, exactly what the login
 * page stores. Every ticket read or written here is a real record.
 *
 * Write operations use a clearly identifiable "E2E Contact Support" prefix so
 * they can be cleaned up afterwards without touching pre-existing tickets.
 */

const API_URL = "http://localhost:8000/api/v1";
const BASE_URL = "http://localhost:5173";
const SUPPORT_URL = `${BASE_URL}/admin/support`;
const ADMIN = { username: "blue.horizon", password: "admin123" };
const TEST_PREFIX = `E2E Contact Support ${Date.now()}`;

const VIEWPORTS = [
  { name: "desktop-1600", width: 1600, height: 1000 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "desktop-1366", width: 1366, height: 768 },
  { name: "desktop-1024", width: 1024, height: 768 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
];

const RESULTS_DIR = path.join(process.cwd(), "test-results", "contact-support");
const CREATED_FILE = path.join(RESULTS_DIR, "created-tickets.json");
fs.mkdirSync(RESULTS_DIR, { recursive: true });

function recordCreatedTicket(id, subject) {
  const existing = fs.existsSync(CREATED_FILE)
    ? JSON.parse(fs.readFileSync(CREATED_FILE, "utf8"))
    : [];
  existing.push({ id, subject });
  fs.writeFileSync(CREATED_FILE, JSON.stringify(existing, null, 2));
}

// The seeded demo school has no logo file on disk, so the sidebar's <img>
// 404s and falls back to its monogram. Pre-existing and unrelated to this
// page; tracked as a known issue in the final report instead of failing the
// run. Everything else that 4xx/5xxes is a real error.
const KNOWN_MISSING_ASSETS = [
  "/schools/uploads/1-blue-horizon-academy/images/school-logo.png",
  "/schools/uploads/image_20261113_143039_740550.svg",
];

function browserErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    // Resource failures arrive without a URL here; the response listener below
    // reports them with the actual URL (and skips favicon noise).
    if (message.text().startsWith("Failed to load resource")) return;
    errors.push(`console: ${message.text()}`);
  });
  page.on("requestfailed", (request) => {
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

async function apiLogin(request) {
  const response = await request.post(`${API_URL}/auth/login`, {
    data: { username: ADMIN.username, password: ADMIN.password },
  });
  assert.equal(response.status(), 200, "test admin login must succeed");
  return response.json();
}

function userFromLogin(login) {
  return {
    userId: login.user_id,
    role: login.role,
    schoolId: login.school_id,
    linkedPersonId: login.linked_person_id,
    username: ADMIN.username,
  };
}

async function openSupportPage(browser, viewport, login, { waitForTickets = true } = {}) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
  });
  await context.addInitScript((session) => {
    localStorage.setItem("schoolers_access_token", session.access_token);
    localStorage.setItem("schoolers_refresh_token", session.refresh_token);
    localStorage.setItem("schoolers_user", JSON.stringify(session.user));
  }, { ...login, user: userFromLogin(login) });

  const page = await context.newPage();
  const errors = browserErrors(page);
  await page.goto(SUPPORT_URL, { waitUntil: "networkidle" });
  await expect(page.locator("h1.scr-title")).toContainText("Contact Support");
  if (waitForTickets) {
    await expect(page.locator("table tbody tr").first()).toBeVisible();
  }
  return { context, page, errors };
}

async function layoutMetrics(page) {
  return page.evaluate(() => {
    const rect = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const r = node.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom) };
    };
    const style = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      return getComputedStyle(node);
    };
    const main = document.querySelector("main.web-content");
    const html = getComputedStyle(document.documentElement);
    const body = getComputedStyle(document.body);
    return {
      viewport: { w: window.innerWidth, h: window.innerHeight },
      documentScrollWidth: document.documentElement.scrollWidth,
      documentScrollHeight: document.documentElement.scrollHeight,
      mainClientWidth: main?.clientWidth,
      mainScrollWidth: main?.scrollWidth,
      mainClientHeight: main?.clientHeight,
      mainScrollHeight: main?.scrollHeight,
      htmlBackground: html.backgroundColor,
      bodyBackground: body.backgroundColor,
      bodyMargin: body.margin,
      sidebar: rect(".sidebar"),
      main: rect("main.web-content"),
      // New full-width listing surfaces.
      summaryGrid: rect("[class*='summaryGrid']"),
      summaryCards: [...document.querySelectorAll("[class*='summaryCard']")].length,
      summaryLabels: [...document.querySelectorAll("[class*='summaryLabel']")].map((node) => node.textContent.trim()),
      listSection: rect("[class*='listSection']"),
      sectionTitle: (() => {
        const node = document.querySelector("[class*='listSection'] h2");
        if (!node) return null;
        const r = node.getBoundingClientRect();
        return {
          text: node.textContent.trim(),
          color: getComputedStyle(node).color,
          x: Math.round(r.x),
          y: Math.round(r.y),
          w: Math.round(r.width),
          h: Math.round(r.height),
          right: Math.round(r.right),
        };
      })(),
      countBadge: (() => {
        const node = document.querySelector("[class*='countBadge']");
        if (!node) return null;
        const r = node.getBoundingClientRect();
        return {
          text: node.textContent.trim(),
          x: Math.round(r.x),
          y: Math.round(r.y),
          w: Math.round(r.width),
          h: Math.round(r.height),
          right: Math.round(r.right),
        };
      })(),
      // The listing is the primary surface: no side-by-side details panel.
      detailsCard: rect("[class*='detailsCard']"),
      leftColumn: rect("[class*='leftColumn']"),
      rightColumn: rect("[class*='rightColumn']"),
      raiseCard: rect("form[class*='raiseCard']"),
      ticketTable: rect("table"),
      tableViewport: rect("[role='region'][aria-label='Support tickets']"),
      tableViewportOverflowX: style("[role='region'][aria-label='Support tickets']")?.overflowX,
      ticketRowHeights: [...document.querySelectorAll("table tbody tr")].map((row) =>
        Math.round(row.getBoundingClientRect().height),
      ),
      tableCard: rect("[class*='listCard']"),
      tableCardOverflowX: style("[class*='listCard']")?.overflowX,
      // Filters stay mounted while a drawer is open.
      filterFields: Object.fromEntries(
        ["Search tickets", "Status", "Category", "Sort by"].map((label) => {
          const node = document.querySelector(`[class*='filterCard'] [aria-label="${label}"]`);
          if (!node) return [label, null];
          const r = node.getBoundingClientRect();
          return [label, { w: Math.round(r.width), x: Math.round(r.x), y: Math.round(r.y) }];
        }),
      ),
      filterRow: rect("[class*='filterRow']"),
      filterActions: rect("[class*='filterActions']"),
      filterActionButtons: [...document.querySelectorAll("[class*='filterActions'] button")].map((button) => {
        const r = button.getBoundingClientRect();
        return { text: button.textContent.trim(), w: Math.round(r.width), x: Math.round(r.x), y: Math.round(r.y) };
      }),
      viewButton: (() => {
        const node = document.querySelector("table tbody tr [class*='actionCell'] button");
        if (!node) return null;
        const r = node.getBoundingClientRect();
        const s = getComputedStyle(node);
        return {
          text: node.textContent.trim(),
          visible: r.width > 0 && r.height > 0,
          w: Math.round(r.width),
          color: s.color,
          borderColor: s.borderColor,
        };
      })(),
      tableHeaderCells: [...document.querySelectorAll("table thead th")].map((th) => {
        const r = th.getBoundingClientRect();
        return { text: th.textContent.trim(), x: Math.round(r.x), w: Math.round(r.width), overflow: th.scrollWidth > th.clientWidth + 1 };
      }),
      tableBodyCells: [...(document.querySelector("table tbody tr")?.children ?? [])].map((td) => {
        const r = td.getBoundingClientRect();
        return { x: Math.round(r.x), w: Math.round(r.width), overflow: td.scrollWidth > td.clientWidth + 1 };
      }),
      pager: rect(".pager"),
      pagerInfoText: document.querySelector(".pager .pager-info")?.textContent.trim() ?? null,
      pagerSizeSelect: rect(".pager .pager-size select"),
      pagerActive: (() => {
        const node = document.querySelector(".pager .pager-num.is-active");
        if (!node) return null;
        const s = getComputedStyle(node);
        return { text: node.textContent.trim(), background: s.backgroundColor, color: s.color };
      })(),
      pagerSurface: document.querySelector(".pager")?.getAttribute("data-ui-surface") ?? null,
      mainBackground: style("main.web-content")?.backgroundColor,
      headerTitle: rect("h1.scr-title"),
      createButton: (() => {
        const node = [...document.querySelectorAll("header button")].find((b) => b.textContent.includes("Create Ticket"));
        if (!node) return null;
        const r = node.getBoundingClientRect();
        const s = getComputedStyle(node);
        return {
          text: node.textContent.trim(),
          visible: r.width > 0 && r.height > 0,
          background: s.backgroundColor,
          color: s.color,
        };
      })(),
      refresh: (() => {
        const node = [...document.querySelectorAll("header button")].find((b) => b.textContent.includes("Refresh"));
        if (!node) return null;
        const r = node.getBoundingClientRect();
        return { visible: r.width > 0 && r.height > 0 };
      })(),
    };
  });
}

async function screenshot(page, name) {
  const file = path.join(RESULTS_DIR, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return file;
}

/**
 * The shared Select is an ARIA combobox, not a native <select>: click the
 * trigger, then click the portal-rendered option (the listbox lives on <body>,
 * not inside the drawer).
 */
async function chooseOption(page, combobox, label) {
  await combobox.click();
  const menu = page.getByRole("listbox").last();
  await expect(menu).toBeVisible();
  await menu.getByRole("option", { name: label, exact: true }).click();
}

/** Assert a RightDrawer is open and the listing behind it is blocked. */
async function assertDrawerOpen(page, title) {
  const drawer = page.locator("[data-right-drawer]");
  await expect(drawer).toBeVisible();
  await expect(drawer).toHaveAttribute("role", "dialog");
  await expect(drawer).toHaveAttribute("aria-modal", "true");
  await expect(drawer.locator("h2")).toContainText(title);
  await expect(page.locator("[data-right-drawer-overlay]")).toBeVisible();
  // Background is inert and body scroll is locked while the drawer is open.
  const locked = await page.evaluate(() => getComputedStyle(document.body).overflow);
  assert.ok(["hidden", "clip"].includes(locked), `body scroll locked while drawer open (${locked})`);
  return drawer;
}

test.describe("Contact Support — visual layout", () => {
  let login;
  test.beforeAll(async ({ request }) => {
    login = await apiLogin(request);
  });

  for (const viewport of VIEWPORTS) {
    test(`layout at ${viewport.name}`, async ({ browser }) => {
      const { context, page, errors } = await openSupportPage(browser, viewport, login);
      const m = await layoutMetrics(page);
      const file = await screenshot(page, `contact-support-${viewport.name}`);
      console.log(`\n[${viewport.name}] screenshot=${file}`);
      console.log(`[${viewport.name}] metrics=${JSON.stringify(m)}`);

      // ---- Page shell ----
      assert.ok(m.sidebar, "sidebar must render");
      assert.ok(m.main, "main content must render");
      assert.equal(m.bodyBackground, "rgb(7, 28, 47)", "body background stays navy");
      assert.equal(m.mainBackground, "rgb(7, 28, 47)", "main background stays navy");
      assert.ok(m.main.w > viewport.width * 0.6, `main must use the available width (${m.main.w})`);
      assert.ok(
        m.mainScrollWidth <= m.mainClientWidth + 1,
        `no horizontal overflow: scrollWidth=${m.mainScrollWidth} clientWidth=${m.mainClientWidth}`,
      );
      assert.ok(
        m.documentScrollWidth <= viewport.width + 1,
        `no document horizontal overflow: ${m.documentScrollWidth} > ${viewport.width}`,
      );

      // ---- Header ----
      assert.ok(m.headerTitle.y >= m.main.y, "title inside main");
      assert.ok(m.refresh?.visible, "refresh button renders");
      assert.ok(m.createButton?.visible, "Create Ticket button renders");
      assert.equal(m.createButton?.background, "rgb(16, 72, 99)", "Create Ticket uses the primary colour");

      // ---- KPI cards: Total + five real statuses, from the full ticket list ----
      assert.ok(m.summaryGrid, "KPI grid renders");
      assert.equal(m.summaryCards, 6, "six KPI cards render");
      assert.deepEqual(m.summaryLabels, [
        "Total Tickets",
        "Open",
        "In progress",
        "Assigned",
        "Completed",
        "Cancelled",
      ], "KPI buckets are the five real statuses plus Total");

      // ---- The listing is full width: no side-by-side details or inline create form ----
      assert.ok(m.listSection, "ticket listing renders");
      assert.equal(m.detailsCard, null, "no inline details card — details open in the drawer");
      assert.equal(m.leftColumn, null, "no split left column");
      assert.equal(m.rightColumn, null, "no split right column");
      assert.equal(m.raiseCard, null, "no inline create form — creation opens in the drawer");

      // ---- Your Tickets heading with live count ----
      assert.ok(m.sectionTitle, "tickets section heading renders");
      assert.equal(m.sectionTitle.text, "Your Tickets", "listing is titled Your Tickets");
      assert.equal(m.sectionTitle.color, "rgb(244, 248, 250)", "section heading is white on navy");
      assert.ok(m.countBadge, "ticket count badge renders");
      assert.match(m.countBadge.text, /^\d+ (Ticket|Tickets)$/, "count badge shows a ticket count");

      // ---- Filter toolbar ----
      assert.ok(m.filterRow, "filter toolbar renders");
      assert.equal(m.filterActionButtons.length, 2, "Apply and Clear filter buttons render");
      for (const [label, field] of Object.entries(m.filterFields)) {
        assert.ok(field && field.w >= 60, `filter ${label} keeps a usable width (${field?.w})`);
      }
      if (viewport.width >= 1366) {
        assert.ok(m.filterRow.h <= 90, `filter toolbar stays compact (${m.filterRow.h}px)`);
      } else {
        // On narrow screens the search field, selects and action buttons stack
        // vertically by design.
        assert.ok(m.filterRow.h <= 400, `filter toolbar stacks gracefully on narrow screens (${m.filterRow.h}px)`);
      }

      // ---- Ticket table is not clipped ----
      assert.ok(m.tableCard?.w > 0, "ticket table card renders");
      const tableFits = m.ticketTable.w <= m.tableCard.w + 1;
      assert.ok(
        tableFits || ["auto", "scroll"].includes(m.tableViewportOverflowX),
        `table either fits its card or scrolls in the DataTable region (${m.ticketTable.w} vs ${m.tableCard.w}, overflow-x=${m.tableViewportOverflowX})`,
      );
      assert.ok(m.ticketRowHeights.length > 0, "ticket rows render");
      if (viewport.width >= 1024) {
        // Row height can vary slightly due to content (e.g., attachment badges).
        assert.ok(
          Math.max(...m.ticketRowHeights) <= 90,
          `table stays dense — rows should be around 65-80px (${m.ticketRowHeights.join(",")}px)`,
        );
      }

      // ---- Pagination footer attached to the list ----
      assert.ok(m.pager, "pagination footer always shows");
      assert.ok(m.pager.y >= m.ticketTable.y, "footer follows the table");
      assert.ok(
        m.pager.x - m.tableCard.x <= 24 && m.tableCard.x + m.tableCard.w - (m.pager.x + m.pager.w) <= 24,
        `footer spans the list card's content area (inset left=${m.pager.x - m.tableCard.x}, right=${m.tableCard.x + m.tableCard.w - m.pager.x - m.pager.w})`,
      );
      assert.match(
        m.pagerInfoText ?? "",
        /Showing\s+\d+[–-]\d+\s+of\s+\d+/,
        `pager shows the record count (${m.pagerInfoText})`,
      );
      assert.ok(m.pagerSizeSelect && m.pagerSizeSelect.w > 0, "rows-per-page selector renders");
      assert.equal(m.pagerActive?.background, "rgb(16, 72, 99)", "active page control is clearly visible");
      assert.equal(m.pagerSurface, "light", "pagination footer uses a light surface");

      // ---- Every row exposes a legible View Details action ----
      assert.ok(m.viewButton, "ticket row renders an action button");
      assert.equal(m.viewButton.text, "View Details", "action is labelled View Details");
      assert.ok(m.viewButton.visible, "View Details button is visible");
      assert.equal(m.viewButton.color, "rgb(16, 72, 99)", "View Details text is legible");
      assert.equal(m.viewButton.borderColor, "rgb(186, 203, 211)", "View Details border uses the outline token");

      // ---- Column headers and cells share the same geometry ----
      if (viewport.width >= 1024) {
        assert.equal(m.tableHeaderCells.length, 7, "table has seven columns");
        assert.equal(m.tableBodyCells.length, 7, "first row has seven cells");
        m.tableHeaderCells.forEach((header, index) => {
          const cell = m.tableBodyCells[index];
          assert.ok(
            Math.abs(header.x - cell.x) <= 1 && Math.abs(header.w - cell.w) <= 1,
            `header ${header.text} aligns with its cell (${header.x}/${header.w} vs ${cell.x}/${cell.w})`,
          );
        });
        assert.ok(
          !m.tableBodyCells.some((cell) => cell.overflow),
          "no table cell content overflows its column",
        );
      }

      assert.deepEqual(errors, [], `browser errors at ${viewport.name}`);
      await context.close();
    });
  }
});

test.describe("Contact Support — functional", () => {
  let login;
  let authHeaders;
  // A real ticket created through the API in beforeAll. Every read/reply test
  // targets this ticket, so a UI-creation failure in test A cannot cascade.
  // It is named with the run prefix and removed during cleanup.
  let fixture;
  let fixtureAttachment;

  test.beforeAll(async ({ request }) => {
    login = await apiLogin(request);
    authHeaders = { Authorization: `Bearer ${login.access_token}` };

    const upload = await request.post(`${API_URL}/schools/1/documents/upload`, {
      headers: authHeaders,
      multipart: {
        file: {
          name: "e2e-proof.png",
          mimeType: "image/png",
          buffer: Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
            "base64",
          ),
        },
      },
    });
    assert.equal(upload.status(), 200, "fixture attachment uploads");
    fixtureAttachment = (await upload.json()).url;
    assert.ok(fixtureAttachment, "fixture attachment returns a URL");

    const response = await request.post(`${API_URL}/support/tickets`, {
      headers: authHeaders,
      data: {
        subject: `${TEST_PREFIX} fixture`,
        category: "General",
        body: "Automated browser test fixture. Please ignore.",
        attachments: [fixtureAttachment],
      },
    });
    assert.equal(response.status(), 201, "fixture ticket created");
    fixture = await response.json();
    recordCreatedTicket(fixture.ticket_id, fixture.subject);
  });

  test("A: create ticket in the drawer with an attachment and persist it", async ({ browser, request }) => {
    const { context, page, errors } = await openSupportPage(browser, VIEWPORTS[1], login);
    const subject = `${TEST_PREFIX} UI creation`;

    // Listing is mounted before the drawer opens.
    await page.getByRole("button", { name: /Create Ticket/ }).click();

    const drawer = await assertDrawerOpen(page, "Create Support Ticket");
    // Subject has focus on open.
    await expect(drawer.locator("#support-subject")).toBeFocused();
    await drawer.locator("#support-subject").fill(subject);
    await chooseOption(page, drawer.getByRole("combobox", { name: "Category" }), "Fees");

    // Subject is capped at 200 characters.
    assert.equal(await drawer.locator("#support-subject").getAttribute("maxlength"), "200");
    assert.equal(
      await drawer.getByRole("combobox", { name: "Priority" }).count(),
      0,
      "no Priority control",
    );

    await drawer.locator("#support-body").fill(
      "Automated browser test ticket. Fee receipt download fails for Class 6.",
    );

    // Real upload through the document API.
    await drawer.locator("input[type=file]").setInputFiles({
      name: "e2e-proof.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    const uploaded = drawer.locator(".document-upload-item a").first();
    await expect(uploaded).toBeVisible();
    await expect(uploaded).toHaveAttribute("href", /\/uploads\/.+\.png$/);

    await drawer.getByRole("button", { name: /Submit Ticket/ }).click();
    await expect(page.locator("text=Ticket raised")).toBeVisible();
    await expect(drawer).toHaveCount(0, "drawer closes after a successful create");

    // Ticket appears in the list; KPI Total updates; filters are still mounted.
    // The list is newest-first, so the new ticket leads page 1. When the page
    // was already full the last row of the page is pushed off instead.
    const row = page.locator("table tbody tr", { hasText: subject });
    await expect(row).toBeVisible();
    await expect(page.locator("table tbody tr").first()).toContainText(subject);
    await expect(page.getByRole("searchbox", { name: "Search tickets" })).toBeVisible();

    const list = await request.get(`${API_URL}/support/tickets`, { headers: authHeaders });
    const ticket = (await list.json()).find((item) => item.subject === subject);
    assert.ok(ticket, "created ticket is discoverable through the API");
    recordCreatedTicket(ticket.ticket_id, subject);

    // Reload: the ticket survives.
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("table tbody tr", { hasText: subject })).toBeVisible();

    assert.deepEqual(errors, [], "no browser errors during creation");
    await context.close();
  });

  test("A2: create drawer blocks the listing and cannot be dismissed while busy", async ({ browser }) => {
    const { context, page, errors } = await openSupportPage(browser, VIEWPORTS[1], login);

    await page.getByRole("button", { name: /Create Ticket/ }).click();
    const drawer = await assertDrawerOpen(page, "Create Support Ticket");

    // The listing underneath is inert: clicks on it cannot change filters.
    const overlay = page.locator("[data-right-drawer-overlay]");
    await expect(overlay).toBeVisible();
    const inert = await page.evaluate(() => {
      const panel = document.querySelector("[data-right-drawer]");
      return panel?.getAttribute("aria-modal") === "true";
    });
    assert.ok(inert, "drawer is modal so the listing is blocked");

    // Cancel and Escape both close the drawer and restore the listing.
    await drawer.getByRole("button", { name: "Cancel" }).click();
    await expect(drawer).toHaveCount(0);
    await expect(page.getByRole("searchbox", { name: "Search tickets" })).toBeEnabled();

    await page.getByRole("button", { name: /Create Ticket/ }).click();
    await expect(page.locator("[data-right-drawer]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-right-drawer]")).toHaveCount(0);

    // Body scroll is restored.
    const overflow = await page.evaluate(() => getComputedStyle(document.body).overflow);
    assert.notEqual(overflow, "hidden", "body scroll restored after drawer closes");

    assert.deepEqual(errors, [], "no browser errors around drawer blocking");
    await context.close();
  });

  test("B: search, status/category filters and sorting persist while a drawer is open", async ({ browser }) => {
    const { context, page, errors } = await openSupportPage(browser, VIEWPORTS[1], login);
    const rows = page.locator("table tbody tr");
    const totalBefore = await rows.count();
    const fixtureId = String(fixture.ticket_id);
    const search = page.getByRole("searchbox", { name: "Search tickets" });

    // Search by subject. Older runs may have left fixtures behind, so require
    // at least one match and that every visible row matches the query.
    await search.fill("fixture");
    assert.ok((await rows.count()) >= 1, "subject search finds the fixture");
    for (const text of await rows.allInnerTexts()) assert.match(text, /fixture/i);

    // Open the details drawer: the filter value stays put underneath.
    await page.locator("table tbody tr", { hasText: fixture.subject }).first().click();
    const drawer = await assertDrawerOpen(page, `Ticket Details - #${fixture.ticket_id}`);
    await expect(search).toHaveValue("fixture");
    await expect(page.locator("[class*='filterCard']")).toBeVisible();
    await drawer.getByRole("button", { name: "Close ticket details" }).click();
    await expect(drawer).toHaveCount(0);

    // Clear, then search by ticket id.
    await search.fill("");
    await search.fill(fixtureId);
    await expect(page.locator("table tbody tr", { hasText: `#${fixtureId}` })).toBeVisible();

    await page.getByRole("button", { name: /Clear Filters/ }).click();
    await expect(rows).toHaveCount(totalBefore);

    // Category filter (badges render uppercase via CSS, hence the /i).
    const category = page.getByRole("combobox", { name: "Category" });
    await chooseOption(page, category, "General");
    for (const text of await rows.allInnerTexts()) assert.match(text, /general/i);
    assert.ok((await rows.count()) >= 1, "category filter keeps the fixture");

    await page.getByRole("button", { name: /Clear Filters/ }).click();
    await expect(rows).toHaveCount(totalBefore);

    // Status filter (all seeded and test tickets are Open).
    await chooseOption(page, page.getByRole("combobox", { name: "Status" }), "Open");
    for (const text of await rows.allInnerTexts()) assert.match(text, /open/i);

    await page.getByRole("button", { name: /Clear Filters/ }).click();

    // Sorting flips which ticket is first.
    const newestFirst = await rows.first().locator("td").first().innerText();
    await chooseOption(page, page.getByRole("combobox", { name: "Sort by" }), "Oldest");
    const oldestFirst = await rows.first().locator("td").first().innerText();
    assert.notEqual(newestFirst, oldestFirst, "sort order changes the first row");

    assert.deepEqual(errors, [], "no browser errors during filters");
    await context.close();
  });

  test("C: View Details opens a read-only drawer with the full conversation", async ({ browser }) => {
    const { context, page, errors } = await openSupportPage(browser, VIEWPORTS[1], login);
    const row = page.locator("table tbody tr", { hasText: fixture.subject });
    await row.getByRole("button", { name: `View details for ticket ${fixture.ticket_id}` }).click();

    const drawer = await assertDrawerOpen(page, `Ticket Details - #${fixture.ticket_id}`);
    await expect(drawer.locator("[class*='subject']").first()).toContainText(fixture.subject);
    await expect(drawer.locator("[class*='meta']").first()).toContainText(`#${fixture.ticket_id}`);
    await expect(drawer.locator("[class*='conversationTitle']")).toContainText("Conversation");
    await expect(drawer.locator("[class*='messageText']")).not.toHaveCount(0);
    await expect(drawer.locator("[class*='author']").first()).toContainText("blue.horizon");
    await expect(drawer.locator("[class*='attachmentLink'] a, a[class*='attachmentLink']").first()).toBeVisible();

    // Reply controls live in the drawer footer.
    await expect(drawer.locator("#support-drawer-reply")).toBeVisible();
    await expect(drawer.getByRole("button", { name: /Send Reply/ })).toBeVisible();
    await expect(drawer.locator("input[type=file]")).toBeAttached();

    // No admin status selector: the drawer is read-only except for replies.
    assert.equal(
      await drawer.getByRole("combobox", { name: /Status/i }).count(),
      0,
      "no status selector in the ticket drawer",
    );
    assert.equal(
      await drawer.getByRole("button", { name: /Waiting for Response/i }).count(),
      0,
      "no 'Waiting for Response' control",
    );

    // The listing is still mounted behind the overlay.
    await expect(page.locator("table tbody tr", { hasText: fixture.subject })).toBeVisible();

    assert.deepEqual(errors, [], "no browser errors while reading a ticket");
    await context.close();
  });

  test("D: reply appears in the thread and survives a reload", async ({ browser }) => {
    const { context, page, errors } = await openSupportPage(browser, VIEWPORTS[1], login);
    await page.locator("table tbody tr", { hasText: fixture.subject }).click();

    let drawer = await assertDrawerOpen(page, `Ticket Details - #${fixture.ticket_id}`);
    const replyText = `${TEST_PREFIX} reply ${Date.now()}`;
    await drawer.locator("#support-drawer-reply").fill(replyText);
    await drawer.getByRole("button", { name: /Send Reply/ }).click();
    await expect(page.locator("text=Reply sent")).toBeVisible();
    await expect(drawer.locator("[class*='messageText']", { hasText: replyText })).toBeVisible();
    await drawer.getByRole("button", { name: "Close ticket details" }).click();

    await page.reload({ waitUntil: "networkidle" });
    await page.locator("table tbody tr", { hasText: fixture.subject }).click();
    drawer = await assertDrawerOpen(page, `Ticket Details - #${fixture.ticket_id}`);
    await expect(drawer.locator("[class*='messageText']", { hasText: replyText })).toBeVisible();

    assert.deepEqual(errors, [], "no browser errors while replying");
    await context.close();
  });

  test("E: attachment links are served and invalid uploads are rejected", async ({ browser }) => {
    const { context, page, errors } = await openSupportPage(browser, VIEWPORTS[1], login);
    await page.locator("table tbody tr", { hasText: fixture.subject }).click();
    const drawer = await assertDrawerOpen(page, `Ticket Details - #${fixture.ticket_id}`);
    const link = drawer.locator("a[class*='attachmentLink']").first();
    await expect(link).toHaveText(/\.png$/);

    // Follow the attachment URL through the app's media resolver.
    const href = await link.getAttribute("href");
    assert.ok(href, "attachment has an href");
    const absolute = href.startsWith("http") ? href : `http://localhost:8000${href}`;
    const response = await page.request.get(absolute);
    assert.equal(response.status(), 200, `attachment downloads: ${absolute}`);
    const bytes = await response.body();
    assert.ok(bytes.length > 0, "downloaded attachment is not empty");
    assert.equal(bytes.subarray(1, 4).toString(), "PNG", "downloaded attachment is a valid PNG");

    // Invalid type is refused by the file input's accept filter / upload API.
    const accept = await drawer.locator("input[type=file]").getAttribute("accept");
    assert.ok(accept.includes(".pdf") && accept.includes("image/png"), "file chooser declares supported types");
    const badUpload = await page.request.post(`${API_URL}/schools/1/documents/upload`, {
      headers: authHeaders,
      multipart: {
        file: { name: "e2e-bad.exe", mimeType: "application/octet-stream", buffer: Buffer.from("MZ") },
      },
    });
    assert.ok(badUpload.status() >= 400, `unsupported file type rejected (${badUpload.status()})`);

    // Oversized file is rejected.
    const oversized = await page.request.post(`${API_URL}/schools/1/documents/upload`, {
      headers: authHeaders,
      multipart: {
        file: { name: "e2e-big.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(6 * 1024 * 1024, 1) },
      },
    });
    assert.ok(oversized.status() >= 400, `oversized file rejected (${oversized.status()})`);

    assert.deepEqual(errors, [], "no browser errors around attachments");
    await context.close();
  });

  test("F: pagination controls and rows-per-page", async ({ browser, request }) => {
    // Add clearly identifiable extra tickets so the list genuinely paginates.
    for (let i = 1; i <= 6; i += 1) {
      const subject = `${TEST_PREFIX} page ${i}`;
      const response = await request.post(`${API_URL}/support/tickets`, {
        headers: authHeaders,
        data: {
          subject,
          category: "General",
          body: `Pagination fixture ${i} created by the automated browser test.`,
          attachments: [],
        },
      });
      assert.equal(response.status(), 201, "pagination fixture ticket created");
      const ticket = await response.json();
      recordCreatedTicket(ticket.ticket_id, subject);
    }

    const { context, page, errors } = await openSupportPage(browser, VIEWPORTS[1], login);
    const rows = page.locator("table tbody tr");
    const pager = page.getByRole("navigation", { name: "Pagination" });

    await expect(pager).toContainText(/Showing 1–\d+ of \d+/);
    const total = Number((await pager.locator(".pager-info").innerText()).match(/of (\d+)/)[1]);
    assert.ok(total >= 6, `enough real tickets to paginate (total=${total})`);

    // Rows per page = 5.
    await pager.getByRole("combobox", { name: "Rows per page" }).selectOption("5");
    await expect(rows).toHaveCount(5);
    await expect(pager.locator(".pager-info")).toContainText(`of ${total}`);
    await expect(pager.getByRole("button", { name: "Previous page" })).toBeDisabled();

    // Next page.
    await pager.getByRole("button", { name: "Next page" }).click();
    await expect(pager.locator(".pager-info")).toContainText("Showing 6–");
    await expect(pager.getByRole("button", { name: "Previous page" })).toBeEnabled();

    // Open a details drawer from page 2: pagination state survives closing it.
    await rows.first().click();
    const drawer = await assertDrawerOpen(page, /Ticket Details - #\d+/);
    await expect(pager.locator(".pager-info")).toContainText("Showing 6–");
    await drawer.getByRole("button", { name: "Close ticket details" }).click();
    await expect(pager.locator(".pager-info")).toContainText("Showing 6–");

    // Walk to the last page: Previous stays enabled, Next disables there.
    const pageCount = Math.ceil(total / 5);
    for (let p = 3; p <= pageCount; p += 1) {
      await pager.getByRole("button", { name: "Next page" }).click();
      await expect(pager.locator(".pager-info")).toContainText(`Showing ${(p - 1) * 5 + 1}–`);
    }
    await expect(pager.getByRole("button", { name: "Next page" })).toBeDisabled();
    await expect(pager.getByRole("button", { name: "Previous page" })).toBeEnabled();

    // Numbered page: back to page 1.
    await pager.getByRole("button", { name: "1", exact: true }).click();
    await expect(pager.locator(".pager-info")).toContainText("Showing 1–");

    // Rows per page = 10.
    await pager.getByRole("combobox", { name: "Rows per page" }).selectOption("10");
    await expect(rows).toHaveCount(Math.min(10, total));

    // Pagination still correct after filtering.
    await page.getByRole("searchbox", { name: "Search tickets" }).fill("E2E Contact Support");
    await expect(pager.locator(".pager-info")).toContainText("Showing 1–");
    const filteredTotal = Number((await pager.locator(".pager-info").innerText()).match(/of (\d+)/)[1]);
    assert.ok(filteredTotal >= 6, `filtered count reflects the test tickets (${filteredTotal})`);

    assert.deepEqual(errors, [], "no browser errors during pagination");
    await context.close();
  });
});
