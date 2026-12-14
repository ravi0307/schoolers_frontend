# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: parent-gallery-browser.spec.mjs >> album cards open the album filter instead of a staff editor
- Location: tests/parent-gallery-browser.spec.mjs:291:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('#gallery-search')
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 10000ms
  - waiting for locator('#gallery-search')

```

```yaml
- complementary "Primary navigation":
  - text: Schoolers
  - button "Collapse sidebar"
  - text: Test School PARENT PORTAL
  - navigation "Portal":
    - link "Home":
      - /url: /parent/home
    - group "Academics & Performance":
      - paragraph: Academics & Performance
      - link "Marks":
        - /url: /parent/marks
      - link "My Report":
        - /url: /parent/report
      - link "Examination Schedule":
        - /url: /parent/exams
      - link "Academic Performance":
        - /url: /parent/performance
    - group "Student Services":
      - paragraph: Student Services
      - link "Attendance":
        - /url: /parent/attendance
      - link "Timetable":
        - /url: /parent/timetable
      - link "Leave":
        - /url: /parent/leave
    - button "Transport"
    - button "Communication"
    - group "Community":
      - paragraph: Community
      - link "Gallery":
        - /url: /parent/gallery
      - link "Barter":
        - /url: /parent/barter
  - link "My Profile":
    - /url: /parent/profile
  - button "Sign Out"
- main:
  - text: Viewing child
  - combobox "Viewing child":
    - option "Aarav Sharma — Grade 6" [selected]
    - option "Neha Sharma — Grade 6"
  - button "Notifications"
  - link "Demo Guardian Parent Portal":
    - /url: /parent/profile
  - main:
    - button "Back to gallery"
    - heading "Albums & Events" [level=1]
    - paragraph: Browse albums by school events and activities.
    - text: Test School
    - group "Album categories":
      - button "All"
      - button "School Events"
      - button "Sports Day"
    - region "Gallery albums":
      - heading "All Albums" [level=2]
      - text: 2 albums
      - article:
        - button "Open album Annual Day 2026"
        - heading "Annual Day 2026" [level=3]
        - button "Actions for Annual Day 2026"
        - text: 2 1 School Events
        - paragraph: 20 Nov 2026
      - article:
        - button "Open album Sports Day": School album
        - heading "Sports Day" [level=3]
        - button "Actions for Sports Day"
        - text: 1 0 Sports Day
        - paragraph: 14 Oct 2026
```

# Test source

```ts
  210 |         description: null,
  211 |         status: "open",
  212 |         created_at: "2026-11-28T09:00:00",
  213 |         duplicate: false,
  214 |       });
  215 |     }
  216 |     if (path.endsWith("/download")) {
  217 |       return route.fulfill({ status: 200, contentType: "image/jpeg", body: Buffer.from("gallery-image") });
  218 |     }
  219 |     if (path.match(/\/media\/parent\/gallery\/media\/\d+$/)) {
  220 |       const mediaId = Number(path.split("/").pop());
  221 |       const media = MEDIA.find((entry) => entry.media_id === mediaId);
  222 |       return media ? respond(media) : route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
  223 |     }
  224 |     if (path.endsWith("/media/parent/gallery")) {
  225 |       let items = overrides.media || MEDIA;
  226 |       const type = url.searchParams.get("media_type");
  227 |       const albumId = url.searchParams.get("album_id");
  228 |       const search = url.searchParams.get("search");
  229 |       if (type) items = items.filter((item) => item.media_kind === type);
  230 |       if (albumId) items = items.filter((item) => String(item.album_id) === String(albumId));
  231 |       if (search) {
  232 |         items = items.filter((item) =>
  233 |           `${item.title} ${item.description}`.toLowerCase().includes(search.toLowerCase()));
  234 |       }
  235 |       return respond(pageOf(items));
  236 |     }
  237 |     if (path.endsWith("/academic-years") || path.endsWith("/holidays")) return respond([]);
  238 |     return respond({});
  239 |   });
  240 | 
  241 |   return requests;
  242 | }
  243 | 
  244 | test("parent gallery shows real published media with no staff controls", async ({ page }) => {
  245 |   const errors = [];
  246 |   page.on("pageerror", (error) => errors.push(error.message));
  247 |   const requests = await installApiFixtures(page);
  248 | 
  249 |   await page.goto("/parent/gallery");
  250 |   await expect(page.getByRole("heading", { level: 1, name: "Gallery" })).toBeVisible();
  251 |   await expect(page.getByRole("tab", { name: "All Media" })).toBeVisible();
  252 |   await expect(page.getByRole("tab", { name: "Albums" })).toBeVisible();
  253 |   await expect(page.getByText("Recent Photos & Videos")).toBeVisible();
  254 |   await expect(page.getByRole("button", { name: "Open Annual Day Photos" })).toBeVisible();
  255 |   await expect(page.getByRole("button", { name: "Open album Annual Day 2026" })).toBeVisible();
  256 |   await expect(page.getByRole("button", { name: /Upload/ })).toHaveCount(0);
  257 |   await expect(page.getByRole("button", { name: /Delete/ })).toHaveCount(0);
  258 |   await expect(page.locator("#gallery-child-context")).toHaveCount(0);
  259 | 
  260 |   expect(requests.some((entry) => entry.path === "/api/v1/media")).toBe(false);
  261 |   expect(requests.some((entry) => entry.path.includes("/media/parent/gallery/summary"))).toBe(true);
  262 |   expect(errors).toEqual([]);
  263 | });
  264 | 
  265 | test("search, media type and album filters reach the parent API", async ({ page }) => {
  266 |   const requests = await installApiFixtures(page);
  267 |   await page.goto("/parent/gallery");
  268 | 
  269 |   await page.locator("#gallery-search").fill("Video");
  270 |   await page.locator("#gallery-search").press("Enter");
  271 |   await expect(page.getByRole("button", { name: "Open Annual Day Video" })).toBeVisible();
  272 |   await expect(page.getByRole("button", { name: "Open Annual Day Photos" })).toHaveCount(0);
  273 | 
  274 |   await openFilters(page);
  275 |   await chooseSelect(page, "gallery-type", "Photos");
  276 |   await expect(page.getByText("No photos and videos match your filters.")).toBeVisible();
  277 |   await page.getByRole("button", { name: "Clear filters" }).click();
  278 |   await expect(page.getByRole("button", { name: "Open Annual Day Photos" })).toBeVisible();
  279 | 
  280 |   await openFilters(page);
  281 |   await chooseSelect(page, "gallery-album", "Sports Day");
  282 |   await expect(page.getByRole("button", { name: "Open Sports Day Highlights" })).toBeVisible();
  283 |   await expect(page.getByRole("heading", { level: 2, name: "Sports Day" })).toBeVisible();
  284 | 
  285 |   const galleryQueries = requests
  286 |     .filter((entry) => entry.path === "/api/v1/media/parent/gallery" && entry.query.search)
  287 |     .map((entry) => entry.query.search);
  288 |   expect(galleryQueries).toContain("Video");
  289 | });
  290 | 
  291 | test("album cards open the album filter instead of a staff editor", async ({ page }) => {
  292 |   const requests = await installApiFixtures(page);
  293 |   await page.goto("/parent/gallery");
  294 |   await page.getByRole("tab", { name: "Albums" }).click();
  295 |   await expect(page.getByRole("heading", { name: "Albums & Events" })).toBeVisible();
  296 |   await expect(page.getByRole("heading", { name: "All Albums" })).toBeVisible();
  297 |   await expect(page.getByRole("button", { name: "Open album Annual Day 2026" })).toBeVisible();
  298 |   // Filter controls are hidden in album view
  299 |   for (const id of ["gallery-type", "gallery-album", "gallery-child-filter"]) {
  300 |     await expect(page.locator(`#${id}`)).toHaveCount(0);
  301 |   }
  302 |   for (const id of [
  303 |     "gallery-search",
  304 |     "gallery-category",
  305 |     "gallery-year",
  306 |     "gallery-from",
  307 |     "gallery-to",
  308 |     "gallery-sort",
  309 |   ]) {
> 310 |     await expect(page.locator(`#${id}`)).toBeVisible();
      |                                          ^ Error: expect(locator).toBeVisible() failed
  311 |   }
  312 | 
  313 |   await page.getByRole("button", { name: "Open album Annual Day 2026" }).click();
  314 |   await expect(page.getByRole("heading", { level: 2, name: "Annual Day 2026" })).toBeVisible();
  315 |   await expect(page.getByText("Showing Annual Day 2026")).toBeVisible();
  316 |   expect(requests.some((entry) =>
  317 |     entry.path === "/api/v1/media/parent/gallery" && entry.query.album_id === "1")).toBe(true);
  318 | });
  319 | 
  320 | test("media details download through the API and reports use allow-listed reasons", async ({ page }) => {
  321 |   const requests = await installApiFixtures(page);
  322 |   await page.goto("/parent/gallery");
  323 | 
  324 |   await openCardMenu(page, "Annual Day Photos", "Download");
  325 |   await expect(page.getByText("Download started")).toBeVisible();
  326 |   expect(requests.some((entry) => entry.path === "/api/v1/media/parent/gallery/media/1/download")).toBe(true);
  327 | 
  328 |   await openCardMenu(page, "Annual Day Photos", "Report");
  329 |   const dialog = page.getByRole("dialog");
  330 |   await expect(dialog).toHaveCount(1);
  331 |   await expect(dialog.getByRole("heading", { name: "Report Media" })).toBeVisible();
  332 |   await dialog.locator("#gallery-report-reason").selectOption("privacy");
  333 |   await dialog.locator("#gallery-report-description").fill("Please check this photo.");
  334 |   await dialog.getByRole("button", { name: "Submit Report" }).click();
  335 |   await expect(page.getByText("Thank you. Your report was sent to the school.")).toBeVisible();
  336 |   const report = requests.find((entry) => entry.path.endsWith("/reports"));
  337 |   expect(report?.method).toBe("POST");
  338 | 
  339 |   await openCardMenu(page, "Annual Day Photos", "View details");
  340 |   const details = page.getByRole("dialog");
  341 |   await expect(details.getByRole("heading", { name: "Annual Day Photos" })).toBeVisible();
  342 |   await expect(details.getByText("The full performance.")).toHaveCount(0);
  343 |   await expect(details.locator('img[src*="media/files/annual.jpg"]')).toBeVisible();
  344 |   await expect(details.locator('img[src*="media/files/annual-thumb.jpg"]').first()).toHaveCount(0);
  345 |   await expect(details.getByRole("button", { name: "Download" })).toBeVisible();
  346 | });
  347 | 
  348 | test("stale report results cannot close or pollute a newer report form", async ({ page }) => {
  349 |   const pending = [];
  350 |   let call = 0;
  351 |   const reportBody = (mediaId, reportId) => ({
  352 |     report_id: reportId,
  353 |     media_id: mediaId,
  354 |     reason: "other",
  355 |     description: null,
  356 |     status: "open",
  357 |     created_at: "2026-11-28T09:00:00",
  358 |     duplicate: false,
  359 |   });
  360 |   const fulfillReport = (route, mediaId, reportId) => route.fulfill({
  361 |     status: 200,
  362 |     contentType: "application/json",
  363 |     body: JSON.stringify(reportBody(mediaId, reportId)),
  364 |   });
  365 | 
  366 |   await installApiFixtures(page, {
  367 |     reportHandler: (route, request) => {
  368 |       call += 1;
  369 |       const mediaId = Number(new URL(request.url()).pathname.split("/").pop());
  370 |       if (call <= 3) {
  371 |         pending.push({ route, mediaId });
  372 |         return;
  373 |       }
  374 |       return fulfillReport(route, mediaId, call);
  375 |     },
  376 |   });
  377 |   await page.goto("/parent/gallery");
  378 | 
  379 |   await openCardMenu(page, "Annual Day Photos", "Report");
  380 |   let dialog = page.getByRole("dialog");
  381 |   await dialog.locator("#gallery-report-description").fill("A draft");
  382 |   await dialog.getByRole("button", { name: "Submit Report" }).click();
  383 |   await expect.poll(() => pending.length).toBe(1);
  384 | 
  385 |   await dialog.getByRole("button", { name: "Cancel" }).click();
  386 |   await openCardMenu(page, "Annual Day Video", "Report");
  387 |   dialog = page.getByRole("dialog");
  388 |   await dialog.locator("#gallery-report-description").fill("B draft");
  389 |   await pending[0].route.fulfill({
  390 |     status: 400,
  391 |     contentType: "application/json",
  392 |     body: JSON.stringify({ detail: "Old report failed" }),
  393 |   });
  394 |   await expect(dialog).toBeVisible();
  395 |   await expect(dialog.locator("#gallery-report-description")).toHaveValue("B draft");
  396 |   await expect(dialog.getByText("Old report failed")).toHaveCount(0);
  397 | 
  398 |   await dialog.getByRole("button", { name: "Submit Report" }).click();
  399 |   await expect.poll(() => pending.length).toBe(2);
  400 |   await dialog.getByRole("button", { name: "Cancel" }).click();
  401 |   await openCardMenu(page, "Sports Day Highlights", "Report");
  402 |   const third = page.getByRole("dialog");
  403 |   await third.locator("#gallery-report-description").fill("C draft");
  404 |   await fulfillReport(pending[1].route, pending[1].mediaId, 2);
  405 |   await expect(third).toBeVisible();
  406 |   await expect(third.locator("#gallery-report-description")).toHaveValue("C draft");
  407 |   await expect(page.getByText("Thank you. Your report was sent to the school.")).toHaveCount(0);
  408 | 
  409 |   await third.getByRole("button", { name: "Submit Report" }).click();
  410 |   await expect.poll(() => pending.length).toBe(3);
```