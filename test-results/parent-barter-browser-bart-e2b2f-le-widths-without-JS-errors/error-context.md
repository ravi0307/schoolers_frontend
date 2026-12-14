# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: parent-barter-browser.spec.mjs >> barter and notifications render at desktop and mobile widths without JS errors
- Location: tests/parent-barter-browser.spec.mjs:290:1

# Error details

```
Error: expect(received).toEqual(expected) // deep equality

- Expected  -  1
+ Received  + 26

- Array []
+ Array [
+   "A props object containing a \"key\" prop is being spread into JSX:
+   let props = %s;
+   <%s {...props} />
+ React keys must be passed directly to JSX without using spread:
+   let props = %s;
+   <%s key={someKey} {...props} /> {key: someKey, to: ..., onClick: ..., aria-label: ..., onMouseEnter: ..., onMouseLeave: ..., onFocus: ..., onBlur: ..., end: ..., className: ..., children: ...} NavLink {to: ..., onClick: ..., aria-label: ..., onMouseEnter: ..., onMouseLeave: ..., onFocus: ..., onBlur: ..., end: ..., className: ..., children: ...} NavLink",
+   "A props object containing a \"key\" prop is being spread into JSX:
+   let props = %s;
+   <%s {...props} />
+ React keys must be passed directly to JSX without using spread:
+   let props = %s;
+   <%s key={someKey} {...props} /> {key: someKey, to: ..., onClick: ..., aria-label: ..., onMouseEnter: ..., onMouseLeave: ..., onFocus: ..., onBlur: ..., end: ..., className: ..., children: ...} NavLink {to: ..., onClick: ..., aria-label: ..., onMouseEnter: ..., onMouseLeave: ..., onFocus: ..., onBlur: ..., end: ..., className: ..., children: ...} NavLink",
+   "A props object containing a \"key\" prop is being spread into JSX:
+   let props = %s;
+   <%s {...props} />
+ React keys must be passed directly to JSX without using spread:
+   let props = %s;
+   <%s key={someKey} {...props} /> {key: someKey, to: ..., onClick: ..., aria-label: ..., onMouseEnter: ..., onMouseLeave: ..., onFocus: ..., onBlur: ..., end: ..., className: ..., children: ...} NavLink {to: ..., onClick: ..., aria-label: ..., onMouseEnter: ..., onMouseLeave: ..., onFocus: ..., onBlur: ..., end: ..., className: ..., children: ...} NavLink",
+   "A props object containing a \"key\" prop is being spread into JSX:
+   let props = %s;
+   <%s {...props} />
+ React keys must be passed directly to JSX without using spread:
+   let props = %s;
+   <%s key={someKey} {...props} /> {key: someKey, to: ..., onClick: ..., aria-label: ..., onMouseEnter: ..., onMouseLeave: ..., onFocus: ..., onBlur: ..., end: ..., className: ..., children: ...} NavLink {to: ..., onClick: ..., aria-label: ..., onMouseEnter: ..., onMouseLeave: ..., onFocus: ..., onBlur: ..., end: ..., className: ..., children: ...} NavLink",
+ ]
```

# Page snapshot

```yaml
- generic [ref=e3]:
  - banner [ref=e4]:
    - button "Open navigation menu" [ref=e5] [cursor=pointer]:
      - img [ref=e6]
    - generic [ref=e7]: Test School
    - generic [ref=e8]: PARENT PORTAL
  - main [ref=e9]:
    - generic [ref=e10]:
      - generic [ref=e11]:
        - generic [ref=e13]:
          - generic [ref=e14]: AS
          - generic [ref=e15]: Viewing child
          - combobox "Viewing child" [ref=e16] [cursor=pointer]:
            - option "Aarav Sharma — Class undefined" [selected]
          - img
        - generic [ref=e17]:
          - button "Notifications" [ref=e19] [cursor=pointer]:
            - img [ref=e20]
          - link [ref=e23] [cursor=pointer]:
            - /url: /parent/profile
            - generic [ref=e24]: DG
      - main [ref=e26]:
        - generic [ref=e27]:
          - generic [ref=e28]:
            - heading "Notifications" [level=1] [ref=e30]
            - paragraph [ref=e31]: Important updates and activity related to your child.
          - button "Mark all as read" [disabled] [ref=e33]:
            - img [ref=e34]
            - text: Mark all as read
        - generic [ref=e37]:
          - generic [ref=e38]:
            - generic [ref=e39]: Search
            - generic [ref=e40]:
              - textbox "Search" [ref=e42]:
                - /placeholder: Search notifications
              - button "Apply search" [ref=e43] [cursor=pointer]:
                - img [ref=e44]
          - generic [ref=e47]:
            - generic [ref=e48]: Category
            - generic [ref=e49]:
              - combobox "Category" [ref=e50] [cursor=pointer]:
                - generic [ref=e51]: All categories
                - generic [ref=e52]: ⌄
              - combobox
          - generic [ref=e53]:
            - generic [ref=e54]: Priority
            - generic [ref=e55]:
              - combobox "Priority" [ref=e56] [cursor=pointer]:
                - generic [ref=e57]: All priorities
                - generic [ref=e58]: ⌄
              - combobox
          - generic [ref=e59]:
            - generic [ref=e60]: Status
            - generic [ref=e61]:
              - combobox "Status" [ref=e62] [cursor=pointer]:
                - generic [ref=e63]: All
                - generic [ref=e64]: ⌄
              - combobox
          - generic [ref=e65]:
            - generic [ref=e66]: Sort
            - generic [ref=e67]:
              - combobox "Sort" [ref=e68] [cursor=pointer]:
                - generic [ref=e69]: Newest first
                - generic [ref=e70]: ⌄
              - combobox
          - button "Reset" [ref=e71] [cursor=pointer]:
            - img [ref=e72]
            - text: Reset
        - status [ref=e75]:
          - generic [ref=e77]: Loading notifications
```

# Test source

```ts
  208 |   await expect(save).toBeDisabled();
  209 | });
  210 | 
  211 | test("exchange inventory failures are shown and retryable beside the selector", async ({ page }) => {
  212 |   let failMyListings = true;
  213 |   await installApiFixtures(page, {
  214 |     listings: () => ({ body: { items: [EXCHANGE_LISTING], total: 1 } }),
  215 |     listingDetail: () => ({ body: EXCHANGE_LISTING }),
  216 |     myListings: () => failMyListings
  217 |       ? { status: 500, body: { detail: "Exchange inventory unavailable" } }
  218 |       : { body: { items: [EXCHANGE_INVENTORY], total: 1 } },
  219 |   });
  220 | 
  221 |   await page.goto("/parent/barter");
  222 |   await page.getByRole("button", { name: "View Details" }).click();
  223 |   const dialog = page.getByRole("dialog");
  224 | 
  225 |   await expect(dialog.getByText("Exchange inventory unavailable")).toBeVisible();
  226 |   const selector = dialog.getByRole("combobox", { name: "Select one of my listings" });
  227 |   await expect(selector).toBeDisabled();
  228 |   await expect(selector.locator("option")).toHaveCount(1);
  229 |   await expect(selector.locator("option")).toHaveText("Inventory unavailable");
  230 |   await expect(dialog.getByRole("button", { name: "Propose Exchange" })).toBeDisabled();
  231 | 
  232 |   failMyListings = false;
  233 |   await dialog.getByRole("button", { name: "Retry" }).click();
  234 |   await expect(dialog.getByText("Exchange inventory unavailable")).toHaveCount(0);
  235 |   await expect(selector).toBeEnabled();
  236 |   await selector.selectOption("88");
  237 |   await expect(dialog.getByRole("button", { name: "Propose Exchange" })).toBeEnabled();
  238 | });
  239 | 
  240 | test("cancelling a pending image upload does not create unrevoked blob previews", async ({ page }) => {
  241 |   await page.addInitScript(() => {
  242 |     const createObjectURL = URL.createObjectURL.bind(URL);
  243 |     window.__createdFilePreviews = [];
  244 |     URL.createObjectURL = (value) => {
  245 |       if (typeof File !== "undefined" && value instanceof File) {
  246 |         window.__createdFilePreviews.push(value.name);
  247 |       }
  248 |       return createObjectURL(value);
  249 |     };
  250 |   });
  251 |   await installApiFixtures(page);
  252 | 
  253 |   let uploadStarted = false;
  254 |   let uploadFinished = false;
  255 |   let releaseUpload;
  256 |   const uploadGate = new Promise((resolve) => {
  257 |     releaseUpload = resolve;
  258 |   });
  259 |   await page.route("**/api/v1/barter/images", async (route) => {
  260 |     uploadStarted = true;
  261 |     await uploadGate;
  262 |     await route.fulfill({
  263 |       status: 200,
  264 |       contentType: "application/json",
  265 |       body: JSON.stringify([{ image_id: 9, file_url: "https://example.test/9.png" }]),
  266 |     });
  267 |     uploadFinished = true;
  268 |   });
  269 | 
  270 |   await page.goto("/parent/barter");
  271 |   await page.getByRole("button", { name: "Create Listing" }).click();
  272 |   const dialog = page.getByRole("dialog");
  273 |   await dialog.getByLabel("Upload listing images").setInputFiles({
  274 |     name: "pending-upload.png",
  275 |     mimeType: "image/png",
  276 |     buffer: Buffer.from("fake-image-bytes"),
  277 |   });
  278 |   await expect.poll(() => uploadStarted).toBe(true);
  279 |   await expect(dialog.getByText("Uploading images…")).toBeVisible();
  280 | 
  281 |   await dialog.getByRole("button", { name: "Cancel" }).click();
  282 |   await expect(dialog).toHaveCount(0);
  283 |   releaseUpload();
  284 |   await expect.poll(() => uploadFinished).toBe(true);
  285 |   await page.waitForTimeout(100);
  286 | 
  287 |   expect(await page.evaluate(() => window.__createdFilePreviews)).toEqual([]);
  288 | });
  289 | 
  290 | test("barter and notifications render at desktop and mobile widths without JS errors", async ({ page }) => {
  291 |   const errors = [];
  292 |   page.on("pageerror", (error) => errors.push(error.message));
  293 |   page.on("console", (message) => {
  294 |     if (message.type() === "error" && !message.text().includes("favicon")) {
  295 |       errors.push(message.text());
  296 |     }
  297 |   });
  298 |   await installApiFixtures(page);
  299 | 
  300 |   for (const path of ["/parent/barter", "/parent/notifications"]) {
  301 |     for (const width of [1440, 390]) {
  302 |       await page.setViewportSize({ width, height: 900 });
  303 |       await page.goto(path);
  304 |       await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  305 |     }
  306 |   }
  307 | 
> 308 |   expect(errors).toEqual([]);
      |                  ^ Error: expect(received).toEqual(expected) // deep equality
  309 | });
  310 | 
```