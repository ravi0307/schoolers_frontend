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

const CHILDREN = [
  { student_id: 10, name: "Aarav Sharma", class_id: 1, class_name: "Grade 6" },
  { student_id: 11, name: "Neha Sharma", class_id: 1, class_name: "Grade 6" },
];

const CATEGORIES = [
  { category_id: 1, name: "School Events" },
  { category_id: 2, name: "Sports Day" },
];
const YEARS = [{ year_id: 1, name: "2025-26" }];

const ALBUMS = [
  {
    album_id: 1,
    title: "Annual Day 2026",
    description: "Photos from the school annual day.",
    category_id: 1,
    category_name: "School Events",
    cover_url: "/api/v1/media/files/cover.jpg?expires=1&token=preview",
    event_date: "2026-11-20",
    published_at: "2026-11-21T09:00:00",
    photo_count: 2,
    video_count: 1,
    media_count: 3,
  },
  {
    album_id: 2,
    title: "Sports Day",
    description: "Highlights from the sports field.",
    category_id: 2,
    category_name: "Sports Day",
    cover_url: null,
    event_date: "2026-10-14",
    published_at: "2026-10-15T09:00:00",
    photo_count: 1,
    video_count: 0,
    media_count: 1,
  },
];

const MEDIA = [
  {
    media_id: 1,
    title: "Annual Day Photos",
    description: "Class 6 on stage.",
    media_kind: "image",
    preview_url: "/api/v1/media/files/annual.jpg?expires=1&token=preview",
    thumbnail_url: "/api/v1/media/files/annual-thumb.jpg?expires=1&token=preview",
    album_id: 1,
    album_title: "Annual Day 2026",
    category_name: "School Events",
    event_date: "2026-11-20",
    published_at: "2026-11-21T09:00:00",
    duration_seconds: null,
    allow_download: true,
    child_activity_count: 1,
  },
  {
    media_id: 2,
    title: "Annual Day Video",
    description: "The full performance.",
    media_kind: "video",
    preview_url: "/api/v1/media/files/annual.mp4?expires=1&token=preview",
    thumbnail_url: "/api/v1/media/files/annual-thumb.jpg?expires=1&token=preview",
    album_id: 1,
    album_title: "Annual Day 2026",
    category_name: "School Events",
    event_date: "2026-11-20",
    published_at: "2026-11-21T10:00:00",
    duration_seconds: 154,
    allow_download: true,
    child_activity_count: 1,
  },
  {
    media_id: 3,
    title: "Sports Day Highlights",
    description: "The relay race.",
    media_kind: "image",
    preview_url: "/api/v1/media/files/sports.jpg?expires=1&token=preview",
    thumbnail_url: null,
    album_id: 2,
    album_title: "Sports Day",
    category_name: "Sports Day",
    event_date: "2026-10-14",
    published_at: "2026-10-15T09:00:00",
    duration_seconds: null,
    allow_download: false,
    child_activity_count: 0,
  },
];

const ACTIVITIES = [
  {
    media: MEDIA[0],
    album: ALBUMS[0],
    student_id: CHILDREN[0].student_id,
    event_date: "2026-11-20",
  },
];

const GIF = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64",
);

function pageOf(items) {
  return { items, total: items.length, page: 1, page_size: 12, total_pages: 1 };
}

async function chooseSelect(page, id, label) {
  await page.locator(`#${id}`).click();
  await page.getByRole("option", { name: label, exact: true }).click();
}

async function openCardMenu(page, title, action) {
  await page.getByRole("button", { name: `Actions for ${title}` }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

async function openFilters(page) {
  const toggle = page.getByRole("button", { name: "Filters" });
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
}

async function installApiFixtures(page, overrides = {}) {
  const requests = [];
  await page.addInitScript((user) => {
    localStorage.setItem("schoolers_access_token", "gallery-browser-token");
    localStorage.setItem("schoolers_refresh_token", "gallery-browser-refresh");
    localStorage.setItem("schoolers_user", JSON.stringify(user));
  }, PARENT);

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    requests.push({ method: request.method(), path, query: Object.fromEntries(url.searchParams) });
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
    if (path.includes("/parents/me/children")) return respond(overrides.children || CHILDREN);
    if (path.includes("/notifications")) {
      return respond({ items: [], total: 0, page: 1, total_pages: 1, count: 0 });
    }
    if (path.includes("/media/files/")) {
      return route.fulfill({ status: 200, contentType: "image/gif", body: GIF });
    }
    if (path.endsWith("/media/parent/gallery/summary")) {
      return respond(overrides.summary || {
        total_photos: 2,
        total_videos: 1,
        total_albums: 2,
        recently_added: 1,
      });
    }
    if (path.endsWith("/media/parent/gallery/categories")) return respond(CATEGORIES);
    if (path.endsWith("/media/parent/gallery/academic-years")) return respond(YEARS);
    if (path.endsWith("/media/parent/gallery/albums")) {
      const isChoiceRequest = url.searchParams.get("page_size") === "60" && overrides.albumChoices;
      let items = isChoiceRequest ? overrides.albumChoices : (overrides.albums || ALBUMS);
      if (url.searchParams.get("search")) {
        items = items.filter((album) =>
          album.title.toLowerCase().includes(url.searchParams.get("search").toLowerCase()));
      }
      return respond(pageOf(items));
    }
    if (path.includes("/media/parent/gallery/albums/")) {
      const albumId = Number(path.split("/").pop());
      const album = overrides.albumDetail || ALBUMS.find((entry) => entry.album_id === albumId);
      return album ? respond(album) : route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    }
    if (path.includes("/media/parent/gallery/children/")) {
      const studentId = Number(path.split("/")[7]);
      if (overrides.activityHandler) return respond(overrides.activityHandler(url, studentId));
      return respond(pageOf(studentId === CHILDREN[0].student_id ? ACTIVITIES : []));
    }
    if (path.endsWith("/reports")) {
      if (overrides.reportHandler) return overrides.reportHandler(route, request);
      return respond({
        report_id: 9,
        media_id: Number(path.split("/")[7]),
        reason: JSON.parse(request.postData() || "{}").reason,
        description: null,
        status: "open",
        created_at: "2026-11-28T09:00:00",
        duplicate: false,
      });
    }
    if (path.endsWith("/download")) {
      return route.fulfill({ status: 200, contentType: "image/jpeg", body: Buffer.from("gallery-image") });
    }
    if (path.match(/\/media\/parent\/gallery\/media\/\d+$/)) {
      const mediaId = Number(path.split("/").pop());
      const media = MEDIA.find((entry) => entry.media_id === mediaId);
      return media ? respond(media) : route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    }
    if (path.endsWith("/media/parent/gallery")) {
      let items = overrides.media || MEDIA;
      const type = url.searchParams.get("media_type");
      const albumId = url.searchParams.get("album_id");
      const search = url.searchParams.get("search");
      if (type) items = items.filter((item) => item.media_kind === type);
      if (albumId) items = items.filter((item) => String(item.album_id) === String(albumId));
      if (search) {
        items = items.filter((item) =>
          `${item.title} ${item.description}`.toLowerCase().includes(search.toLowerCase()));
      }
      return respond(pageOf(items));
    }
    if (path.endsWith("/academic-years") || path.endsWith("/holidays")) return respond([]);
    return respond({});
  });

  return requests;
}

test("parent gallery shows real published media with no staff controls", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const requests = await installApiFixtures(page);

  await page.goto("/parent/gallery");
  await expect(page.getByRole("heading", { level: 1, name: "Gallery" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "All Media" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Albums" })).toBeVisible();
  await expect(page.getByText("Recent Photos & Videos")).toBeVisible();
  await expect(page.getByRole("button", { name: "Open Annual Day Photos" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open album Annual Day 2026" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Upload/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Delete/ })).toHaveCount(0);
  await expect(page.locator("#gallery-child-context")).toHaveCount(0);

  expect(requests.some((entry) => entry.path === "/api/v1/media")).toBe(false);
  expect(requests.some((entry) => entry.path.includes("/media/parent/gallery/summary"))).toBe(true);
  expect(errors).toEqual([]);
});

test("search, media type and album filters reach the parent API", async ({ page }) => {
  const requests = await installApiFixtures(page);
  await page.goto("/parent/gallery");

  await page.locator("#gallery-search").fill("Video");
  await page.locator("#gallery-search").press("Enter");
  await expect(page.getByRole("button", { name: "Open Annual Day Video" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open Annual Day Photos" })).toHaveCount(0);

  await openFilters(page);
  await chooseSelect(page, "gallery-type", "Photos");
  await expect(page.getByText("No photos and videos match your filters.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByRole("button", { name: "Open Annual Day Photos" })).toBeVisible();

  await openFilters(page);
  await chooseSelect(page, "gallery-album", "Sports Day");
  await expect(page.getByRole("button", { name: "Open Sports Day Highlights" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Sports Day" })).toBeVisible();

  const galleryQueries = requests
    .filter((entry) => entry.path === "/api/v1/media/parent/gallery" && entry.query.search)
    .map((entry) => entry.query.search);
  expect(galleryQueries).toContain("Video");
});

test("album cards open the album filter instead of a staff editor", async ({ page }) => {
  const requests = await installApiFixtures(page);
  await page.goto("/parent/gallery");
  await page.getByRole("tab", { name: "Albums" }).click();
  await expect(page.getByRole("heading", { name: "Albums & Events" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "All Albums" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open album Annual Day 2026" })).toBeVisible();
  // Filter controls are hidden in album view
  for (const id of ["gallery-type", "gallery-album", "gallery-child-filter"]) {
    await expect(page.locator(`#${id}`)).toHaveCount(0);
  }
  for (const id of [
    "gallery-search",
    "gallery-category",
    "gallery-year",
    "gallery-from",
    "gallery-to",
    "gallery-sort",
  ]) {
    await expect(page.locator(`#${id}`)).toBeVisible();
  }

  await page.getByRole("button", { name: "Open album Annual Day 2026" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Annual Day 2026" })).toBeVisible();
  await expect(page.getByText("Showing Annual Day 2026")).toBeVisible();
  expect(requests.some((entry) =>
    entry.path === "/api/v1/media/parent/gallery" && entry.query.album_id === "1")).toBe(true);
});

test("media details download through the API and reports use allow-listed reasons", async ({ page }) => {
  const requests = await installApiFixtures(page);
  await page.goto("/parent/gallery");

  await openCardMenu(page, "Annual Day Photos", "Download");
  await expect(page.getByText("Download started")).toBeVisible();
  expect(requests.some((entry) => entry.path === "/api/v1/media/parent/gallery/media/1/download")).toBe(true);

  await openCardMenu(page, "Annual Day Photos", "Report");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCount(1);
  await expect(dialog.getByRole("heading", { name: "Report Media" })).toBeVisible();
  await dialog.locator("#gallery-report-reason").selectOption("privacy");
  await dialog.locator("#gallery-report-description").fill("Please check this photo.");
  await dialog.getByRole("button", { name: "Submit Report" }).click();
  await expect(page.getByText("Thank you. Your report was sent to the school.")).toBeVisible();
  const report = requests.find((entry) => entry.path.endsWith("/reports"));
  expect(report?.method).toBe("POST");

  await openCardMenu(page, "Annual Day Photos", "View details");
  const details = page.getByRole("dialog");
  await expect(details.getByRole("heading", { name: "Annual Day Photos" })).toBeVisible();
  await expect(details.getByText("The full performance.")).toHaveCount(0);
  await expect(details.locator('img[src*="media/files/annual.jpg"]')).toBeVisible();
  await expect(details.locator('img[src*="media/files/annual-thumb.jpg"]').first()).toHaveCount(0);
  await expect(details.getByRole("button", { name: "Download" })).toBeVisible();
});

test("stale report results cannot close or pollute a newer report form", async ({ page }) => {
  const pending = [];
  let call = 0;
  const reportBody = (mediaId, reportId) => ({
    report_id: reportId,
    media_id: mediaId,
    reason: "other",
    description: null,
    status: "open",
    created_at: "2026-11-28T09:00:00",
    duplicate: false,
  });
  const fulfillReport = (route, mediaId, reportId) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(reportBody(mediaId, reportId)),
  });

  await installApiFixtures(page, {
    reportHandler: (route, request) => {
      call += 1;
      const mediaId = Number(new URL(request.url()).pathname.split("/").pop());
      if (call <= 3) {
        pending.push({ route, mediaId });
        return;
      }
      return fulfillReport(route, mediaId, call);
    },
  });
  await page.goto("/parent/gallery");

  await openCardMenu(page, "Annual Day Photos", "Report");
  let dialog = page.getByRole("dialog");
  await dialog.locator("#gallery-report-description").fill("A draft");
  await dialog.getByRole("button", { name: "Submit Report" }).click();
  await expect.poll(() => pending.length).toBe(1);

  await dialog.getByRole("button", { name: "Cancel" }).click();
  await openCardMenu(page, "Annual Day Video", "Report");
  dialog = page.getByRole("dialog");
  await dialog.locator("#gallery-report-description").fill("B draft");
  await pending[0].route.fulfill({
    status: 400,
    contentType: "application/json",
    body: JSON.stringify({ detail: "Old report failed" }),
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("#gallery-report-description")).toHaveValue("B draft");
  await expect(dialog.getByText("Old report failed")).toHaveCount(0);

  await dialog.getByRole("button", { name: "Submit Report" }).click();
  await expect.poll(() => pending.length).toBe(2);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await openCardMenu(page, "Sports Day Highlights", "Report");
  const third = page.getByRole("dialog");
  await third.locator("#gallery-report-description").fill("C draft");
  await fulfillReport(pending[1].route, pending[1].mediaId, 2);
  await expect(third).toBeVisible();
  await expect(third.locator("#gallery-report-description")).toHaveValue("C draft");
  await expect(page.getByText("Thank you. Your report was sent to the school.")).toHaveCount(0);

  await third.getByRole("button", { name: "Submit Report" }).click();
  await expect.poll(() => pending.length).toBe(3);
  await fulfillReport(pending[2].route, pending[2].mediaId, 4);
  await expect(third).toHaveCount(0);
  await expect(page.getByText("Thank you. Your report was sent to the school.")).toBeVisible();
});

test("notification deep links open the exact media and album", async ({ page }) => {
  await installApiFixtures(page);
  await page.goto("/parent/gallery?albumId=1&mediaId=2");
  const details = page.getByRole("dialog");
  await expect(details.getByRole("heading", { name: "Annual Day Video" })).toBeVisible();
  await expect(details.locator('video[poster*="media/files/annual-thumb.jpg"]')).toHaveCount(1);
  await expect(details.getByText("2:34")).toBeVisible();
});

test("activities are scoped to the selected child", async ({ page }) => {
  const requests = await installApiFixtures(page);
  await page.goto("/parent/gallery");
  await page.getByRole("tab", { name: "My Child's Activities" }).click();
  await expect(page.getByRole("heading", { name: "My Child's Activities" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open album Annual Day 2026" })).toBeVisible();
  for (const id of [
    "gallery-search",
    "gallery-type",
    "gallery-album",
    "gallery-category",
    "gallery-year",
    "gallery-from",
    "gallery-to",
    "gallery-sort",
    "gallery-child-filter",
  ]) {
    await expect(page.locator(`#${id}`)).toHaveCount(0);
  }
  await expect(page.getByRole("button", { name: "Refresh gallery" })).toBeVisible();

  await page.locator("#parent-child-select").selectOption("11");
  await expect(page.locator("#parent-child-select")).toHaveValue("11");
  await expect(page.getByText("No activities have been shared for Neha Sharma yet.")).toBeVisible();
  expect(requests.some((entry) =>
    entry.path === "/api/v1/media/parent/gallery/children/11/activities")).toBe(true);
});

test("report target falls back for a video without a thumbnail", async ({ page }) => {
  await installApiFixtures(page, {
    media: [{
      ...MEDIA[1],
      media_id: 4,
      title: "Sports Day Video",
      preview_url: "/api/v1/media/files/sports.mp4?expires=1&token=preview",
      thumbnail_url: null,
      album_id: 2,
      album_title: "Sports Day",
    }],
  });
  await page.goto("/parent/gallery");

  await openCardMenu(page, "Sports Day Video", "Report");
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("img")).toHaveCount(0);
  await expect(dialog.getByRole("img", { name: "Report preview unavailable" })).toBeVisible();
});

test("album view shows and clears the active media search", async ({ page }) => {
  await installApiFixtures(page);
  await page.goto("/parent/gallery");

  await page.locator("#gallery-search").fill("performance");
  await page.locator("#gallery-search").press("Enter");
  await expect(page.getByRole("button", { name: "Open Annual Day Video" })).toBeVisible();
  await openFilters(page);
  await chooseSelect(page, "gallery-album", "Annual Day 2026");

  await expect(page.getByRole("button", { name: "Clear album search" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open Annual Day Video" })).toBeVisible();
  await page.getByRole("button", { name: "Clear album search" }).click();
  await expect(page.getByRole("button", { name: "Clear album search" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open Annual Day Photos" })).toBeVisible();
});

test("album exit stays available when album details fail", async ({ page }) => {
  const missingAlbum = {
    ...ALBUMS[0],
    album_id: 999,
    title: "Archived Album",
    cover_url: null,
  };
  await installApiFixtures(page, {
    albums: [missingAlbum],
    albumChoices: [],
    media: [{
      ...MEDIA[0],
      media_id: 9,
      title: "Archived Album Photos",
      album_id: 999,
      album_title: "Archived Album",
    }],
  });
  await page.goto("/parent/gallery");

  await page.getByRole("tab", { name: "Albums" }).click();
  await page.getByRole("button", { name: "Open album Archived Album" }).click();
  await expect(page.getByRole("button", { name: "Back to gallery" })).toBeVisible();
  await expect(page.getByText("Album details are unavailable right now.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Open Archived Album Photos" })).toBeVisible();

  await page.getByRole("button", { name: "Gallery" }).click();
  await expect(page.locator("#gallery-search")).toBeVisible();
});

test("activity page clamps when the final page becomes empty", async ({ page }) => {
  let shrinkPages = false;
  const requests = await installApiFixtures(page, {
    activityHandler: (url, studentId) => {
      const requestedPage = Number(url.searchParams.get("page") || 1);
      const lastItem = {
        ...ACTIVITIES[0],
        media: { ...MEDIA[0], media_id: 12, title: "Last activity" },
      };
      const items = requestedPage === 2 ? [lastItem] : ACTIVITIES;
      return {
        items: studentId === CHILDREN[0].student_id && !(shrinkPages && requestedPage > 1) ? items : [],
        total: shrinkPages ? 12 : 13,
        page: requestedPage,
        page_size: 12,
        total_pages: shrinkPages ? 1 : 2,
      };
    },
  });
  const latestPage = () => requests
    .filter((entry) => entry.path.includes("/children/10/activities"))
    .at(-1)?.query.page;

  await page.goto("/parent/gallery");
  await page.getByRole("tab", { name: "My Child's Activities" }).click();
  await expect(page.getByRole("button", { name: "Next page" })).toBeVisible();
  await page.getByRole("button", { name: "2", exact: true }).click();
  await expect.poll(latestPage).toBe("2");

  shrinkPages = true;
  await page.getByRole("button", { name: "Refresh gallery" }).click();
  await expect.poll(latestPage).toBe("1");
});

test("gallery renders at desktop and mobile widths without errors", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("favicon")) {
      errors.push(message.text());
    }
  });
  await installApiFixtures(page);

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/parent/gallery");
    await expect(page.getByRole("heading", { level: 1, name: "Gallery" })).toBeVisible();
    await expect(page.locator("#gallery-search")).toBeVisible();
    await expect(page.getByRole("button", { name: "Open Annual Day Photos" })).toBeVisible();
  }
  expect(errors).toEqual([]);
});
