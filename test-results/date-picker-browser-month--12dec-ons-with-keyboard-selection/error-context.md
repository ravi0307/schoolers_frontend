# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: date-picker-browser.spec.mjs >> month mode renders year navigation and month buttons with keyboard selection
- Location: tests/date-picker-browser.spec.mjs:374:1

# Error details

```
AssertionError: ArrowRight should move the roving month
```

# Test source

```ts
  190 |   await expect(input).toHaveValue(spaceValue);
  191 | 
  192 |   await trigger.click();
  193 |   const calendarForEscape = input.page().locator('[data-date-calendar][role="dialog"]').last();
  194 |   await expect(calendarForEscape).toBeVisible();
  195 |   await input.page().keyboard.press("Escape");
  196 |   await expect(calendarForEscape).toBeHidden();
  197 |   await expect(trigger).toBeFocused();
  198 | 
  199 |   await trigger.click();
  200 |   const calendarForOutsideClick = input.page().locator('[data-date-calendar][role="dialog"]').last();
  201 |   await expect(calendarForOutsideClick).toBeVisible();
  202 |   await input.page().getByTestId("harness-title").click();
  203 |   await expect(calendarForOutsideClick).toBeHidden();
  204 | }
  205 | 
  206 | async function mountHarness(page, baseURL) {
  207 |   await page.goto(`${baseURL}/login`, { waitUntil: "networkidle" });
  208 |   await page.evaluate(async () => {
  209 |     const target = document.createElement("div");
  210 |     target.id = "date-picker-harness-root";
  211 |     document.body.appendChild(target);
  212 |     const { mountDatePickerHarness } = await import("/tests/date-picker-harness.jsx");
  213 |     window.__datePickerHarnessUnmount = mountDatePickerHarness(target);
  214 |   });
  215 |   await expect(page.getByTestId("date-picker-harness")).toBeVisible();
  216 | }
  217 | 
  218 | async function assertDisabledOrAriaDisabled(locator, message) {
  219 |   const disabled = await locator.isDisabled();
  220 |   const ariaDisabled = await locator.getAttribute("aria-disabled");
  221 |   assert.ok(disabled || ariaDisabled === "true", message);
  222 | }
  223 | 
  224 | async function todayInBrowser(page) {
  225 |   return page.evaluate(() => {
  226 |     const now = new Date();
  227 |     return [
  228 |       now.getFullYear(),
  229 |       String(now.getMonth() + 1).padStart(2, "0"),
  230 |       String(now.getDate()).padStart(2, "0"),
  231 |     ].join("-");
  232 |   });
  233 | }
  234 | 
  235 | async function assertDateBoundsAndActions(page, input, calendar) {
  236 |   const min = await input.getAttribute("min");
  237 |   const max = await input.getAttribute("max");
  238 |   assert.ok(min && max, "bounded date input should retain native min and max props");
  239 | 
  240 |   const beforeMin = calendar.locator(`button[data-date="${shiftDate(min, -1)}"]`);
  241 |   const afterMax = calendar.locator(`button[data-date="${shiftDate(max, 1)}"]`);
  242 |   await expect(beforeMin).toHaveCount(1);
  243 |   await expect(afterMax).toHaveCount(1);
  244 |   await assertDisabledOrAriaDisabled(beforeMin, "date before min must be disabled");
  245 |   await assertDisabledOrAriaDisabled(afterMax, "date after max must be disabled");
  246 | 
  247 |   const clear = calendar.getByRole("button", { name: "Clear", exact: true });
  248 |   const today = calendar.getByRole("button", { name: "Today", exact: true });
  249 |   await expect(clear).toBeVisible();
  250 |   await expect(today).toBeVisible();
  251 | 
  252 |   await clear.click();
  253 |   await expect(input).toHaveValue("");
  254 |   await expect(calendar).toBeHidden();
  255 |   const form = page.locator("#date-picker-form");
  256 |   assert.equal(
  257 |     await form.evaluate((element) => element.checkValidity()),
  258 |     false,
  259 |     "clearing a required date must preserve native form invalidity"
  260 |   );
  261 | 
  262 |   const { calendar: todayCalendar, trigger } = await openCalendar(input, "Choose date");
  263 |   await todayCalendar.getByRole("button", { name: "Today", exact: true }).click();
  264 |   await expect(input).toHaveValue(await todayInBrowser(page));
  265 |   await expect(todayCalendar).toBeHidden();
  266 |   await expect(trigger).toBeFocused();
  267 | }
  268 | 
  269 | async function assertMonthCalendar(page, input, { checkKeyboard = true } = {}) {
  270 |   const { calendar, trigger } = await openCalendar(input, "Choose month");
  271 |   await expect(calendar.getByRole("button", { name: "Previous year", exact: true })).toBeVisible();
  272 |   await expect(calendar.getByRole("button", { name: "Next year", exact: true })).toBeVisible();
  273 |   await expect(calendar.getByRole("spinbutton", { name: "Calendar year", exact: true })).toBeVisible();
  274 | 
  275 |   const months = calendar.locator('button[data-month]');
  276 |   await expect(months).toHaveCount(12);
  277 |   const selected = calendar.locator('button[data-month][data-selected]');
  278 |   await expect(selected).toHaveCount(1);
  279 |   const selectedCell = selected.locator("xpath=ancestor::*[@role='gridcell'][1]");
  280 |   await expect(selectedCell).toHaveAttribute("aria-selected", "true");
  281 |   await expect(calendar.getByRole("gridcell")).not.toHaveCount(0);
  282 | 
  283 |   const max = await input.getAttribute("max");
  284 |   assert.ok(max, "month input should retain its native max prop");
  285 |   if (!checkKeyboard) return { calendar, trigger };
  286 |   const initiallyFocused = await focusedButton(calendar, "button[data-month]");
  287 |   const initialValue = await initiallyFocused.getAttribute("data-month");
  288 |   await page.keyboard.press("ArrowRight");
  289 |   const afterArrow = await (await focusedButton(calendar, "button[data-month]")).getAttribute("data-month");
> 290 |   assert.notEqual(afterArrow, initialValue, "ArrowRight should move the roving month");
      |          ^ AssertionError: ArrowRight should move the roving month
  291 |   await page.keyboard.press("Home");
  292 |   const homeValue = await (await focusedButton(calendar, "button[data-month]")).getAttribute("data-month");
  293 |   await page.keyboard.press("End");
  294 |   const endValue = await (await focusedButton(calendar, "button[data-month]")).getAttribute("data-month");
  295 |   assert.notEqual(homeValue, endValue, "Home and End should reach different months");
  296 | 
  297 |   const beforePageUp = await (await focusedButton(calendar, "button[data-month]")).getAttribute("data-month");
  298 |   await page.keyboard.press("PageUp");
  299 |   const afterPageUp = await (await focusedButton(calendar, "button[data-month]")).getAttribute("data-month");
  300 |   assert.notEqual(afterPageUp, beforePageUp, "PageUp should change the month picker year");
  301 |   await page.keyboard.press("PageDown");
  302 |   const afterPageDown = await (await focusedButton(calendar, "button[data-month]")).getAttribute("data-month");
  303 |   assert.equal(afterPageDown, beforePageUp, "PageDown should return the month picker year");
  304 |   await page.keyboard.press("Shift+PageDown");
  305 |   const afterYearDown = await (await focusedButton(calendar, "button[data-month]")).getAttribute("data-month");
  306 |   assert.equal(yearPart(afterYearDown), yearPart(afterPageDown) + 1, "Shift+PageDown should change month-picker year");
  307 | 
  308 |   await page.keyboard.press("ArrowLeft");
  309 |   const enterValue = await (await focusedButton(calendar, "button[data-month]")).getAttribute("data-month");
  310 |   await page.keyboard.press("Enter");
  311 |   await expect(input).toHaveValue(enterValue);
  312 |   await expect(calendar).toBeHidden();
  313 | 
  314 |   await trigger.click();
  315 |   const calendarForSpace = page.locator('[data-date-calendar][role="dialog"]').last();
  316 |   await expect(calendarForSpace).toBeVisible();
  317 |   await page.keyboard.press("ArrowRight");
  318 |   const spaceValue = await (await focusedButton(calendarForSpace, "button[data-month]")).getAttribute("data-month");
  319 |   await page.keyboard.press("Space");
  320 |   await expect(input).toHaveValue(spaceValue);
  321 | 
  322 |   await trigger.click();
  323 |   const calendarForEscape = page.locator('[data-date-calendar][role="dialog"]').last();
  324 |   await expect(calendarForEscape).toBeVisible();
  325 |   await page.keyboard.press("Escape");
  326 |   await expect(calendarForEscape).toBeHidden();
  327 |   await expect(trigger).toBeFocused();
  328 | }
  329 | 
  330 | test.beforeAll(() => {
  331 |   fs.mkdirSync("test-results/date-picker", { recursive: true });
  332 | });
  333 | 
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
```