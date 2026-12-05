# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: dropdown-browser.spec.mjs >> accounts sort, period, and fee-dialog dropdowns open without committing data
- Location: tests/dropdown-browser.spec.mjs:244:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Staff salaries' })
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 10000ms
  - waiting for getByRole('heading', { name: 'Staff salaries' })

```

```yaml
- banner:
  - button "Open navigation menu"
  - text: Blue Horizon Academy ADMIN PORTAL
- main:
  - main:
    - heading "Accounts" [level=1]
    - paragraph: Manage staff payroll, student fees and financial transactions.
    - text: Financial year
    - combobox "Financial year" [disabled]: No financial years
    - text: Period
    - group "Select reporting period":
      - combobox "reporting period month": December
      - combobox "reporting period year": "2026"
    - button "Export report"
    - text: Total fee collection ₹0 0 recorded payments in Dec 2026 No entries vs Nov 2026 Outstanding student fees 1 person-months with no fee entry in Dec 2026 +1 vs Nov 2026 Total staff payroll ₹0 0 recorded payments · Staff salary paid in Dec 2026 No entries vs Nov 2026 Pending salary payments 1 person-months with no salary entry in Dec 2026 +1 vs Nov 2026
    - paragraph: Recorded amounts only. Unrecorded person-months are shown as counts, not invented balances — the service stores no expected fee or salary.
    - region "Finance workspace":
      - heading "Finance workspace" [level=2]
      - tablist "Accounts sections":
        - tab "Overview" [selected]
        - tab "Staff Payroll"
        - tab "Student Fees"
      - heading "Monthly collection trend" [level=3]
      - combobox "Trend metric": Fee collection
      - img "Monthly fee collection trend": ₹0 ₹5K ₹10K ₹15K Nov Dec Dec 2026 ₹0
      - paragraph: Recorded amounts per month across 2 months. A point on the baseline is a month with no recorded payment, not a zero payment.
      - heading "Fee collection by class" [level=3]
      - text: Grade 5 - A ₹12K 100% Total ₹12K 100%
      - heading "Payment coverage (students)" [level=3]
      - img "Student fee coverage": 1 Students
      - list:
        - listitem: Fully recorded 0% (0)
        - listitem: Partial 100% (1)
        - listitem: No entries 0% (0)
      - paragraph: Coverage across the recorded months. The service holds no expected fee, so paid, partial and unpaid cannot be told apart.
    - heading "Recent transactions" [level=3]
    - button "View all transactions"
    - text: Search transactions
    - searchbox "Search transactions"
    - combobox "Transaction type": All types
    - combobox "Transaction month": All months
    - text: Recorded only
    - button "Export"
    - table:
      - rowgroup:
        - row "Date Type Particulars Amount Status History":
          - columnheader "Date"
          - columnheader "Type"
          - columnheader "Particulars"
          - columnheader "Amount"
          - columnheader "Status"
          - columnheader "History"
      - rowgroup:
        - row "4 Oct 2026 Student Fee Aarav Sharma Grade 5 - A · Term 1 + ₹12,000 Recorded View recorded history for Aarav Sharma":
          - cell "4 Oct 2026"
          - cell "Student Fee"
          - cell "Aarav Sharma Grade 5 - A · Term 1"
          - cell "+ ₹12,000"
          - cell "Recorded"
          - cell "View recorded history for Aarav Sharma":
            - button "View recorded history for Aarav Sharma"
        - row "3 Oct 2026 Staff Payroll Kiran Office Office assistant · October payroll − ₹28,000 Recorded View recorded history for Kiran Office":
          - cell "3 Oct 2026"
          - cell "Staff Payroll"
          - cell "Kiran Office Office assistant · October payroll"
          - cell "− ₹28,000"
          - cell "Recorded"
          - cell "View recorded history for Kiran Office":
            - button "View recorded history for Kiran Office"
    - text: Showing 1–2 of 2 Rows per page
    - combobox "Rows per page":
      - option "10" [selected]
      - option "25"
      - option "50"
    - button "Previous page" [disabled]: ‹
    - button "Page 1": "1"
    - button "Next page" [disabled]: ›
    - paragraph: Recorded payments only. The service stores no receipt reference, payment method or due date, so those columns are omitted rather than filled in.
```

# Test source

```ts
  149 | 
  150 |   await trigger.press("Enter");
  151 |   await expect(menu).toBeVisible();
  152 |   await trigger.press("Escape");
  153 |   await expect(menu).toBeHidden();
  154 | 
  155 |   await trigger.press("Enter");
  156 |   await expect(menu).toBeVisible();
  157 |   await trigger.page().mouse.click(2, 2);
  158 |   await expect(menu).toBeHidden();
  159 | }
  160 | 
  161 | async function closePage({ context }) {
  162 |   await context.close();
  163 | }
  164 | 
  165 | test("admin broadcast dropdowns open as real portal menus at every target width", async ({ browser, baseURL }) => {
  166 |   for (const width of TARGET_WIDTHS) {
  167 |     const session = await openPage(browser, baseURL, "admin", width);
  168 |     try {
  169 |       await gotoRoute(session.page, baseURL, "/admin/broadcast");
  170 |       const filter = session.page.getByRole("combobox", { name: "Filter by audience" });
  171 |       await expect(filter).toBeVisible();
  172 |       await chooseFirstDifferentOption(filter);
  173 |       await exerciseKeyboardAndDismiss(filter);
  174 | 
  175 |       await session.page.getByRole("button", { name: /New Broadcast/ }).click();
  176 |       const audience = session.page.getByRole("combobox", { name: "Audience", exact: true });
  177 |       await expect(audience).toBeVisible();
  178 |       await chooseFirstDifferentOption(audience);
  179 |       await expect(session.page.getByRole("combobox", { name: "Class" })).toBeVisible();
  180 |       await openAndInspect(session.page.getByRole("combobox", { name: "Class" }));
  181 |       await session.page.keyboard.press("Escape");
  182 |       assertNoWrites(session.api, assert);
  183 |       assertBrowserHealthy(session.errors, "/admin/broadcast", width);
  184 |     } finally {
  185 |       await closePage(session);
  186 |     }
  187 |   }
  188 | });
  189 | 
  190 | test("admin broadcast pagination shows one summary and preserves the applied search", async ({ browser, baseURL }) => {
  191 |   const session = await openPage(browser, baseURL, "admin", 1440);
  192 |   const broadcasts = Array.from({ length: 14 }, (_, index) => ({
  193 |     broadcast_id: index + 1,
  194 |     sender_user_id: 1,
  195 |     sender_name: "Ravi Admin",
  196 |     role_name: "School Admin",
  197 |     scope: "school",
  198 |     message: `Notice ${String(index + 1).padStart(2, "0")} for the school community.`,
  199 |     created_at: `2026-10-${String(30 - index).padStart(2, "0")}T08:30:00Z`,
  200 |   }));
  201 |   try {
  202 |     await session.page.route("**/api/v1/broadcasts**", (route) => route.fulfill({
  203 |       status: 200,
  204 |       contentType: "application/json",
  205 |       body: JSON.stringify(broadcasts),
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
> 249 |       await expect(session.page.getByRole("heading", { name: "Staff salaries" })).toBeVisible();
      |                                                                                   ^ Error: expect(locator).toBeVisible() failed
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
```