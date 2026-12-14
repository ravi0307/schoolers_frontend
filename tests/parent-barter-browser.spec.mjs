import { expect, test } from "@playwright/test";

const PARENT = {
  userId: 3,
  linkedPersonId: 3,
  role: "parent",
  username: "demo.guardian",
  displayName: "Demo Guardian",
  name: "Demo Guardian",
  schoolId: 1,
};

const CHILD = { student_id: 26, name: "Aarav Sharma", admission_no: "BHA-026" };

const SENT_REQUEST = {
  request_id: 11,
  item_title: "Sent Textbook",
  status: "pending",
  request_type: "purchase",
  created_at: "2026-11-20T09:00:00",
  latest_update: "Pending",
  offered_price: 120,
  counter_price: null,
  seller_name: "Other Parent",
};

const LISTING = {
  listing_id: 77,
  title: "Maths textbook",
  description: "Class III maths book",
  category: "books_stationery",
  condition: "good",
  listing_type: "sale",
  price_amount: 250,
  status: "active",
  created_at: "2026-11-20T09:00:00",
  school_name: "Test School",
  seller_name: "Other Parent",
  is_favourite: false,
  is_own: false,
  images: [],
};

const EXCHANGE_LISTING = {
  ...LISTING,
  listing_id: 78,
  title: "Science textbook",
  listing_type: "exchange",
  exchange_item: "Maths textbook",
};

const EXCHANGE_INVENTORY = {
  ...LISTING,
  listing_id: 88,
  title: "My science book",
  listing_type: "exchange",
  status: "active",
};

async function installApiFixtures(page, overrides = {}) {
  await page.addInitScript((user) => {
    localStorage.setItem("schoolers_access_token", "barter-browser-token");
    localStorage.setItem("schoolers_refresh_token", "barter-browser-refresh");
    localStorage.setItem("schoolers_user", JSON.stringify(user));
  }, PARENT);

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const respond = (body, status = 200) => route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body),
    });

    if (path.endsWith("/auth/me")) {
      return respond({
        user_id: PARENT.userId,
        role: "parent",
        username: PARENT.username,
        display_name: PARENT.displayName,
        email: "parent@example.test",
        school_name: "Test School",
        school_logo_url: null,
        linked_person_id: PARENT.linkedPersonId,
      });
    }
    if (path.endsWith("/parents/me/children")) return respond([CHILD]);
    if (path.includes("/barter/summary")) {
      return respond({
        school_name: "Test School",
        available_items: 1,
        my_active_listings: 1,
        my_pending_requests: 1,
        completed_exchanges: 0,
      });
    }
    if (path.includes("/barter/favourites")) {
      return request.method() === "GET" ? respond([]) : respond({});
    }
    if (path.includes("/barter/my-listings")) {
      const result = await overrides.myListings?.({ request, url }) ?? {
        body: { items: [], total: 0 },
      };
      return respond(result.body, result.status);
    }
    if (path.includes("/barter/requests/sent")) {
      const result = await overrides.sent?.({ request, url }) ?? { body: { items: [], total: 0 } };
      return respond(result.body, result.status);
    }
    if (path.includes("/barter/requests/received")) {
      const result = await overrides.received?.({ request, url }) ?? { body: { items: [], total: 0 } };
      return respond(result.body, result.status);
    }
    if (/\/barter\/listings\/\d+$/.test(path)) {
      const result = await overrides.listingDetail?.({ request, url }) ?? { body: LISTING };
      return respond(result.body, result.status);
    }
    if (path.includes("/barter/listings")) {
      const result = await overrides.listings?.({ request, url }) ?? {
        body: { items: [], total: 0 },
      };
      return respond(result.body, result.status);
    }
    if (path.includes("/notifications")) {
      return respond({ items: [], total: 0, page: 1, total_pages: 1 });
    }
    return respond(request.method() === "GET" ? {} : {});
  });
}

test("failed Received fetch does not relabel Sent rows or show Sent actions", async ({ page }) => {
  await installApiFixtures(page, {
    sent: () => ({ body: { items: [SENT_REQUEST], total: 1 } }),
    received: () => ({ status: 500, body: { detail: "Received requests unavailable" } }),
  });

  await page.goto("/parent/barter");
  await page.getByRole("tab", { name: "My Requests" }).click();
  await expect(page.getByText("Sent Textbook")).toBeVisible();

  await page.getByRole("tab", { name: "Requests Received" }).click();
  await expect(page.getByText("Received requests unavailable")).toBeVisible();
  await expect(page.getByText("Sent Textbook")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Withdraw" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Accept", exact: true })).toHaveCount(0);
});

test("a failed marketplace page clears the previous page's cards", async ({ page }) => {
  await installApiFixtures(page, {
    listings: ({ url }) => {
      const currentPage = Number(url.searchParams.get("page") || 1);
      if (currentPage === 1) {
        return {
          body: {
            items: [{ ...LISTING, listing_id: 101, title: "Page One Textbook" }],
            total: 24,
          },
        };
      }
      return { status: 500, body: { detail: "Second page unavailable" } };
    },
  });

  await page.goto("/parent/barter");
  await expect(page.getByText("Page One Textbook")).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("Second page unavailable")).toBeVisible();
  await expect(page.getByText("Page One Textbook")).toHaveCount(0);
});

test("All types removes the listing-type restriction of a quick tab", async ({ page }) => {
  const listingTypes = [];
  await installApiFixtures(page, {
    listings: ({ url }) => {
      listingTypes.push(url.searchParams.get("listing_type"));
      return { body: { items: [], total: 0 } };
    },
  });

  await page.goto("/parent/barter");
  await page.getByRole("tab", { name: "For Sale" }).click();
  await expect.poll(() => listingTypes.at(-1)).toBe("sale");

  await page.getByLabel("Listing Type").selectOption("all");
  await expect.poll(() => listingTypes.at(-1)).toBe(null);
});

test("favourite action stays disabled when its detail refetch fails", async ({ page }) => {
  // StrictMode mounts effects twice in dev, so keep the initial detail fetches
  // successful and fail only the refetch caused by the favourite mutation.
  let failDetail = false;
  await installApiFixtures(page, {
    listings: () => ({ body: { items: [LISTING], total: 1 } }),
    listingDetail: () => failDetail
      ? { status: 500, body: { detail: "Detail refresh failed" } }
      : { body: LISTING },
  });

  await page.goto("/parent/barter");
  await page.getByRole("button", { name: "View Details" }).click();
  const save = page.getByRole("dialog").getByRole("button", { name: "Save Listing" });
  await expect(save).toBeEnabled();
  failDetail = true;
  await save.click();
  await expect(page.getByText("Detail refresh failed")).toBeVisible();
  await expect(save).toBeDisabled();
});

test("exchange inventory failures are shown and retryable beside the selector", async ({ page }) => {
  let failMyListings = true;
  await installApiFixtures(page, {
    listings: () => ({ body: { items: [EXCHANGE_LISTING], total: 1 } }),
    listingDetail: () => ({ body: EXCHANGE_LISTING }),
    myListings: () => failMyListings
      ? { status: 500, body: { detail: "Exchange inventory unavailable" } }
      : { body: { items: [EXCHANGE_INVENTORY], total: 1 } },
  });

  await page.goto("/parent/barter");
  await page.getByRole("button", { name: "View Details" }).click();
  const dialog = page.getByRole("dialog");

  await expect(dialog.getByText("Exchange inventory unavailable")).toBeVisible();
  const selector = dialog.getByRole("combobox", { name: "Select one of my listings" });
  await expect(selector).toBeDisabled();
  await expect(selector.locator("option")).toHaveCount(1);
  await expect(selector.locator("option")).toHaveText("Inventory unavailable");
  await expect(dialog.getByRole("button", { name: "Propose Exchange" })).toBeDisabled();

  failMyListings = false;
  await dialog.getByRole("button", { name: "Retry" }).click();
  await expect(dialog.getByText("Exchange inventory unavailable")).toHaveCount(0);
  await expect(selector).toBeEnabled();
  await selector.selectOption("88");
  await expect(dialog.getByRole("button", { name: "Propose Exchange" })).toBeEnabled();
});

test("cancelling a pending image upload does not create unrevoked blob previews", async ({ page }) => {
  await page.addInitScript(() => {
    const createObjectURL = URL.createObjectURL.bind(URL);
    window.__createdFilePreviews = [];
    URL.createObjectURL = (value) => {
      if (typeof File !== "undefined" && value instanceof File) {
        window.__createdFilePreviews.push(value.name);
      }
      return createObjectURL(value);
    };
  });
  await installApiFixtures(page);

  let uploadStarted = false;
  let uploadFinished = false;
  let releaseUpload;
  const uploadGate = new Promise((resolve) => {
    releaseUpload = resolve;
  });
  await page.route("**/api/v1/barter/images", async (route) => {
    uploadStarted = true;
    await uploadGate;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([{ image_id: 9, file_url: "https://example.test/9.png" }]),
    });
    uploadFinished = true;
  });

  await page.goto("/parent/barter");
  await page.getByRole("button", { name: "Create Listing" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Upload listing images").setInputFiles({
    name: "pending-upload.png",
    mimeType: "image/png",
    buffer: Buffer.from("fake-image-bytes"),
  });
  await expect.poll(() => uploadStarted).toBe(true);
  await expect(dialog.getByText("Uploading images…")).toBeVisible();

  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  releaseUpload();
  await expect.poll(() => uploadFinished).toBe(true);
  await page.waitForTimeout(100);

  expect(await page.evaluate(() => window.__createdFilePreviews)).toEqual([]);
});

test("barter and notifications render at desktop and mobile widths without JS errors", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("favicon")) {
      errors.push(message.text());
    }
  });
  await installApiFixtures(page);

  for (const path of ["/parent/barter", "/parent/notifications"]) {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    }
  }

  expect(errors).toEqual([]);
});

test("shared action buttons retain a visible disabled treatment", async ({ page }) => {
  await installApiFixtures(page);
  await page.goto("/parent/barter");

  const createListing = page.getByRole("button", { name: "Create Listing" }).first();
  await createListing.evaluate((button) => {
    button.disabled = true;
  });
  await expect(createListing).toBeDisabled();
  await expect.poll(() => createListing.evaluate((button) => getComputedStyle(button).opacity)).toBe("0.6");
});
