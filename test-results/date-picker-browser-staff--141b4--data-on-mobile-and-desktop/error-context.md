# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: date-picker-browser.spec.mjs >> staff report month picker is integrated with deterministic report data on mobile and desktop
- Location: tests/date-picker-browser.spec.mjs:488:1

# Error details

```
AssertionError: /staff/report emitted browser errors
+ actual - expected

+ [
+   'console: A props object containing a "key" prop is being spread into JSX:\n' +
+     '  let props = %s;\n' +
+     '  <%s {...props} />\n' +
+     'React keys must be passed directly to JSX without using spread:\n' +
+     '  let props = %s;\n' +
+     '  <%s key={someKey} {...props} /> {key: someKey, to: ..., onClick: ..., aria-label: ..., onMouseEnter: ..., onMouseLeave: ..., onFocus: ..., onBlur: ..., end: ..., className: ..., children: ...} NavLink {to: ..., onClick: ..., aria-label: ..., onMouseEnter: ..., onMouseLeave: ..., onFocus: ..., onBlur: ..., end: ..., className: ..., children: ...} NavLink'
+ ]
- []

```

# Test source

```ts
  1   | import assert from "node:assert/strict";
  2   | import fs from "node:fs";
  3   | import { expect, test } from "@playwright/test";
  4   | import { assertNoWrites, authenticate } from "./dropdown-fixtures.mjs";
  5   | 
  6   | const TARGET_VIEWPORTS = [
  7   |   { name: "mobile", width: 390, height: 844 },
  8   |   { name: "desktop", width: 1440, height: 900 },
  9   | ];
  10  | 
  11  | function browserErrors(page) {
  12  |   const errors = [];
  13  |   page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  14  |   page.on("console", (message) => {
  15  |     if (message.type() === "error") errors.push(`console: ${message.text()}`);
  16  |   });
  17  |   return errors;
  18  | }
  19  | 
  20  | function shiftDate(value, days) {
  21  |   const date = new Date(`${value}T12:00:00`);
  22  |   date.setDate(date.getDate() + days);
  23  |   return [
  24  |     date.getFullYear(),
  25  |     String(date.getMonth() + 1).padStart(2, "0"),
  26  |     String(date.getDate()).padStart(2, "0"),
  27  |   ].join("-");
  28  | }
  29  | 
  30  | function monthPart(value) {
  31  |   return String(value).slice(0, 7);
  32  | }
  33  | 
  34  | function yearPart(value) {
  35  |   return Number(String(value).slice(0, 4));
  36  | }
  37  | 
  38  | async function openAppPage(browser, baseURL, role, viewport) {
  39  |   const context = await browser.newContext({
  40  |     viewport: { width: viewport.width, height: viewport.height },
  41  |   });
  42  |   const api = await authenticate(context, role);
  43  |   const page = await context.newPage();
  44  |   const errors = browserErrors(page);
  45  |   return { api, context, errors, page, viewport };
  46  | }
  47  | 
  48  | async function gotoAppPage(session, baseURL, route) {
  49  |   await session.page.goto(`${baseURL}${route}`, { waitUntil: "networkidle" });
  50  |   await expect(session.page.locator("#main-content")).toBeVisible();
  51  | }
  52  | 
  53  | async function assertBrowserHealthy(session, route) {
> 54  |   assert.deepEqual(session.errors, [], `${route} emitted browser errors`);
      |          ^ AssertionError: /staff/report emitted browser errors
  55  | }
  56  | 
  57  | function pickerRoot(input) {
  58  |   return input.locator("xpath=ancestor::*[@data-date-picker-root][1]");
  59  | }
  60  | 
  61  | async function assertPickerInputContract(input, expectedType) {
  62  |   const root = pickerRoot(input);
  63  |   assert.ok(await root.count(), "date input must have a data-date-picker-root wrapper");
  64  |   assert.ok(
  65  |     (await root.getAttribute("data-date-picker-root")) !== null,
  66  |     "date picker root marker is missing"
  67  |   );
  68  |   assert.ok(
  69  |     (await input.getAttribute("data-date-input")) !== null,
  70  |     "date input marker is missing"
  71  |   );
  72  |   await expect(input).toHaveAttribute("type", expectedType);
  73  |   const trigger = root.getByRole("button", { name: "Open calendar", exact: true });
  74  |   await expect(trigger).toHaveCount(1);
  75  |   return { root, trigger };
  76  | }
  77  | 
  78  | async function openCalendar(input, expectedLabel) {
  79  |   const { root, trigger } = await assertPickerInputContract(
  80  |     input,
  81  |     expectedLabel === "Choose month" ? "month" : "date"
  82  |   );
  83  |   await trigger.click();
  84  |   const calendar = input.page().locator('[data-date-calendar][role="dialog"]').last();
  85  |   await expect(calendar).toBeVisible();
  86  |   await expect(calendar).toHaveAttribute("aria-label", expectedLabel);
  87  |   const parentTag = await calendar.evaluate((element) => element.parentElement?.tagName);
  88  |   assert.equal(parentTag, "BODY", "calendar must be portaled directly under body");
  89  |   await expect(calendar).toHaveAttribute("data-placement", /^(above|below)$/);
  90  |   return { calendar, root, trigger };
  91  | }
  92  | 
  93  | async function assertFullDateLabel(dayButton) {
  94  |   const [date, label] = await Promise.all([
  95  |     dayButton.getAttribute("data-date"),
  96  |     dayButton.getAttribute("aria-label"),
  97  |   ]);
  98  |   const expected = await dayButton.evaluate((element) => new Intl.DateTimeFormat(
  99  |     undefined,
  100 |     { dateStyle: "full" }
  101 |   ).format(new Date(`${element.dataset.date}T12:00:00`)));
  102 |   assert.ok(date, "day button needs an ISO data-date");
  103 |   assert.equal(label, expected, `${date} needs the browser-locale full-date label`);
  104 | }
  105 | 
  106 | async function assertDateCalendar(calendar) {
  107 |   const previous = calendar.getByRole("button", { name: "Previous month", exact: true });
  108 |   const next = calendar.getByRole("button", { name: "Next month", exact: true });
  109 |   await expect(previous).toBeVisible();
  110 |   await expect(next).toBeVisible();
  111 | 
  112 |   const year = calendar.getByRole("spinbutton", { name: "Calendar year", exact: true });
  113 |   await expect(year).toBeVisible();
  114 |   await expect(year).toHaveAttribute("type", "number");
  115 | 
  116 |   const month = calendar.getByRole("combobox", { name: "Calendar month", exact: true });
  117 |   await expect(month).toBeVisible();
  118 |   await month.click();
  119 |   const monthMenu = calendar.page().getByRole("listbox").last();
  120 |   await expect(monthMenu).toBeVisible();
  121 |   await expect(monthMenu.getByRole("option")).toHaveCount(12);
  122 |   await calendar.page().keyboard.press("Escape");
  123 |   await expect(monthMenu).toBeHidden();
  124 | 
  125 |   const days = calendar.locator('button[data-date]');
  126 |   await expect(days).not.toHaveCount(0);
  127 |   const selected = calendar.locator('button[data-date][data-selected]');
  128 |   await expect(selected).toHaveCount(1);
  129 |   const selectedCell = selected.locator("xpath=ancestor::*[@role='gridcell'][1]");
  130 |   await expect(selectedCell).toHaveAttribute("aria-selected", "true");
  131 |   await expect(calendar.locator('button[data-date][data-today]')).toHaveCount(1);
  132 |   await expect(calendar.locator('button[data-date][data-outside-month]')).not.toHaveCount(0);
  133 |   await expect(calendar.getByRole("gridcell")).not.toHaveCount(0);
  134 |   await assertFullDateLabel(days.first());
  135 | 
  136 |   return { days, month, next, previous, selected, year };
  137 | }
  138 | 
  139 | async function focusedButton(calendar, selector) {
  140 |   const focused = calendar.locator(`${selector}:focus`);
  141 |   await expect(focused).toHaveCount(1);
  142 |   return focused;
  143 | }
  144 | 
  145 | async function assertDateKeyboardAndDismiss(input) {
  146 |   const { calendar, trigger } = await openCalendar(input, "Choose date");
  147 |   const focusedInitially = await focusedButton(calendar, "button[data-date]");
  148 |   const initialValue = await focusedInitially.getAttribute("data-date");
  149 | 
  150 |   await input.page().keyboard.press("ArrowRight");
  151 |   const afterArrow = await focusedButton(calendar, "button[data-date]");
  152 |   const afterArrowValue = await afterArrow.getAttribute("data-date");
  153 |   assert.notEqual(afterArrowValue, initialValue, "ArrowRight should move the roving day");
  154 | 
```