import { expect, test } from "@playwright/test";

/**
 * Support drawer behaviour, exercised in the real app.
 *
 * The support API is fully mocked through Playwright routes, so these tests
 * run the actual MasterSupport page, drawers, upload component and toast
 * stack with no backend. Upload responses can be held back to reproduce slow
 * batches, and the external file host is aborted the way a CORS refusal
 * looks to the browser. The Vite dev server serves development React, so
 * Strict Mode's effect replay is active — exactly the environment where the
 * liveness and upload-ordering regressions appeared.
 */

const API = "**/api/v1/**";

let ticketState;
const uploadHolds = []; // { promise, reject } per upload request index

const TICKET = {
  ticket_id: 101,
  subject: "E2E drawer regression ticket",
  status: "Open",
  school_id: 1,
  school_name: "Blue Horizon Academy",
  created_at: "2026-12-09T10:00:00Z",
  updated_at: "2026-12-09T10:00:00Z",
  messages: [
    {
      message_id: 1,
      author_role: "admin",
      author_name: "School Admin",
      body: "The projector in room 4 stopped working.",
      attachments: ["https://files.example.com/projector-report.pdf"],
      created_at: "2026-12-09T10:00:00Z",
    },
  ],
};

const SECOND_TICKET = {
  ...TICKET,
  ticket_id: 102,
  subject: "E2E second ticket",
  status: "In progress",
  messages: [],
};

function holdUpload(index) {
  let release;
  const done = new Promise((resolve) => {
    release = resolve;
  });
  uploadHolds[index] = { promise: done, release };
  return done;
}

function releaseUploads() {
  while (uploadHolds.length) {
    uploadHolds.shift().release();
  }
}

function files(count, offset = 0) {
  return Array.from({ length: count }, (_, i) => ({
    name: `batch-file-${offset + i + 1}.pdf`,
    mimeType: "application/pdf",
    buffer: Buffer.from("e2e attachment bytes"),
  }));
}

async function mockApi(page) {
  const calls = {
    ticketList: 0,
    statusPatches: [],
    messages: [],
    uploads: [],
  };

  // Simulate a cross-origin file host that never grants read access: the
  // browser reports this exactly like a CORS refusal.
  await page.route("https://files.example.com/**", (route) => route.abort("failed"));

  await page.route(API, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();

    if (path === "/api/v1/support/tickets" && method === "GET") {
      calls.ticketList += 1;
      return route.fulfill({ json: [ticketState, SECOND_TICKET] });
    }

    const ticketMatch = path.match(/^\/api\/v1\/support\/tickets\/(\d+)$/);
    if (ticketMatch && method === "GET") {
      return route.fulfill({ json: ticketState });
    }
    if (/^\/api\/v1\/support\/tickets\/\d+\/status$/.test(path) && method === "PATCH") {
      const body = request.postDataJSON();
      calls.statusPatches.push(body);
      ticketState = { ...ticketState, status: body.status };
      return route.fulfill({ json: ticketState });
    }
    if (/\/events$/.test(path) && method === "GET") {
      return route.fulfill({ json: [] });
    }
    if (/\/messages$/.test(path) && method === "POST") {
      calls.messages.push(request.postDataJSON());
      return route.fulfill({
        json: {
          message_id: 99,
          ...request.postDataJSON(),
          author_role: "master",
          author_name: "Support Team",
          created_at: new Date().toISOString(),
        },
      });
    }
    if (path === "/api/v1/schools/1/documents/upload" && method === "POST") {
      const index = calls.uploads.length;
      calls.uploads.push(index);
      const entry = uploadHolds[index];
      if (entry?.promise) await entry.promise;
      return route.fulfill({
        json: { url: `/api/v1/support/tickets/101/attachments/upload-${index + 1}.pdf` },
      });
    }
    if (path === "/api/v1/auth/me" && method === "GET") {
      return route.fulfill({
        json: {
          username: "master.admin",
          display_name: "Master Admin",
          school_name: "Blue Horizon Academy",
          features: {},
        },
      });
    }
    return route.fulfill({ json: {} });
  });

  return calls;
}

test.beforeEach(() => {
  ticketState = JSON.parse(JSON.stringify(TICKET));
  uploadHolds.length = 0;
});

async function openTicket(page) {
  const row = page.locator("tbody tr").first();
  await row.getByRole("button", { name: "View" }).click();
  const dialog = page.getByRole("dialog", { name: "Support Ticket" });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function attach(page, batch) {
  await page.locator('form input[type="file"]').first().setInputFiles(batch);
}

test("a status save completes even after Strict Mode's effect replay", async ({ page }) => {
  const calls = await mockApi(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      "schoolers_user",
      JSON.stringify({ userId: 1, role: "master", schoolId: 1, username: "master.admin" }),
    );
    localStorage.setItem("schoolers_access_token", "e2e-token");
  });

  await page.goto("/master/support");
  await expect(page.getByText("E2E drawer regression ticket")).toBeVisible();

  await page.getByRole("button", { name: "Update status of ticket 101" }).click();
  const dialog = page.getByRole("dialog", { name: "Update Ticket Status" });
  await expect(dialog).toBeVisible();

  await dialog.locator("#support-next-status").selectOption("In progress");
  await dialog.getByRole("button", { name: "Update Status" }).click();

  // The completion must run after Strict Mode replays the mount cleanup: the
  // drawer closes itself instead of staying stuck on "Updating…".
  await expect(dialog).toBeHidden();
  expect(calls.statusPatches).toEqual([{ status: "In progress" }]);
  // The queue updated with the change; verify by checking ticket 101's status pill
  // displays "In progress" (not just visibility, which would pass with stale "Open").
  await expect(
    page.getByRole("button", { name: "Update status of ticket 101" })
      .locator("span.pill")
  ).toHaveText("In progress");
  await expect(page.getByText("Ticket moved to In progress")).toBeVisible();
});

test("two upload batches finishing out of order keep every file", async ({ page }) => {
  const calls = await mockApi(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      "schoolers_user",
      JSON.stringify({ userId: 1, role: "master", schoolId: 1, username: "master.admin" }),
    );
    localStorage.setItem("schoolers_access_token", "e2e-token");
  });

  await page.goto("/master/support");
  const dialog = await openTicket(page);

  // Hold the first upload before attaching batch A. Due to sequential upload,
  // the second file waits while the first is held. After tab switch and
  // attaching batch B, batch B's uploads complete first, then batch A completes.
  holdUpload(0);

  // Batch A: two files. First upload starts immediately but is held.
  await attach(page, files(2));
  await expect.poll(() => calls.uploads.length).toBe(1);

  // Switch tabs and back: the uploader remounts. Batch B files will get
  // upload indices 1, 2, 3 and start immediately since upload 1 is not held.
  await dialog.getByRole("tab", { name: "Details" }).click();
  await dialog.getByRole("tab", { name: "Conversation" }).click();

  // Batch B: three files that finish first (indices 1, 2, 3).
  await attach(page, files(3, 2));
  // Upload-4.pdf comes from index 3 (4th upload total).
  await expect(page.getByText("upload-4.pdf")).toBeVisible();

  // Now batch A lands. It must append, not overwrite the newer list.
  releaseUploads();
  // Upload-1.pdf (index 0) completes, then upload-5.pdf (index 4, the second batch A file).
  await expect(page.getByText("upload-5.pdf")).toBeVisible();

  await page.locator("#support-drawer-reply").fill("All five files attached.");
  await dialog.getByRole("button", { name: "Send Reply" }).click();

  await expect.poll(() => calls.messages.length).toBe(1);
  const sent = calls.messages[0].attachments;
  expect(sent).toHaveLength(5);
  expect([...sent].sort()).toEqual(
    [1, 2, 3, 4, 5].map((n) => `/api/v1/support/tickets/101/attachments/upload-${n}.pdf`),
  );
});

test("closing the drawer with a pending upload asks before discarding", async ({ page }) => {
  const calls = await mockApi(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      "schoolers_user",
      JSON.stringify({ userId: 1, role: "master", schoolId: 1, username: "master.admin" }),
    );
    localStorage.setItem("schoolers_access_token", "e2e-token");
  });

  await page.goto("/master/support");
  const dialog = await openTicket(page);

  // A two-file batch with an empty reply: the only "unsaved work" is the
  // upload itself. Since DocumentUpload processes files sequentially, holding
  // the first request prevents the second from starting.
  holdUpload(0);
  holdUpload(1);
  await attach(page, files(2));
  await expect.poll(() => calls.uploads.length).toBe(1);

  let dialogMessage = null;
  page.once("dialog", (confirmation) => {
    dialogMessage = confirmation.message();
    confirmation.dismiss();
  });
  await page.keyboard.press("Escape");

  // The prompt appeared and declining kept the drawer (and draft) open.
  expect(dialogMessage).toContain("Discard");
  await expect(page.locator("#support-drawer-reply")).toBeVisible();

  // The operator lets the files finish and sends them.
  releaseUploads();
  await expect(page.getByText("upload-2.pdf")).toBeVisible();
  await page.locator("#support-drawer-reply").fill("Both files attached.");
  await dialog.getByRole("button", { name: "Send Reply" }).click();
  await expect.poll(() => calls.messages.length).toBe(1);
  expect(calls.messages[0].attachments).toHaveLength(2);
});

test("an external attachment that refuses cross-origin reads explains the limitation", async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      "schoolers_user",
      JSON.stringify({ userId: 1, role: "master", schoolId: 1, username: "master.admin" }),
    );
    localStorage.setItem("schoolers_access_token", "e2e-token");
  });

  await page.goto("/master/support");
  await openTicket(page);

  await page.getByRole("button", { name: "Download projector-report.pdf" }).click();
  await expect(page.locator(".toast")).toContainText("doesn't allow in-app downloads");
});

test("an oversized second batch is rejected before any upload", async ({ page }) => {
  const calls = await mockApi(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      "schoolers_user",
      JSON.stringify({ userId: 1, role: "master", schoolId: 1, username: "master.admin" }),
    );
    localStorage.setItem("schoolers_access_token", "e2e-token");
  });

  await page.goto("/master/support");
  const dialog = await openTicket(page);

  // Seven attachments are accepted.
  await attach(page, files(7));
  await expect(page.getByText("upload-7.pdf")).toBeVisible();
  expect(calls.uploads.length).toBe(7);

  // A second batch of four would push the reply past the backend's ten.
  await attach(page, files(4, 7));
  await expect(page.locator(".toast")).toContainText("You can attach 3 more files");
  // The rejected selection never reached the server.
  expect(calls.uploads.length).toBe(7);

  // The remaining three slots still work, and the reply carries exactly ten.
  await attach(page, files(3, 11));
  await expect(page.getByText("upload-10.pdf")).toBeVisible();
  await page.locator("#support-drawer-reply").fill("Ten files, exactly at the limit.");
  await dialog.getByRole("button", { name: "Send Reply" }).click();
  await expect.poll(() => calls.messages.length).toBe(1);
  expect(calls.messages[0].attachments).toHaveLength(10);
});
