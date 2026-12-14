# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: dropdown-browser.spec.mjs >> admin class, staff, and student forms expose usable dropdown menus
- Location: tests/dropdown-browser.spec.mjs:279:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('combobox', { name: 'Class teacher' })
Expected: visible
Error: strict mode violation: getByRole('combobox', { name: 'Class teacher' }) resolved to 2 elements:
    1) <button type="button" role="combobox" id="select-_r_4_" aria-expanded="false" aria-haspopup="listbox" class="_trigger_142og_5" data-select-trigger="true" aria-label="Class teacher">…</button> aka getByRole('combobox', { name: 'Class teacher', exact: true })
    2) <button type="button" role="combobox" id="select-_r_0_" aria-expanded="false" aria-haspopup="listbox" class="_trigger_142og_5" data-select-trigger="true" aria-label="Class Teacher">…</button> aka getByRole('combobox', { name: 'Class Teacher', exact: true })

Call log:
  - Expect "toBeVisible" with timeout 10000ms
  - waiting for getByRole('combobox', { name: 'Class teacher' })

```

# Test source

```ts
  206 |     }));
  207 |     await gotoRoute(session.page, baseURL, "/admin/broadcast");
  208 | 
  209 |     const search = session.page.getByRole("textbox", { name: "Search broadcasts" });
  210 |     await search.fill("school community");
  211 |     await session.page.getByRole("button", { name: /Apply Filters/ }).click();
  212 | 
  213 |     const footer = session.page.locator('footer[aria-label="Broadcast pagination"]');
  214 |     await expect(footer).toHaveCount(1);
  215 |     await expect(footer).toContainText("Showing 1–10 of 14 broadcasts");
  216 |     await expect(footer.getByText("Page 1 of 2")).toBeVisible();
  217 |     await expect(session.page.getByRole("button", { name: "Previous page" })).toBeDisabled();
  218 |     await expect(session.page.getByRole("button", { name: "Next page" })).toBeEnabled();
  219 |     await expect(session.page.locator("article")).toHaveCount(10);
  220 | 
  221 |     await session.page.getByRole("button", { name: "Next page" }).click();
  222 |     await expect(footer).toContainText("Showing 11–14 of 14 broadcasts");
  223 |     await expect(footer.getByText("Page 2 of 2")).toBeVisible();
  224 |     await expect(session.page.getByRole("button", { name: "Previous page" })).toBeEnabled();
  225 |     await expect(session.page.getByRole("button", { name: "Next page" })).toBeDisabled();
  226 |     await expect(session.page.locator("article")).toHaveCount(4);
  227 |     await expect(session.page.getByRole("heading", {
  228 |       name: "Notice 11 for the school community.",
  229 |       exact: true,
  230 |     })).toBeVisible();
  231 | 
  232 |     await session.page.getByRole("button", { name: "Previous page" }).click();
  233 |     await expect(footer).toContainText("Showing 1–10 of 14 broadcasts");
  234 |     await expect(session.page.getByRole("textbox", { name: "Search broadcasts" })).toHaveValue("school community");
  235 |     await expect(session.page.locator("article")).toHaveCount(10);
  236 | 
  237 |     assertNoWrites(session.api, assert);
  238 |     assertBrowserHealthy(session.errors, "/admin/broadcast", 1440);
  239 |   } finally {
  240 |     await closePage(session);
  241 |   }
  242 | });
  243 | 
  244 | test("accounts sort, period, and fee-dialog dropdowns open without committing data", async ({ browser, baseURL }) => {
  245 |   for (const width of TARGET_WIDTHS) {
  246 |     const session = await openPage(browser, baseURL, "admin", width);
  247 |     try {
  248 |       await gotoRoute(session.page, baseURL, "/admin/accounts");
  249 |       await expect(session.page.getByRole("heading", { name: "Staff salaries" })).toBeVisible();
  250 | 
  251 |       const sort = session.page.locator("#salary-sort");
  252 |       await expect(sort).toBeVisible();
  253 |       await chooseFirstDifferentOption(sort);
  254 | 
  255 |       const salaryMonth = session.page.getByRole("combobox", { name: "salary period month" });
  256 |       await expect(salaryMonth).toBeVisible();
  257 |       await chooseFirstDifferentOption(salaryMonth);
  258 | 
  259 |       const deposit = session.page.getByRole("button", { name: "Record a term deposit for Aarav Sharma" });
  260 |       await deposit.scrollIntoViewIfNeeded();
  261 |       await deposit.click();
  262 |       const dialog = session.page.getByRole("dialog", { name: "Record a fee deposit for Aarav Sharma" });
  263 |       await expect(dialog).toBeVisible();
  264 |       const startMonth = dialog.getByRole("combobox", { name: "Starting month" });
  265 |       await expect(startMonth).toBeVisible();
  266 |       await chooseFirstDifferentOption(startMonth);
  267 |       await exerciseKeyboardAndDismiss(startMonth);
  268 |       await dialog.getByRole("button", { name: "Close" }).click();
  269 |       await expect(dialog).toBeHidden();
  270 | 
  271 |       assertNoWrites(session.api, assert);
  272 |       assertBrowserHealthy(session.errors, "/admin/accounts", width);
  273 |     } finally {
  274 |       await closePage(session);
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
> 306 |           await expect(trigger).toBeVisible();
      |                                 ^ Error: expect(locator).toBeVisible() failed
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
  375 |       await expect(picker).toBeVisible();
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
```