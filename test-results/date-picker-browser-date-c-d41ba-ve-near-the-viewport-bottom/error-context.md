# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: date-picker-browser.spec.mjs >> date calendar chooses below near the top and above near the viewport bottom
- Location: tests/date-picker-browser.spec.mjs:426:1

# Error details

```
Error: expect(locator).toHaveAttribute(expected) failed

Locator:  locator('[data-date-calendar][role="dialog"]').last()
Expected: "below"
Received: "above"
Timeout:  10000ms

Call log:
  - Expect "toHaveAttribute" with timeout 10000ms
  - waiting for locator('[data-date-calendar][role="dialog"]').last()
    24 × locator resolved to <div role="dialog" data-placement="above" aria-label="Choose date" data-date-calendar="true" id="harness-date-calendar" class="_calendar_1uy69_62">…</div>
       - unexpected value "above"

```

```yaml
- dialog "Choose date":
  - button "Previous month"
  - combobox "Calendar month": December
  - spinbutton "Calendar year": "2026"
  - button "Next month"
  - row "Mon Tue Wed Thu Fri Sat Sun"
  - grid "December 2026"
  - button "Clear"
  - button "Today"
```

# Test source

```ts
  334 | test("date picker preserves native date props, portal semantics, bounds, clear, and today", async ({ browser, baseURL }) => {
  335 |   const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  336 |   const page = await context.newPage();
  337 |   const errors = browserErrors(page);
  338 |   try {
  339 |     await mountHarness(page, baseURL);
  340 |     const input = page.locator("#harness-date");
  341 |     await expect(input).toHaveAttribute("name", "harness_date");
  342 |     await expect(input).toHaveAttribute("required", "");
  343 |     await expect(input).toHaveAttribute("min", /\d{4}-\d{2}-\d{2}/);
  344 |     await expect(input).toHaveAttribute("max", /\d{4}-\d{2}-\d{2}/);
  345 | 
  346 |     const { calendar } = await openCalendar(input, "Choose date");
  347 |     await assertDateCalendar(calendar);
  348 |     await page.screenshot({
  349 |       path: "test-results/date-picker/harness-date-calendar.png",
  350 |       fullPage: false,
  351 |     });
  352 |     await assertDateBoundsAndActions(page, input, calendar);
  353 |     assert.deepEqual(errors, [], "date picker harness emitted browser errors");
  354 |   } finally {
  355 |     await context.close();
  356 |   }
  357 | });
  358 | 
  359 | test("date picker supports roving date keyboard controls, selection, Escape focus, and outside dismissal", async ({ browser, baseURL }) => {
  360 |   const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  361 |   const page = await context.newPage();
  362 |   const errors = browserErrors(page);
  363 |   try {
  364 |     await mountHarness(page, baseURL);
  365 |     const input = page.locator("#above-placement-field input[data-date-input]");
  366 |     await input.scrollIntoViewIfNeeded();
  367 |     await assertDateKeyboardAndDismiss(input);
  368 |     assert.deepEqual(errors, [], "date keyboard harness emitted browser errors");
  369 |   } finally {
  370 |     await context.close();
  371 |   }
  372 | });
  373 | 
  374 | test("month mode renders year navigation and month buttons with keyboard selection", async ({ browser, baseURL }) => {
  375 |   const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  376 |   const page = await context.newPage();
  377 |   const errors = browserErrors(page);
  378 |   try {
  379 |     await mountHarness(page, baseURL);
  380 |     const input = page.locator("#harness-month");
  381 |     await expect(input).toHaveAttribute("type", "month");
  382 |     await expect(input).toHaveAttribute("name", "harness_month");
  383 |     await assertMonthCalendar(page, input);
  384 |     await page.screenshot({
  385 |       path: "test-results/date-picker/harness-month-calendar.png",
  386 |       fullPage: false,
  387 |     });
  388 |     assert.deepEqual(errors, [], "month picker harness emitted browser errors");
  389 |   } finally {
  390 |     await context.close();
  391 |   }
  392 | });
  393 | 
  394 | test("date picker keeps native editing, form submission, and required validation", async ({ browser, baseURL }) => {
  395 |   const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  396 |   const page = await context.newPage();
  397 |   const errors = browserErrors(page);
  398 |   try {
  399 |     await mountHarness(page, baseURL);
  400 |     const dateInput = page.locator("#harness-date");
  401 |     const monthInput = page.locator("#harness-month");
  402 |     const dateValue = shiftDate(await dateInput.getAttribute("min"), 1);
  403 |     const monthValue = await monthInput.inputValue();
  404 | 
  405 |     await dateInput.fill(dateValue);
  406 |     await monthInput.fill(monthValue);
  407 |     await expect(dateInput).toHaveValue(dateValue);
  408 |     await expect(monthInput).toHaveValue(monthValue);
  409 |     await page.getByRole("button", { name: "Submit native form", exact: true }).click();
  410 |     await expect(page.getByTestId("submitted-values")).toHaveText(
  411 |       JSON.stringify({ date: dateValue, month: monthValue })
  412 |     );
  413 | 
  414 |     await dateInput.fill("");
  415 |     assert.equal(
  416 |       await page.locator("#date-picker-form").evaluate((form) => form.checkValidity()),
  417 |       false,
  418 |       "empty required date should fail native validation after editing"
  419 |     );
  420 |     assert.deepEqual(errors, [], "native form harness emitted browser errors");
  421 |   } finally {
  422 |     await context.close();
  423 |   }
  424 | });
  425 | 
  426 | test("date calendar chooses below near the top and above near the viewport bottom", async ({ browser, baseURL }) => {
  427 |   const context = await browser.newContext({ viewport: { width: 1440, height: 700 } });
  428 |   const page = await context.newPage();
  429 |   const errors = browserErrors(page);
  430 |   try {
  431 |     await mountHarness(page, baseURL);
  432 |     const topInput = page.locator("#harness-date");
  433 |     const topCalendar = (await openCalendar(topInput, "Choose date")).calendar;
> 434 |     await expect(topCalendar).toHaveAttribute("data-placement", "below");
      |                               ^ Error: expect(locator).toHaveAttribute(expected) failed
  435 |     await page.keyboard.press("Escape");
  436 | 
  437 |     const bottomInput = page.locator("#above-placement-field input[data-date-input]");
  438 |     await bottomInput.scrollIntoViewIfNeeded();
  439 |     const bottomCalendar = (await openCalendar(bottomInput, "Choose date")).calendar;
  440 |     await expect(bottomCalendar).toHaveAttribute("data-placement", "above");
  441 |     await page.screenshot({
  442 |       path: "test-results/date-picker/harness-calendar-above-mobile-height.png",
  443 |       fullPage: false,
  444 |     });
  445 |     assert.deepEqual(errors, [], "placement harness emitted browser errors");
  446 |   } finally {
  447 |     await context.close();
  448 |   }
  449 | });
  450 | 
  451 | async function installStaffReportFixture(page) {
  452 |   await page.route("**/api/v1/reports/staff/me**", async (route) => {
  453 |     await route.fulfill({
  454 |       status: 200,
  455 |       contentType: "application/json",
  456 |       body: JSON.stringify({
  457 |         attendance: { marked_days: 1, present: 1, absent: 0, on_leave: 0, half_day: 0 },
  458 |         salary: { window_size: 0, window: [], records: [] },
  459 |       }),
  460 |     });
  461 |   });
  462 | }
  463 | 
  464 | test("admin holidays date picker is integrated on mobile and desktop representative pages", async ({ browser, baseURL }) => {
  465 |   for (const viewport of TARGET_VIEWPORTS) {
  466 |     const session = await openAppPage(browser, baseURL, "admin", viewport);
  467 |     try {
  468 |       await gotoAppPage(session, baseURL, "/admin/holidays");
  469 |       await session.page.getByRole("button", { name: "+ Add Holiday", exact: true }).click();
  470 |       const input = session.page.locator('form input[data-date-input][type="date"]').first();
  471 |       await expect(input).toBeVisible();
  472 |       await input.fill(await todayInBrowser(session.page));
  473 |       const { calendar } = await openCalendar(input, "Choose date");
  474 |       await assertDateCalendar(calendar);
  475 |       await session.page.screenshot({
  476 |         path: `test-results/date-picker/admin-holidays-${viewport.name}.png`,
  477 |         fullPage: false,
  478 |       });
  479 |       await session.page.keyboard.press("Escape");
  480 |       assertNoWrites(session.api, assert);
  481 |       await assertBrowserHealthy(session, "/admin/holidays");
  482 |     } finally {
  483 |       await session.context.close();
  484 |     }
  485 |   }
  486 | });
  487 | 
  488 | test("staff report month picker is integrated with deterministic report data on mobile and desktop", async ({ browser, baseURL }) => {
  489 |   for (const viewport of TARGET_VIEWPORTS) {
  490 |     const session = await openAppPage(browser, baseURL, "staff", viewport);
  491 |     try {
  492 |       await installStaffReportFixture(session.page);
  493 |       await gotoAppPage(session, baseURL, "/staff/report");
  494 |       await expect(session.page.getByRole("heading", { name: "My Report" })).toBeVisible();
  495 |       const input = session.page.locator('input[data-date-input][type="month"]');
  496 |       await expect(input).toBeVisible();
  497 |       await input.fill(monthPart(await todayInBrowser(session.page)));
  498 |       await expect(input).toHaveCount(1);
  499 |       await expect(input).toBeVisible();
  500 |       await assertMonthCalendar(session.page, input, { checkKeyboard: false });
  501 |       await session.page.screenshot({
  502 |         path: `test-results/date-picker/staff-report-month-${viewport.name}.png`,
  503 |         fullPage: false,
  504 |       });
  505 |       await session.page.keyboard.press("Escape");
  506 |       assertNoWrites(session.api, assert);
  507 |       await assertBrowserHealthy(session, "/staff/report");
  508 |     } finally {
  509 |       await session.context.close();
  510 |     }
  511 |   }
  512 | });
  513 | 
```