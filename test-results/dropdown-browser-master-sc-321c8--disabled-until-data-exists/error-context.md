# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: dropdown-browser.spec.mjs >> master school location dropdowns keep dependent controls disabled until data exists
- Location: tests/dropdown-browser.spec.mjs:325:1

# Error details

```
AssertionError: /master/schools at 390px emitted browser errors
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
  2   | import { expect, test } from "@playwright/test";
  3   | import {
  4   |   TARGET_WIDTHS,
  5   |   assertNoWrites,
  6   |   authenticate,
  7   | } from "./dropdown-fixtures.mjs";
  8   | 
  9   | const VIEWPORT_HEIGHT = {
  10  |   390: 844,
  11  |   768: 1024,
  12  |   1440: 900,
  13  | };
  14  | 
  15  | function browserErrors(page) {
  16  |   const errors = [];
  17  |   page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  18  |   page.on("console", (message) => {
  19  |     if (message.type() === "error") errors.push(`console: ${message.text()}`);
  20  |   });
  21  |   return errors;
  22  | }
  23  | 
  24  | async function openPage(browser, baseURL, role, width) {
  25  |   const context = await browser.newContext({
  26  |     viewport: { width, height: VIEWPORT_HEIGHT[width] },
  27  |   });
  28  |   const api = await authenticate(context, role);
  29  |   const page = await context.newPage();
  30  |   const errors = browserErrors(page);
  31  |   return { context, api, errors, page, baseURL };
  32  | }
  33  | 
  34  | async function gotoRoute(page, baseURL, route) {
  35  |   await page.goto(`${baseURL}${route}`, { waitUntil: "networkidle" });
  36  |   await expect(page.locator("#main-content")).toBeVisible();
  37  | }
  38  | 
  39  | function assertBrowserHealthy(errors, route, width) {
> 40  |   assert.deepEqual(errors, [], `${route} at ${width}px emitted browser errors`);
      |          ^ AssertionError: /master/schools at 390px emitted browser errors
  41  | }
  42  | 
  43  | function assertLightSurface(color, label) {
  44  |   const match = color.match(/rgba?\(([^)]+)\)/);
  45  |   assert.ok(match, `${label} should have a computed RGB background`);
  46  |   const [red, green, blue] = match[1].split(",").map((part) => Number.parseFloat(part.trim()));
  47  |   const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  48  |   assert.ok(luminance >= 0.8, `${label} should be a light surface, got ${color}`);
  49  | }
  50  | 
  51  | async function menuFor(page) {
  52  |   const menu = page.getByRole("listbox").last();
  53  |   await expect(menu).toBeVisible();
  54  |   await expect.poll(() => menu.getAttribute("data-placement")).toMatch(/^(above|below)$/);
  55  |   return menu;
  56  | }
  57  | 
  58  | async function assertMenuGeometryAndContrast(trigger, menu) {
  59  |   const [triggerBox, menuBox, triggerStyle, menuStyle] = await Promise.all([
  60  |     trigger.boundingBox(),
  61  |     menu.boundingBox(),
  62  |     trigger.evaluate((element) => {
  63  |       const style = getComputedStyle(element);
  64  |       return { backgroundColor: style.backgroundColor, color: style.color };
  65  |     }),
  66  |     menu.evaluate((element) => {
  67  |       const style = getComputedStyle(element);
  68  |       return { backgroundColor: style.backgroundColor, color: style.color };
  69  |     }),
  70  |   ]);
  71  | 
  72  |   assert.ok(triggerBox, "combobox has no bounding box");
  73  |   assert.ok(menuBox, "open listbox has no bounding box");
  74  |   assert.ok(Math.abs(menuBox.width - triggerBox.width) <= 1.5, "menu width must match trigger width");
  75  |   assert.ok(Math.abs(menuBox.x - triggerBox.x) <= 1.5, "menu left edge must match trigger left edge");
  76  | 
  77  |   const placement = await menu.getAttribute("data-placement");
  78  |   const gap = placement === "above"
  79  |     ? triggerBox.y - (menuBox.y + menuBox.height)
  80  |     : menuBox.y - (triggerBox.y + triggerBox.height);
  81  |   assert.ok(Math.abs(gap - 4) <= 1.5, `menu gap should be 4px, got ${gap}`);
  82  | 
  83  |   assertLightSurface(triggerStyle.backgroundColor, "combobox");
  84  |   assert.equal(triggerStyle.color, "rgb(20, 44, 59)");
  85  |   assert.equal(menuStyle.backgroundColor, "rgb(255, 255, 255)");
  86  |   assert.equal(menuStyle.color, "rgb(20, 44, 59)");
  87  | }
  88  | 
  89  | async function openAndInspect(trigger) {
  90  |   await trigger.click();
  91  |   const menu = await menuFor(trigger.page());
  92  |   await assertMenuGeometryAndContrast(trigger, menu);
  93  | 
  94  |   const options = menu.getByRole("option");
  95  |   await expect(options).not.toHaveCount(0);
  96  |   const selected = menu.getByRole("option", { selected: true });
  97  |   await expect(selected).toHaveCount(1);
  98  |   const selectedStyle = await selected.evaluate((element) => {
  99  |     const style = getComputedStyle(element);
  100 |     return { backgroundColor: style.backgroundColor, color: style.color };
  101 |   });
  102 |   assert.notEqual(selectedStyle.backgroundColor, "rgba(0, 0, 0, 0)");
  103 |   assert.equal(selectedStyle.color, "rgb(20, 44, 59)");
  104 | 
  105 |   await selected.hover();
  106 |   const hoveredBackground = await selected.evaluate((element) => getComputedStyle(element).backgroundColor);
  107 |   assert.notEqual(hoveredBackground, "rgb(255, 255, 255)", "hovered/selected option needs a visible light surface");
  108 |   return { menu, options, selected };
  109 | }
  110 | 
  111 | async function chooseFirstDifferentOption(trigger) {
  112 |   const { menu, options, selected } = await openAndInspect(trigger);
  113 |   const selectedText = (await selected.textContent()).trim();
  114 |   let choice = null;
  115 |   for (let index = 0; index < await options.count(); index += 1) {
  116 |     const candidate = options.nth(index);
  117 |     if (await candidate.getAttribute("aria-disabled") === "true") continue;
  118 |     if ((await candidate.textContent()).trim() !== selectedText) {
  119 |       choice = candidate;
  120 |       break;
  121 |     }
  122 |   }
  123 |   assert.ok(choice, "dropdown needs at least two enabled options");
  124 |   const label = (await choice.textContent()).trim();
  125 |   await choice.hover();
  126 |   const optionStyle = await choice.evaluate((element) => {
  127 |     const style = getComputedStyle(element);
  128 |     return { backgroundColor: style.backgroundColor, color: style.color };
  129 |   });
  130 |   assert.equal(optionStyle.color, "rgb(20, 44, 59)");
  131 |   assert.notEqual(optionStyle.backgroundColor, "rgb(255, 255, 255)");
  132 |   await choice.click();
  133 |   await expect(menu).toBeHidden();
  134 |   await expect(trigger).toContainText(label);
  135 |   return label;
  136 | }
  137 | 
  138 | async function exerciseKeyboardAndDismiss(trigger) {
  139 |   await trigger.focus();
  140 |   await trigger.press("Enter");
```