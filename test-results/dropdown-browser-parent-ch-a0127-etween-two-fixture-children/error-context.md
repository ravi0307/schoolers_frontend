# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: dropdown-browser.spec.mjs >> parent child picker opens, navigates by keyboard, and switches between two fixture children
- Location: tests/dropdown-browser.spec.mjs:369:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('#parent-child-select')
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 10000ms
  - waiting for locator('#parent-child-select')

```

```yaml
- banner:
  - button "Open navigation menu"
  - text: Blue Horizon Academy PARENT PORTAL
- main:
  - button "Notifications"
  - link:
    - /url: /parent/profile
  - status: No children linked to this parent account yet.
```

# Test source

```ts
  275 |     }
  276 |   }
  277 | });
  278 | 
  279 | test("admin class, staff, and student forms expose usable dropdown menus", async ({ browser, baseURL }) => {
  280 |   const forms = [
  281 |     {
  282 |       route: "/admin/classes",
  283 |       open: /Add Class/,
  284 |       fields: [{ name: "Class teacher" }],
  285 |     },
  286 |     {
  287 |       route: "/admin/staff",
  288 |       open: /Add Staff/,
  289 |       fields: [{ name: "Role / Title", choose: "Pilot" }, { name: "Marital status" }, { name: "Gender" }],
  290 |     },
  291 |     {
  292 |       route: "/admin/students",
  293 |       open: /Add Student/,
  294 |       fields: [{ name: "Class" }, { name: "Gender" }],
  295 |     },
  296 |   ];
  297 | 
  298 |   for (const form of forms) {
  299 |     for (const width of TARGET_WIDTHS) {
  300 |       const session = await openPage(browser, baseURL, "admin", width);
  301 |       try {
  302 |         await gotoRoute(session.page, baseURL, form.route);
  303 |         await session.page.getByRole("button", { name: form.open }).click();
  304 |         for (const field of form.fields) {
  305 |           const trigger = session.page.getByRole("combobox", { name: field.name });
  306 |           await expect(trigger).toBeVisible();
  307 |           if (field.choose) {
  308 |             await trigger.click();
  309 |             const menu = await menuFor(session.page);
  310 |             await menu.getByRole("option", { name: field.choose, exact: true }).click();
  311 |             await expect(trigger).toContainText(field.choose);
  312 |           } else {
  313 |             await chooseFirstDifferentOption(trigger);
  314 |           }
  315 |         }
  316 |         assertNoWrites(session.api, assert);
  317 |         assertBrowserHealthy(session.errors, form.route, width);
  318 |       } finally {
  319 |         await closePage(session);
  320 |       }
  321 |     }
  322 |   }
  323 | });
  324 | 
  325 | test("master school location dropdowns keep dependent controls disabled until data exists", async ({ browser, baseURL }) => {
  326 |   for (const width of TARGET_WIDTHS) {
  327 |     const session = await openPage(browser, baseURL, "master", width);
  328 |     try {
  329 |       await gotoRoute(session.page, baseURL, "/master/schools");
  330 |       await session.page.getByRole("button", { name: /Add School/ }).click();
  331 | 
  332 |       const country = session.page.getByRole("combobox", { name: "Country" });
  333 |       const state = session.page.getByRole("combobox", { name: "State" });
  334 |       const city = session.page.getByRole("combobox", { name: "City" });
  335 |       await expect(country).toBeVisible();
  336 |       await expect(state).toBeEnabled();
  337 |       await expect(city).toBeDisabled();
  338 | 
  339 |       await country.click();
  340 |       let menu = await menuFor(session.page);
  341 |       await menu.getByRole("option", { name: "United States", exact: true }).click();
  342 |       await expect(state).toBeEnabled();
  343 |       await expect(city).toBeDisabled();
  344 | 
  345 |       await state.click();
  346 |       menu = await menuFor(session.page);
  347 |       await menu.getByRole("option", { name: "California", exact: true }).click();
  348 |       await expect(city).toBeEnabled();
  349 | 
  350 |       await city.click();
  351 |       menu = await menuFor(session.page);
  352 |       await menu.getByRole("option", { name: "Los Angeles", exact: true }).click();
  353 |       await expect(city).toContainText("Los Angeles");
  354 | 
  355 |       await country.click();
  356 |       menu = await menuFor(session.page);
  357 |       await menu.getByRole("option", { name: "India", exact: true }).click();
  358 |       await expect(state).toBeEnabled();
  359 |       await expect(city).toBeDisabled();
  360 | 
  361 |       assertNoWrites(session.api, assert);
  362 |       assertBrowserHealthy(session.errors, "/master/schools", width);
  363 |     } finally {
  364 |       await closePage(session);
  365 |     }
  366 |   }
  367 | });
  368 | 
  369 | test("parent child picker opens, navigates by keyboard, and switches between two fixture children", async ({ browser, baseURL }) => {
  370 |   for (const width of TARGET_WIDTHS) {
  371 |     const session = await openPage(browser, baseURL, "parent", width);
  372 |     try {
  373 |       await gotoRoute(session.page, baseURL, "/parent/home");
  374 |       const picker = session.page.locator("#parent-child-select");
> 375 |       await expect(picker).toBeVisible();
      |                            ^ Error: expect(locator).toBeVisible() failed
  376 |       const label = await chooseFirstDifferentOption(picker);
  377 |       assert.match(label, /Mira Sharma/);
  378 |       await expect(session.page.getByText("Here's what's happening with Mira", { exact: false })).toBeVisible();
  379 |       await exerciseKeyboardAndDismiss(picker);
  380 | 
  381 |       assertNoWrites(session.api, assert);
  382 |       assertBrowserHealthy(session.errors, "/parent/home", width);
  383 |     } finally {
  384 |       await closePage(session);
  385 |     }
  386 |   }
  387 | });
  388 | 
  389 | test("staff and teacher broadcast forms open their route and class menus", async ({ browser, baseURL }) => {
  390 |   const portals = [
  391 |     { role: "staff", route: "/staff/broadcast", audienceChoice: "Specific route", dependent: "broadcast-route", dependentChoice: "North Loop" },
  392 |     { role: "teacher", route: "/teacher/broadcast", audienceChoice: "Specific class", dependent: "Class", dependentChoice: "Grade 5 - A" },
  393 |   ];
  394 | 
  395 |   for (const portal of portals) {
  396 |     for (const width of TARGET_WIDTHS) {
  397 |       const session = await openPage(browser, baseURL, portal.role, width);
  398 |       try {
  399 |         await gotoRoute(session.page, baseURL, portal.route);
  400 |         await session.page.getByRole("button", { name: /New Broadcast/ }).click();
  401 |         const audience = portal.role === "staff"
  402 |           ? session.page.locator("#broadcast-audience")
  403 |           : session.page.getByRole("combobox", { name: "Audience", exact: true });
  404 |         await expect(audience).toBeVisible();
  405 |         await audience.click();
  406 |         let menu = await menuFor(session.page);
  407 |         await menu.getByRole("option", { name: portal.audienceChoice, exact: true }).click();
  408 | 
  409 |         const dependent = portal.role === "staff"
  410 |           ? session.page.locator(`#${portal.dependent}`)
  411 |           : session.page.getByRole("combobox", { name: portal.dependent });
  412 |         await expect(dependent).toBeVisible();
  413 |         await openAndInspect(dependent);
  414 |         menu = session.page.getByRole("listbox").last();
  415 |         await menu.getByRole("option", { name: portal.dependentChoice, exact: true }).click();
  416 |         await expect(dependent).toContainText(portal.dependentChoice);
  417 | 
  418 |         assertNoWrites(session.api, assert);
  419 |         assertBrowserHealthy(session.errors, portal.route, width);
  420 |       } finally {
  421 |         await closePage(session);
  422 |       }
  423 |     }
  424 |   }
  425 | });
  426 | 
  427 | test("website builder context menu is a light keyboard-accessible portal menu", async ({ browser, baseURL }) => {
  428 |   const session = await openPage(browser, baseURL, "admin", 1440);
  429 |   try {
  430 |     await gotoRoute(session.page, baseURL, "/admin/build-your-site");
  431 |     // The canvas is a labelled div, not an image; use its semantic label while
  432 |     // keeping the right-click as the real browser gesture under test.
  433 |     const layoutCanvas = session.page.locator('[aria-label="Website layout canvas"]');
  434 |     await expect(layoutCanvas).toBeVisible();
  435 |     await layoutCanvas.click({ button: "right", position: { x: 200, y: 100 } });
  436 | 
  437 |     const menu = session.page.getByRole("menu");
  438 |     await expect(menu).toBeVisible();
  439 |     const menuStyle = await menu.evaluate((element) => {
  440 |       const style = getComputedStyle(element);
  441 |       return { backgroundColor: style.backgroundColor, color: style.color };
  442 |     });
  443 |     assert.equal(menuStyle.backgroundColor, "rgb(255, 255, 255)");
  444 |     assert.equal(menuStyle.color, "rgb(20, 44, 59)");
  445 | 
  446 |     const items = menu.getByRole("menuitem");
  447 |     await expect(items.first()).toBeFocused();
  448 |     await session.page.keyboard.press("ArrowDown");
  449 |     await expect(items.nth(1)).toBeFocused();
  450 |     await session.page.keyboard.press("Escape");
  451 |     await expect(menu).toBeHidden();
  452 | 
  453 |     assertNoWrites(session.api, assert);
  454 |     assertBrowserHealthy(session.errors, "/admin/build-your-site", 1440);
  455 |   } finally {
  456 |     await closePage(session);
  457 |   }
  458 | });
  459 | 
```