import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

/**
 * Contact Support browser test driven against the REAL backend and database.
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
const KNOWN_MISSING_ASSETS = ["/schools/uploads/1-blue-horizon-academy/images/school-logo.png"];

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
      layout: rect("[class*='supportLayout']"),
      leftColumn: rect("[class*='leftColumn']"),
      rightColumn: rect("[class*='rightColumn']"),
      detailsCard: rect("[class*='detailsCard']"),
      detailsHead: rect("[class*='detailsHead']"),
      emptyState: rect("[class*='emptyDetails']"),
      raiseCard: rect("form[class*='raiseCard']"),
      ticketTable: rect("table"),
      ticketRowHeights: [...document.querySelectorAll("table tbody tr")].map((row) =>
        Math.round(row.getBoundingClientRect().height),
      ),
      tableCard: rect("[class*='tableCard']"),
      tableCardOverflowX: style("[class*='tableCard']")?.overflowX,
      pager: rect("[class*='paginationFooter']"),
      formFieldRow: rect("[class*='fieldRow']"),
      subject: rect("#support-subject"),
      category: rect("form[class*='raiseCard'] [role='combobox']"),
      priority: rect("form[class*='raiseCard'] [role='combobox'][disabled]"),
      description: rect("#support-body"),
      uploadZone: rect(".document-upload-zone"),
      submit: rect("form[class*='raiseCard'] button[type='submit']"),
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
      filterSelectTruncated: [...document.querySelectorAll("[class*='filterCol'] [class*='value']")].some(
        (node) => node.scrollWidth > node.clientWidth + 1,
      ),
      sectionTitle: (() => {
        const node = document.querySelector("[class*='ticketsSection'] [class*='sectionTitleText']");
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
      sectionSub: (() => {
        const node = document.querySelector("[class*='ticketsSection'] [class*='sectionSub']");
        if (!node) return null;
        return { text: node.textContent.trim(), color: getComputedStyle(node).color };
      })(),
      countBadge: (() => {
        const node = document.querySelector("[class*='sectionCountBadge']");
        if (!node) return null;
        const r = node.getBoundingClientRect();
        const s = getComputedStyle(node);
        return {
          text: node.textContent.trim(),
          x: Math.round(r.x),
          y: Math.round(r.y),
          w: Math.round(r.width),
          h: Math.round(r.height),
          right: Math.round(r.right),
          color: s.color,
          background: s.backgroundColor,
        };
      })(),
      viewButton: (() => {
        const node = document.querySelector("table tbody tr [class*='colAction'] button");
        if (!node) return null;
        const r = node.getBoundingClientRect();
        const s = getComputedStyle(node);
        return {
          text: node.textContent.trim(),
          visible: r.width > 0 && r.height > 0,
          w: Math.round(r.width),
          color: s.color,
          borderColor: s.borderColor,
          background: s.backgroundColor,
        };
      })(),
      tableHeaderCells: [...document.querySelectorAll("table thead th")].map((th) => {
        const r = th.getBoundingClientRect();
        return { text: th.textContent.trim(), x: Math.round(r.x), w: Math.round(r.width), align: getComputedStyle(th).textAlign, overflow: th.scrollWidth > th.clientWidth + 1 };
      }),
      tableBodyCells: [...(document.querySelector("table tbody tr")?.children ?? [])].map((td) => {
        const r = td.getBoundingClientRect();
        return { x: Math.round(r.x), w: Math.round(r.width), align: getComputedStyle(td).textAlign, overflow: td.scrollWidth > td.clientWidth + 1 };
      }),
      pagerInfoText: document.querySelector("[class*='paginationFooter'] .pager-info")?.textContent.trim() ?? null,
      pagerSizeSelect: rect("[class*='paginationFooter'] .pager-size select"),
      pagerActive: (() => {
        const node = document.querySelector("[class*='paginationFooter'] .pager-num.is-active");
        if (!node) return null;
        const s = getComputedStyle(node);
        return { text: node.textContent.trim(), background: s.backgroundColor, color: s.color };
      })(),
      pagerButton: (() => {
        const node = document.querySelector("[class*='paginationFooter'] .pager-controls .btn.ghost");
        if (!node) return null;
        const s = getComputedStyle(node);
        return { text: node.getAttribute("aria-label") || node.textContent.trim(), color: s.color, background: s.backgroundColor, borderColor: s.borderColor };
      })(),
      pagerBackground: style("[class*='paginationFooter']")?.backgroundColor,
      submitStyle: (() => {
        const node = document.querySelector("form[class*='raiseCard'] button[type='submit']");
        if (!node) return null;
        const s = getComputedStyle(node);
        return { background: s.backgroundColor, color: s.color, disabled: node.disabled };
      })(),
      dropzone: (() => {
        const node = document.querySelector(".document-upload-zone");
        if (!node) return null;
        const s = getComputedStyle(node);
        return {
          borderStyle: s.borderStyle,
          borderWidth: s.borderWidth,
          borderColor: s.borderColor,
          hasIcon: Boolean(node.querySelector("svg")),
        };
      })(),
      chooseButton: (() => {
        const node = document.querySelector(".document-upload-choose");
        if (!node) return null;
        const r = node.getBoundingClientRect();
        const s = getComputedStyle(node);
        return { visible: r.width > 0 && r.height > 0, w: Math.round(r.width), background: s.backgroundColor, color: s.color };
      })(),
      emptyStateParts: (() => {
        const icon = document.querySelector("[class*='emptyIcon']");
        const title = document.querySelector("[class*='emptyTitle']");
        const text = document.querySelector("[class*='emptyText']");
        const hint = document.querySelector("[class*='emptyHint']");
        return {
          icon: Boolean(icon),
          title: title?.textContent.trim() ?? null,
          titleColor: title ? getComputedStyle(title).color : null,
          text: text?.textContent.trim() ?? null,
          hint: hint?.textContent.trim() ?? null,
        };
      })(),
      mainBackground: style("main.web-content")?.backgroundColor,
      headerTitle: rect("h1.scr-title"),
      refresh: rect("header button"),
    };
  });
}

async function screenshot(page, name) {
  const file = path.join(RESULTS_DIR, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return file;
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

      // ---- Page layout ----
      const desktop = viewport.width >= 1280;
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
      // The workspace grid must reach the main content's right padding edge.
      const layoutRightGap = m.main.x + m.main.w - (m.layout.x + m.layout.w);
      assert.ok(layoutRightGap <= 60, `layout reaches the right padding edge, gap=${layoutRightGap}`);
      assert.ok(m.layout.w >= m.mainClientWidth - 2 * 60, `layout uses the available width (${m.layout.w})`);

      // ---- Header ----
      assert.ok(m.headerTitle.y >= m.main.y, "title inside main");
      assert.ok(m.refresh, "refresh button renders");

      // ---- Raise a Ticket ----
      assert.ok(m.raiseCard, "raise card renders");
      if (desktop) {
        assert.equal(m.subject.y, m.category.y, "subject and category on one row");
        assert.equal(m.subject.y, m.priority.y, "priority on the same row");
        assert.ok(m.subject.w > m.raiseCard.w * 0.22, `subject fills its column (${m.subject.w})`);
        assert.ok(m.description.y > m.subject.y, "description below the field row");
        assert.ok(m.description.w > m.raiseCard.w * 0.9, `description spans the card (${m.description.w})`);
        assert.ok(m.uploadZone, "dashed upload zone renders");
        assert.ok(m.submit.x + m.submit.w > m.raiseCard.x + m.raiseCard.w * 0.7, "submit sits bottom-right");
        // Filter fields must stay usable in the narrower left column.
        for (const [label, field] of Object.entries(m.filterFields)) {
          assert.ok(field.w >= 70, `filter ${label} keeps a usable width (${field.w})`);
        }
      } else {
        assert.ok(m.description.y > m.subject.y, "form stacks on small screens");
      }

      // ---- Your Tickets + details side by side ----
      if (desktop) {
        assert.ok(m.leftColumn.x < m.rightColumn.x, "two columns sit side by side");
        assert.ok(m.rightColumn.w > 260, `details panel keeps its width (${m.rightColumn.w})`);
        assert.ok(m.rightColumn.h > 300, `details panel keeps its height (${m.rightColumn.h})`);
        assert.ok(m.detailsCard, "details panel renders as a card");
        assert.ok(m.detailsCard.w >= m.rightColumn.w - 2, "details card fills its column");
        assert.ok(m.detailsCard.h >= m.rightColumn.h - 2, "details card fills its column height");
        assert.ok(m.emptyState, "empty state renders inside the details card");
      } else {
        assert.ok(m.rightColumn.y >= m.leftColumn.y + m.leftColumn.h - 4, "columns stack on small screens");
        assert.ok(m.detailsCard, "details panel renders when stacked");
      }

      // ---- Ticket table is not clipped ----
      assert.ok(m.tableCard.w > 0, "ticket table card renders");
      if (viewport.width >= 1024) {
        assert.ok(
          m.ticketTable.w <= m.tableCard.w + 1,
          `table fits its card without clipping (${m.ticketTable.w} > ${m.tableCard.w})`,
        );
        assert.ok(m.ticketRowHeights.length > 0, "ticket rows render");
        assert.ok(
          Math.max(...m.ticketRowHeights) <= 80,
          `table stays dense — a row must not inflate (${m.ticketRowHeights.join(",")}px)`,
        );
      } else {
        assert.ok(
          ["auto", "scroll"].includes(m.tableCardOverflowX),
          `narrow card scrolls the table instead of clipping (overflow-x=${m.tableCardOverflowX})`,
        );
      }

      // ---- Pagination footer attached to the list ----
      assert.ok(m.pager, "pagination footer always shows");
      assert.ok(m.pager.y >= m.ticketTable.y, "footer follows the table");
      // The footer is a sibling of the (scrollable) table, so it spans the
      // card, which is exactly the table width whenever the table fits.
      assert.ok(m.pager.w >= m.tableCard.w - 4, "footer spans the list card");

      // ---- Corrections requested for the reference design ----
      if (desktop) {
        const leftShare = m.leftColumn.w / (m.leftColumn.w + m.rightColumn.w);
        assert.ok(
          leftShare > 0.57 && leftShare < 0.63,
          `layout splits about 60/40 (left ${(leftShare * 100).toFixed(1)}%)`,
        );
        const fieldWidths = [m.subject.w, m.category.w, m.priority.w];
        assert.ok(
          Math.max(...fieldWidths) - Math.min(...fieldWidths) <= 12,
          `Subject/Category/Priority columns are balanced (${fieldWidths.join(",")})`,
        );
      }

      // Section heading sits on the navy page, so it must be light.
      assert.ok(m.sectionTitle, "tickets section heading renders");
      assert.equal(m.sectionTitle.color, "rgb(244, 248, 250)", "section heading is white on navy");
      assert.ok(m.sectionSub, "section subtitle renders");
      assert.equal(m.sectionSub.color, "rgb(194, 211, 220)", "section subtitle is readable on navy");
      assert.ok(m.countBadge, "ticket count badge renders");
      assert.match(m.countBadge.text, /^\d+ (Ticket|Tickets)$/, "count badge shows a ticket count");
      if (viewport.width >= 768) {
        assert.ok(
          m.countBadge.x >= m.sectionTitle.right - 2,
          `count badge sits to the right of the heading (${m.countBadge.x} >= ${m.sectionTitle.right})`,
        );
        assert.ok(
          Math.abs(
            m.countBadge.y + m.countBadge.h / 2 - (m.sectionTitle.y + m.sectionTitle.h / 2),
          ) < 8,
          "count badge shares the heading row",
        );
      }

      // Filter toolbar: one desktop row, no clipped select values.
      assert.ok(m.filterRow, "filter toolbar renders");
      assert.equal(m.filterActionButtons.length, 2, "Apply and Clear filter buttons render");
      assert.ok(!m.filterSelectTruncated, "filter select values are not truncated");
      if (viewport.width >= 1024) {
        const filterY = m.filterFields["Status"].y;
        for (const button of m.filterActionButtons) {
          assert.ok(
            Math.abs(button.y - filterY) <= 4,
            `${button.text} stays on the filter row (${button.y} vs ${filterY})`,
          );
          assert.ok(button.w > 0, `${button.text} is visible`);
        }
        assert.ok(m.filterRow.h <= 78, `filter toolbar stays a single row (${m.filterRow.h}px)`);
      }

      // Every row exposes a legible View Details action.
      assert.ok(m.viewButton, "ticket row renders an action button");
      assert.equal(m.viewButton.text, "View Details", "action is labelled View Details");
      assert.ok(m.viewButton.visible, "View Details button is visible");
      assert.equal(m.viewButton.color, "rgb(16, 72, 99)", "View Details text is legible");
      assert.equal(m.viewButton.borderColor, "rgb(16, 72, 99)", "View Details border is legible");

      // Light pagination footer with record count, page size and controls.
      assert.match(
        m.pagerInfoText ?? "",
        /Showing\s+\d+[–-]\d+\s+of\s+\d+/,
        `pager shows the record count (${m.pagerInfoText})`,
      );
      assert.ok(m.pagerSizeSelect && m.pagerSizeSelect.w > 0, "rows-per-page selector renders");
      assert.equal(m.pagerActive?.background, "rgb(16, 72, 99)", "active page control is clearly visible");
      assert.ok(m.pagerButton, "page navigation controls render");
      assert.equal(m.pagerBackground, "rgb(247, 250, 251)", "pagination footer uses a light surface");

      // Teal submit, high-contrast upload dropzone, guided empty details panel.
      assert.equal(m.submitStyle?.background, "rgb(14, 116, 144)", "submit uses the teal primary colour");
      assert.equal(m.submitStyle?.disabled, true, "submit stays disabled while required fields are empty");
      assert.equal(m.dropzone?.borderStyle, "dashed", "upload zone keeps its dashed border");
      assert.equal(m.dropzone?.borderWidth, "2px", "upload zone border is strong enough to see");
      assert.ok(m.dropzone?.hasIcon, "upload zone shows an upload icon");
      assert.ok(m.chooseButton?.visible, "Choose Files control is visible");
      assert.equal(m.chooseButton?.background, "rgb(16, 72, 99)", "Choose Files uses a strong fill");
      assert.equal(m.emptyStateParts?.title, "No ticket selected", "empty details panel has a heading");
      assert.ok((m.emptyStateParts?.text ?? "").length > 20, "empty details panel explains what to do");
      assert.ok(m.emptyStateParts?.hint, "empty details panel shows a next-step hint");
      assert.equal(m.emptyStateParts?.titleColor, "rgb(20, 44, 59)", "empty state heading is legible");

      // Column headers and cells share the same geometry.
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

  test("A: create ticket with attachment via the UI and persist it", async ({ browser, request }) => {
    const { context, page, errors } = await openSupportPage(browser, VIEWPORTS[1], login);
    const subject = `${TEST_PREFIX} UI creation`;
    const raise = page.locator("form[class*='raiseCard']");

    await raise.locator("#support-subject").fill(subject);
    await raise.getByRole("combobox", { name: "Category" }).click();
    await page.getByRole("option", { name: "Fees", exact: true }).click();
    await raise.locator("#support-body").fill(
      "Automated browser test ticket. Fee receipt download fails for Class 6.",
    );

    // Real upload through the document API.
    await raise.locator("input[type=file]").setInputFiles({
      name: "e2e-proof.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    // The backend stores uploads under a generated name, so the upload row
    // shows that stored filename rather than the browser's local one.
    const uploaded = raise.locator(".document-upload-item a").first();
    await expect(uploaded).toBeVisible();
    await expect(uploaded).toHaveAttribute("href", /\/uploads\/.+\.png$/);

    await raise.getByRole("button", { name: /Submit Ticket/ }).click();
    await expect(page.locator("text=Ticket raised")).toBeVisible();

    // Ticket appears in the list and the details panel opens on it.
    const row = page.locator("table tbody tr", { hasText: subject });
    await expect(row).toBeVisible();
    await expect(page.locator("[class*='support-thread-subject']")).toContainText(subject);
    await expect(page.locator("[class*='support-message-body']", { hasText: "Fee receipt download fails" })).toBeVisible();

    const list = await request.get(`${API_URL}/support/tickets`, { headers: authHeaders });
    const ticket = (await list.json()).find((item) => item.subject === subject);
    assert.ok(ticket, "created ticket is discoverable through the API");
    recordCreatedTicket(ticket.ticket_id, subject);

    // Reload: the ticket and its attachment survive.
    await page.reload({ waitUntil: "networkidle" });
    const reloadedRow = page.locator("table tbody tr", { hasText: subject });
    await expect(reloadedRow).toBeVisible();
    await reloadedRow.click();
    await expect(page.locator("[class*='support-thread-subject']")).toContainText(subject);
    await expect(page.locator("[class*='support-message-attachments'] a")).toBeVisible();

    assert.deepEqual(errors, [], "no browser errors during creation");
    await context.close();
  });

  test("B: search, status/category filters and sorting", async ({ browser }) => {
    const { context, page, errors } = await openSupportPage(browser, VIEWPORTS[1], login);
    const list = page.locator("[class*='ticketsSection']");
    const rows = page.locator("table tbody tr");
    const totalBefore = await rows.count();
    const fixtureId = String(fixture.ticket_id);

    // Search by subject. Older runs may have left fixtures behind, so require
    // at least one match and that every visible row matches the query.
    await list.getByRole("searchbox", { name: "Search tickets" }).fill("fixture");
    assert.ok((await rows.count()) >= 1, "subject search finds the fixture");
    for (const text of await rows.allInnerTexts()) assert.match(text, /fixture/i);

    // Clear, then search by ticket id.
    await list.getByRole("searchbox", { name: "Search tickets" }).fill("");
    await list.getByRole("searchbox", { name: "Search tickets" }).fill(fixtureId);
    // The search is a case-insensitive substring match over subject and id, so
    // a short numeric id can also occur inside another subject's text. Assert
    // the fixture's own row is surfacing rather than assuming a single hit.
    await expect(page.locator("table tbody tr", { hasText: `#${fixtureId}` })).toBeVisible();

    await list.getByRole("button", { name: /Clear Filters/ }).click();
    await expect(rows).toHaveCount(totalBefore);

    // Category filter.
    await list.getByRole("combobox", { name: "Category" }).click();
    await page.getByRole("option", { name: "General", exact: true }).click();
    for (const text of await rows.allInnerTexts()) assert.match(text, /General/);
    assert.ok((await rows.count()) >= 1, "category filter keeps the fixture");

    await list.getByRole("button", { name: /Clear Filters/ }).click();
    await expect(rows).toHaveCount(totalBefore);

    // Status filter (all seeded and test tickets are Open).
    await list.getByRole("combobox", { name: "Status" }).click();
    await page.getByRole("option", { name: "Open", exact: true }).click();
    for (const text of await rows.allInnerTexts()) assert.match(text, /Open/);

    await list.getByRole("button", { name: /Clear Filters/ }).click();

    // Sorting flips which ticket is first.
    const newestFirst = await rows.first().locator("td").first().innerText();
    await list.getByRole("combobox", { name: "Sort by" }).click();
    await page.getByRole("option", { name: "Oldest", exact: true }).click();
    const oldestFirst = await rows.first().locator("td").first().innerText();
    assert.notEqual(newestFirst, oldestFirst, "sort order changes the first row");

    assert.deepEqual(errors, [], "no browser errors during filters");
    await context.close();
  });

  test("C: selecting a ticket shows the full conversation", async ({ browser }) => {
    const { context, page, errors } = await openSupportPage(browser, VIEWPORTS[1], login);
    const row = page.locator("table tbody tr", { hasText: fixture.subject });
    await row.click();
    await expect(row).toHaveClass(/selectedRow/);

    const details = page.locator("[class*='detailsCard']");
    await expect(details).toContainText("Ticket Details");
    await expect(details.locator("[class*='support-thread-subject']")).toContainText(fixture.subject);
    await expect(details.locator("[class*='support-thread-meta']")).toContainText(`#${fixture.ticket_id}`);
    await expect(details.locator("[class*='support-thread-meta']")).toContainText("Blue Horizon");
    await expect(details.locator(".pill").first()).toContainText(/Open|In progress|Awaiting|Resolved|Closed/);
    await expect(details.locator("[class*='support-message']")).not.toHaveCount(0);
    // Sender name and timestamp come from the real message record.
    await expect(details.locator("[class*='support-message-meta'] b").first()).toContainText("blue.horizon");
    await expect(details.locator("[class*='support-message-meta'] span").first()).not.toBeEmpty();
    await expect(details.locator("[class*='support-message-attachments'] a").first()).toBeVisible();
    // Reply controls.
    await expect(details.locator("textarea").first()).toBeVisible();
    await expect(details.getByRole("button", { name: /Send reply/ })).toBeVisible();
    await expect(details.locator("input[type=file]")).toBeAttached();

    assert.deepEqual(errors, [], "no browser errors while reading a ticket");
    await context.close();
  });

  test("D: reply appears in the thread and survives a reload", async ({ browser }) => {
    const { context, page, errors } = await openSupportPage(browser, VIEWPORTS[1], login);
    await page.locator("table tbody tr", { hasText: fixture.subject }).click();

    const details = page.locator("[class*='detailsCard']");
    const replyText = `${TEST_PREFIX} reply ${Date.now()}`;
    await details.locator("textarea").first().fill(replyText);
    await details.getByRole("button", { name: /Send reply/ }).click();
    await expect(page.locator("text=Reply sent")).toBeVisible();
    await expect(details.locator("[class*='support-message-body']", { hasText: replyText })).toBeVisible();

    await page.reload({ waitUntil: "networkidle" });
    await page.locator("table tbody tr", { hasText: fixture.subject }).click();
    await expect(
      page.locator("[class*='detailsCard'] [class*='support-message-body']", { hasText: replyText }),
    ).toBeVisible();

    assert.deepEqual(errors, [], "no browser errors while replying");
    await context.close();
  });

  test("E: attachment links are served and invalid uploads are rejected", async ({ browser }) => {
    const { context, page, errors } = await openSupportPage(browser, VIEWPORTS[1], login);
    await page.locator("table tbody tr", { hasText: fixture.subject }).click();
    const details = page.locator("[class*='detailsCard']");
    const link = details.locator("[class*='support-message-attachments'] a").first();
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
    const raise = page.locator("form[class*='raiseCard']");
    const fileInput = raise.locator("input[type=file]");
    const accept = await fileInput.getAttribute("accept");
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
    const list = page.locator("[class*='ticketsSection']");
    const rows = page.locator("table tbody tr");
    const pager = page.locator("[class*='paginationFooter']");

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
    await expect(pager.locator(".pager-info")).toContainText(`Showing 6–`);
    await expect(pager.getByRole("button", { name: "Previous page" })).toBeEnabled();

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
    await list.getByRole("searchbox", { name: "Search tickets" }).fill("E2E Contact Support");
    await expect(pager.locator(".pager-info")).toContainText("Showing 1–");
    const filteredTotal = Number((await pager.locator(".pager-info").innerText()).match(/of (\d+)/)[1]);
    assert.ok(filteredTotal >= 6, `filtered count reflects the test tickets (${filteredTotal})`);

    assert.deepEqual(errors, [], "no browser errors during pagination");
    await context.close();
  });
});
