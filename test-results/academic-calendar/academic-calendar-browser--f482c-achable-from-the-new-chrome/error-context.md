# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: academic-calendar-browser.spec.mjs >> academic year and terms management stay reachable from the new chrome
- Location: tests/academic-calendar-browser.spec.mjs:428:1

# Error details

```
Test timeout of 120000ms exceeded.
```

```
Error: locator.click: Test timeout of 120000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: /Terms & events in 2026-27/ })

```

# Page snapshot

```yaml
- generic [ref=e3]:
  - complementary "Primary navigation" [ref=e4]:
    - generic [ref=e5]:
      - generic [ref=e6]:
        - generic [ref=e7]:
          - img [ref=e8]
          - generic [ref=e11]: Schoolers
        - button "Collapse sidebar" [ref=e12] [cursor=pointer]:
          - img [ref=e13]
      - generic [ref=e16]:
        - generic [ref=e17]: BH
        - generic [ref=e18]:
          - generic [ref=e19]: Blue Horizon Academy
          - generic [ref=e20]: ADMIN PORTAL
    - navigation "Portal" [ref=e21]:
      - link "Dashboard" [ref=e22] [cursor=pointer]:
        - /url: /admin/dashboard
        - img [ref=e23]
        - generic [ref=e26]: Dashboard
      - group "School Operations" [ref=e27]:
        - paragraph [ref=e28]: School Operations
        - button "Commute" [ref=e30] [cursor=pointer]:
          - img [ref=e31]
          - generic [ref=e35]: Commute
          - img [ref=e36]
        - link "Leave Requests" [ref=e38] [cursor=pointer]:
          - /url: /admin/leave
          - img [ref=e39]
          - generic [ref=e41]: Leave Requests
        - link "Holidays" [ref=e42] [cursor=pointer]:
          - /url: /admin/holidays
          - img [ref=e43]
          - generic [ref=e49]: Holidays
        - link "Manage Timetable" [ref=e50] [cursor=pointer]:
          - /url: /admin/timetable
          - img [ref=e51]
          - generic [ref=e55]: Manage Timetable
      - group "Communication" [ref=e56]:
        - paragraph [ref=e57]: Communication
        - link "Broadcast" [ref=e58] [cursor=pointer]:
          - /url: /admin/broadcast
          - img [ref=e59]
          - generic [ref=e62]: Broadcast
        - link "Notifications" [ref=e63] [cursor=pointer]:
          - /url: /admin/notifications
          - img [ref=e64]
          - generic [ref=e67]: Notifications
        - link "Gallery" [ref=e68] [cursor=pointer]:
          - /url: /admin/gallery
          - img [ref=e69]
          - generic [ref=e73]: Gallery
        - link "Contact Support" [ref=e74] [cursor=pointer]:
          - /url: /admin/support
          - img [ref=e75]
          - generic [ref=e82]: Contact Support
      - group "People & Learning" [ref=e83]:
        - paragraph [ref=e84]: People & Learning
        - link "Students" [ref=e85] [cursor=pointer]:
          - /url: /admin/students
          - img [ref=e86]
          - generic [ref=e91]: Students
        - link "Classes" [ref=e92] [cursor=pointer]:
          - /url: /admin/classes
          - img [ref=e93]
          - generic [ref=e98]: Classes
        - link "Subjects" [ref=e99] [cursor=pointer]:
          - /url: /admin/subjects
          - img [ref=e100]
          - generic [ref=e102]: Subjects
        - link "Staff" [ref=e103] [cursor=pointer]:
          - /url: /admin/staff
          - img [ref=e104]
          - generic [ref=e108]: Staff
        - generic [ref=e109]:
          - button "Academics" [expanded] [ref=e110] [cursor=pointer]:
            - img [ref=e111]
            - generic [ref=e114]: Academics
            - img [ref=e115]
          - generic [ref=e117]:
            - link "Academic Calendar" [ref=e118] [cursor=pointer]:
              - /url: /admin/academic-calendar
              - img [ref=e119]
              - generic [ref=e121]: Academic Calendar
            - link "Exam Settings" [ref=e122] [cursor=pointer]:
              - /url: /admin/exam-settings
              - img [ref=e123]
              - generic [ref=e125]: Exam Settings
            - link "Examinations" [ref=e126] [cursor=pointer]:
              - /url: /admin/examinations
              - img [ref=e127]
              - generic [ref=e130]: Examinations
            - link "Marks Entry" [ref=e131] [cursor=pointer]:
              - /url: /admin/marks-entry
              - img [ref=e132]
              - generic [ref=e135]: Marks Entry
            - link "Exam Results" [ref=e136] [cursor=pointer]:
              - /url: /admin/exam-results
              - img [ref=e137]
              - generic [ref=e139]: Exam Results
            - link "Promotion" [ref=e140] [cursor=pointer]:
              - /url: /admin/promotion
              - img [ref=e141]
              - generic [ref=e146]: Promotion
      - group "Finance & Insights" [ref=e147]:
        - paragraph [ref=e148]: Finance & Insights
        - link "Accounts" [ref=e149] [cursor=pointer]:
          - /url: /admin/accounts
          - img [ref=e150]
          - generic [ref=e153]: Accounts
        - link "Reporting" [ref=e154] [cursor=pointer]:
          - /url: /admin/reports
          - img [ref=e155]
          - generic [ref=e157]: Reporting
      - group "Website" [ref=e158]:
        - paragraph [ref=e159]: Website
        - link "Build Your Site" [ref=e160] [cursor=pointer]:
          - /url: /admin/build-your-site
          - img [ref=e161]
          - generic [ref=e163]: Build Your Site
    - generic [ref=e164]:
      - link "My Profile" [ref=e165] [cursor=pointer]:
        - /url: /admin/profile
        - img [ref=e166]
        - generic [ref=e169]: My Profile
      - button "Sign Out" [ref=e170] [cursor=pointer]:
        - img [ref=e171]
        - generic [ref=e174]: Sign Out
  - main [ref=e175]:
    - generic [ref=e176]:
      - generic [ref=e177]:
        - generic [ref=e178]:
          - generic [ref=e179]:
            - heading "Academic Calendar" [level=1] [ref=e180]
            - paragraph [ref=e181]: Manage academic years, terms, holidays and school events.
          - generic [ref=e182]:
            - generic [ref=e183]:
              - generic [ref=e184]: Academic Year
              - combobox "Academic year" [ref=e185] [cursor=pointer]:
                - option "All academic years"
                - option "2026-27 (01 Jun 2026 – 31 May 2027)" [selected]
                - option "2025-26 (01 Jun 2025 – 31 May 2026)"
                - option "2024-25 (01 Jun 2024 – 31 May 2025)"
            - button "Add Academic Year" [active] [ref=e186] [cursor=pointer]:
              - img [ref=e187]
              - text: Add Academic Year
            - button "Add Event" [ref=e188] [cursor=pointer]:
              - img [ref=e189]
              - text: Add Event
        - generic [ref=e190]:
          - generic [ref=e191]:
            - img [ref=e193]
            - generic [ref=e195]:
              - paragraph [ref=e196]: 2026-27
              - generic [ref=e197]:
                - generic [ref=e198]: Current Academic Year
                - generic [ref=e199]: Active
          - generic [ref=e200]:
            - img [ref=e202]
            - generic [ref=e206]:
              - paragraph [ref=e207]: "9"
              - generic [ref=e209]: Total Events
              - paragraph [ref=e210]: Exams, holidays, results and other events
          - generic [ref=e211]:
            - img [ref=e213]
            - generic [ref=e216]:
              - paragraph [ref=e217]: "2"
              - generic [ref=e219]: Examination Periods
              - paragraph [ref=e220]: Unit, Mid-Term, Annual
          - generic [ref=e221]:
            - img [ref=e223]
            - generic [ref=e226]:
              - paragraph [ref=e227]: "4"
              - generic [ref=e229]: Holidays
              - paragraph [ref=e230]: Planned school holidays
      - generic [ref=e231]:
        - complementary [ref=e232]:
          - region [ref=e233]:
            - generic [ref=e234]:
              - heading [level=2] [ref=e235]: Academic Years
              - button [ref=e236] [cursor=pointer]:
                - text: View All
                - img [ref=e237]
            - generic [ref=e240]:
              - generic [ref=e241]:
                - button [pressed] [ref=e242] [cursor=pointer]:
                  - generic [ref=e243]:
                    - generic [ref=e244]: 2026-27
                    - generic [ref=e245]: Active
                  - generic [ref=e246]: 01 Jun 2026 – 31 May 2027
                - button [ref=e247] [cursor=pointer]: Deactivate
              - generic [ref=e248]:
                - button [ref=e249] [cursor=pointer]:
                  - generic [ref=e250]:
                    - generic [ref=e251]: 2025-26
                    - generic [ref=e252]: Completed
                  - generic [ref=e253]: 01 Jun 2025 – 31 May 2026
                - button [ref=e254] [cursor=pointer]: Activate
              - generic [ref=e255]:
                - button [ref=e256] [cursor=pointer]:
                  - generic [ref=e257]:
                    - generic [ref=e258]: 2024-25
                    - generic [ref=e259]: Inactive
                  - generic [ref=e260]: 01 Jun 2024 – 31 May 2025
                - button [ref=e261] [cursor=pointer]: Activate
            - button [ref=e262] [cursor=pointer]:
              - img [ref=e263]
              - text: Terms & events in 2026-27
          - region [ref=e266]:
            - heading [level=2] [ref=e268]: Event Categories
            - generic [ref=e269]:
              - generic [ref=e270]:
                - generic [ref=e272]: Examination
                - generic [ref=e273]: "2"
              - generic [ref=e274]:
                - generic [ref=e276]: Result Publication
                - generic [ref=e277]: "1"
              - generic [ref=e278]:
                - generic [ref=e280]: Holiday
                - generic [ref=e281]: "4"
              - generic [ref=e282]:
                - generic [ref=e284]: School Event
                - generic [ref=e285]: "2"
              - generic [ref=e286]:
                - generic [ref=e288]: Other
                - generic [ref=e289]: "0"
        - region "Academic calendar" [ref=e290]:
          - generic [ref=e291]:
            - generic [ref=e292]:
              - button "Previous" [ref=e293] [cursor=pointer]:
                - img [ref=e294]
              - button "Next" [ref=e296] [cursor=pointer]:
                - img [ref=e297]
              - generic [ref=e299]:
                - generic [ref=e300]: September 2026
                - img [ref=e301]
            - generic [ref=e303]:
              - group "Calendar view" [ref=e304]:
                - button "Month" [pressed] [ref=e305] [cursor=pointer]:
                  - img [ref=e306]
                  - generic [ref=e308]: Month
                - button "Week" [ref=e309] [cursor=pointer]:
                  - img [ref=e310]
                  - generic [ref=e312]: Week
                - button "List" [ref=e313] [cursor=pointer]:
                  - img [ref=e314]
                  - generic [ref=e315]: List
              - button "Today" [ref=e316] [cursor=pointer]:
                - img [ref=e317]
                - text: Today
          - generic [ref=e320]:
            - generic [ref=e321]:
              - generic [ref=e322]: Sun
              - generic [ref=e323]: Mon
              - generic [ref=e324]: Tue
              - generic [ref=e325]: Wed
              - generic [ref=e326]: Thu
              - generic [ref=e327]: Fri
              - generic [ref=e328]: Sat
            - generic [ref=e329]:
              - gridcell "30" [ref=e330] [cursor=pointer]:
                - generic [ref=e331]: "30"
              - gridcell "31" [ref=e332] [cursor=pointer]:
                - generic [ref=e333]: "31"
              - gridcell "1" [ref=e334] [cursor=pointer]:
                - generic [ref=e335]: "1"
              - gridcell "2" [ref=e336] [cursor=pointer]:
                - generic [ref=e337]: "2"
              - gridcell "3" [ref=e338] [cursor=pointer]:
                - generic [ref=e339]: "3"
              - gridcell "4" [ref=e340] [cursor=pointer]:
                - generic [ref=e341]: "4"
              - gridcell "5" [ref=e342] [cursor=pointer]:
                - generic [ref=e343]: "5"
            - generic [ref=e344]:
              - gridcell "6" [ref=e345] [cursor=pointer]:
                - generic [ref=e346]: "6"
              - gridcell "7" [ref=e347] [cursor=pointer]:
                - generic [ref=e348]: "7"
              - gridcell "8" [ref=e349] [cursor=pointer]:
                - generic [ref=e350]: "8"
              - gridcell "9" [ref=e351] [cursor=pointer]:
                - generic [ref=e352]: "9"
              - gridcell "10" [ref=e353] [cursor=pointer]:
                - generic [ref=e354]: "10"
              - gridcell "11" [ref=e355] [cursor=pointer]:
                - generic [ref=e356]: "11"
              - gridcell "12" [ref=e357] [cursor=pointer]:
                - generic [ref=e358]: "12"
              - button "Mid-Term Examination" [ref=e360] [cursor=pointer]:
                - img [ref=e361]
                - generic [ref=e363]: Mid-Term Examination
            - generic [ref=e364]:
              - gridcell "13" [ref=e365] [cursor=pointer]:
                - generic [ref=e366]: "13"
              - gridcell "14" [ref=e367] [cursor=pointer]:
                - generic [ref=e368]: "14"
              - gridcell "15" [ref=e369] [cursor=pointer]:
                - generic [ref=e370]: "15"
              - gridcell "16" [ref=e371] [cursor=pointer]:
                - generic [ref=e372]: "16"
              - gridcell "17" [ref=e373] [cursor=pointer]:
                - generic [ref=e374]: "17"
              - gridcell "18" [ref=e375] [cursor=pointer]:
                - generic [ref=e376]: "18"
              - gridcell "19 PTM" [ref=e377] [cursor=pointer]:
                - generic [ref=e378]: "19"
                - button "PTM" [ref=e379]:
                  - img [ref=e380]
                  - generic [ref=e382]: PTM
            - generic [ref=e383]:
              - gridcell "20" [ref=e384] [cursor=pointer]:
                - generic [ref=e385]: "20"
              - gridcell "21" [ref=e386] [cursor=pointer]:
                - generic [ref=e387]: "21"
              - gridcell "22 Science Fair" [ref=e388] [cursor=pointer]:
                - generic [ref=e389]: "22"
                - button "Science Fair" [ref=e390]:
                  - img [ref=e391]
                  - generic [ref=e393]: Science Fair
              - gridcell "23" [ref=e394] [cursor=pointer]:
                - generic [ref=e395]: "23"
              - gridcell "24" [ref=e396] [cursor=pointer]:
                - generic [ref=e397]: "24"
              - gridcell "25 Eid-e-Milad" [ref=e398] [cursor=pointer]:
                - generic [ref=e399]: "25"
                - link "Eid-e-Milad" [ref=e400]:
                  - /url: /admin/holidays
                  - img [ref=e401]
                  - generic [ref=e404]: Eid-e-Milad
              - gridcell "26" [ref=e405] [cursor=pointer]:
                - generic [ref=e406]: "26"
            - generic [ref=e407]:
              - gridcell "27" [ref=e408] [cursor=pointer]:
                - generic [ref=e409]: "27"
              - gridcell "28 Mid-Term Results" [ref=e410] [cursor=pointer]:
                - generic [ref=e411]: "28"
                - button "Mid-Term Results" [ref=e412]:
                  - img [ref=e413]
                  - generic [ref=e419]: Mid-Term Results
              - gridcell "29 Unit Test 2" [selected] [ref=e420] [cursor=pointer]:
                - generic [ref=e421]: "29"
                - button "Unit Test 2" [ref=e422]:
                  - img [ref=e423]
                  - generic [ref=e425]: Unit Test 2
              - gridcell "30" [ref=e426] [cursor=pointer]:
                - generic [ref=e427]: "30"
              - gridcell "1" [ref=e428] [cursor=pointer]:
                - generic [ref=e429]: "1"
              - gridcell "2 Gandhi Jayanti" [ref=e430] [cursor=pointer]:
                - generic [ref=e431]: "2"
                - link "Gandhi Jayanti" [ref=e432]:
                  - /url: /admin/holidays
                  - img [ref=e433]
                  - generic [ref=e436]: Gandhi Jayanti
              - gridcell "3" [ref=e437] [cursor=pointer]:
                - generic [ref=e438]: "3"
          - generic [ref=e439]:
            - generic [ref=e440]: School holiday (closure)
            - generic [ref=e442]: Academic event
            - generic [ref=e444]: Examination period
            - generic [ref=e446]: Revision
            - generic [ref=e448]: Result date
            - generic [ref=e450]: Today
            - generic [ref=e452]: 5 events · 7 holiday days
```

# Test source

```ts
  340 |   await openPage(page);
  341 | 
  342 |   await page.getByRole("button", { name: "Mid-Term Examination" }).click();
  343 | 
  344 |   const drawer = page.locator('aside[aria-label="Event details"]');
  345 |   await expect(drawer).toBeVisible();
  346 |   const drawerCss = await cssOf(drawer);
  347 |   assert.equal(drawerCss.backgroundColor, "rgb(255, 255, 255)");
  348 |   assert.equal(drawerCss.width, 360);
  349 | 
  350 |   await expect(drawer.getByRole("heading", { name: "Mid-Term Examination" })).toBeVisible();
  351 |   await expect(drawer.locator('[class*="typePill"]')).toHaveText("Examination");
  352 |   assert.equal((await cssOf(drawer.locator('[class*="typePill"]'))).backgroundColor, "rgb(233, 226, 254)");
  353 |   assert.equal((await cssOf(drawer.locator('[class*="typePill"]'))).color, "rgb(75, 43, 181)");
  354 | 
  355 |   await expect(drawer).toContainText("Date Range");
  356 |   await expect(drawer).toContainText(/07 Sept? 2026 – 11 Sept? 2026/);
  357 |   await expect(drawer).toContainText("Applicable Classes");
  358 |   await expect(drawer).toContainText("All Classes");
  359 |   await expect(drawer).toContainText("Subjects");
  360 |   await expect(drawer).toContainText("All Subjects");
  361 |   await expect(drawer).toContainText("Written papers for every subject.");
  362 | 
  363 |   const edit = drawer.getByRole("button", { name: "Edit" });
  364 |   const duplicate = drawer.getByRole("button", { name: "Duplicate" });
  365 |   const remove = drawer.getByRole("button", { name: "Delete" });
  366 |   await expect(edit).toBeVisible();
  367 |   await expect(duplicate).toBeVisible();
  368 |   assert.equal((await cssOf(remove)).color, "rgb(179, 38, 63)");
  369 | 
  370 |   // The drawer sits beside the calendar instead of covering it.
  371 |   const calendarBox = await page.locator('[class*="calendarCard"]').boundingBox();
  372 |   const drawerBox = await drawer.boundingBox();
  373 |   assert.ok(
  374 |     calendarBox.x + calendarBox.width <= drawerBox.x + 1,
  375 |     `calendar right edge ${calendarBox.x + calendarBox.width} overlaps drawer left edge ${drawerBox.x}`
  376 |   );
  377 | 
  378 |   // Let the slide-in animation settle before capturing.
  379 |   await page.waitForTimeout(400);
  380 |   await page.screenshot({ path: path.join(outputDir, "academic-calendar-drawer.png"), fullPage: true });
  381 | 
  382 |   // Edit swaps the drawer to the form with the event pre-filled.
  383 |   await edit.click();
  384 |   await expect(drawer.getByRole("heading", { name: "Edit Event" })).toBeVisible();
  385 |   await expect(drawer.getByLabel("Event start date")).toHaveValue("2026-09-07");
  386 |   await expect(drawer.getByRole("button", { name: "Save Changes" })).toBeVisible();
  387 |   await page.screenshot({ path: path.join(outputDir, "academic-calendar-drawer-edit.png"), fullPage: true });
  388 | 
  389 |   // Cancel closes the edit form without saving.
  390 |   await drawer.getByRole("button", { name: "Cancel" }).click();
  391 |   await expect(drawer).toBeHidden();
  392 | });
  393 | 
  394 | test("layout stays inside the viewport at 1440px with the drawer open", async ({ page }) => {
  395 |   await openPage(page);
  396 |   await page.setViewportSize({ width: 1440, height: 900 });
  397 | 
  398 |   const pageWidth = () => page.evaluate(() => ({
  399 |     viewport: window.innerWidth,
  400 |     document: document.documentElement.scrollWidth,
  401 |   }));
  402 | 
  403 |   const base = await pageWidth();
  404 |   assert.ok(base.document <= base.viewport, `document.scrollWidth ${base.document} > viewport ${base.viewport}`);
  405 | 
  406 |   await page.getByRole("button", { name: "Mid-Term Examination" }).click();
  407 |   const drawer = page.locator('aside[aria-label="Event details"]');
  408 |   await expect(drawer).toBeVisible();
  409 | 
  410 |   const withDrawer = await pageWidth();
  411 |   assert.ok(
  412 |     withDrawer.document <= withDrawer.viewport,
  413 |     `drawer layout scrollWidth ${withDrawer.document} > viewport ${withDrawer.viewport}`
  414 |   );
  415 |   // Below 95rem the drawer floats over the page instead of squeezing the
  416 |   // calendar to unreadable columns, and it spans the viewport height.
  417 |   const drawerCss = await cssOf(drawer);
  418 |   assert.equal(drawerCss.position, "fixed");
  419 |   assert.ok(drawerCss.height >= 850, `floating drawer height ${drawerCss.height}px`);
  420 |   const calendarBox = await page.locator('[class*="calendarCard"]').boundingBox();
  421 |   const drawerBox = await drawer.boundingBox();
  422 |   assert.ok(drawerBox.x >= calendarBox.x + 280, "floating drawer left the page");
  423 | 
  424 |   await page.waitForTimeout(400);
  425 |   await page.screenshot({ path: path.join(outputDir, "academic-calendar-1440.png"), fullPage: true });
  426 | });
  427 | 
  428 | test("academic year and terms management stay reachable from the new chrome", async ({ page }) => {
  429 |   await openPage(page);
  430 | 
  431 |   await page.getByRole("button", { name: "Add Academic Year" }).click();
  432 |   const yearModal = page.getByRole("heading", { name: "New academic year" });
  433 |   await expect(yearModal).toBeVisible();
  434 |   await expect(page.getByLabel("Year start date")).toBeVisible();
  435 |   await expect(page.getByLabel("Year end date")).toBeVisible();
  436 |   await expect(page.getByRole("button", { name: "Add year" })).toBeVisible();
  437 |   await page.getByLabel("Close", { exact: true }).click();
  438 |   await expect(yearModal).toBeHidden();
  439 | 
> 440 |   await page.getByRole("button", { name: /Terms & events in 2026-27/ }).click();
      |                                                                         ^ Error: locator.click: Test timeout of 120000ms exceeded.
  441 |   const termsModal = page.getByRole("heading", { name: "Terms in 2026-27" });
  442 |   await expect(termsModal).toBeVisible();
  443 |   await expect(page.getByText("Term 1")).toBeVisible();
  444 |   await expect(page.getByRole("button", { name: "Deactivate" })).toBeVisible();
  445 |   await expect(page.getByRole("button", { name: "Add term" })).toBeVisible();
  446 |   await page.getByLabel("Close", { exact: true }).click();
  447 |   await expect(termsModal).toBeHidden();
  448 | });
  449 | 
  450 | test("month navigation and the week/list views still work after the restyle", async ({ page }) => {
  451 |   const errors = [];
  452 |   page.on("pageerror", (err) => errors.push(err.message));
  453 | 
  454 |   await openPage(page);
  455 | 
  456 |   // Month churn: next then previous returns to September 2026.
  457 |   await page.getByRole("button", { name: "Next" }).click();
  458 |   await expect(page.locator('[class*="calPeriod"]').first()).toContainText("October 2026");
  459 |   await page.getByRole("button", { name: "Previous" }).click();
  460 |   await expect(page.locator('[class*="calPeriod"]').first()).toContainText("September 2026");
  461 | 
  462 |   // Week view paints seven day columns with the exam in the first week.
  463 |   await page.getByRole("button", { name: "Week" }).click();
  464 |   const weekHeader = page.locator('[class*="weekDayHeader"]');
  465 |   await expect(weekHeader).toHaveCount(7);
  466 |   await expect(weekHeader.first()).toContainText("Sun");
  467 |   await expect(page.locator('[class*="calPeriod"]').first()).toContainText("Week of Sep 27, 2026");
  468 |   await expect(page.getByRole("button", { name: "Today" })).toBeVisible();
  469 |   await page.waitForTimeout(250);
  470 |   await page.screenshot({ path: path.join(outputDir, "academic-calendar-week.png"), fullPage: true });
  471 | 
  472 |   // List view lists academic events and school closures side by side.
  473 |   await page.getByRole("button", { name: "List" }).click();
  474 |   await expect(page.getByRole("heading", { name: "Academic Events" })).toBeVisible();
  475 |   await expect(page.getByRole("heading", { name: "School Closures" })).toBeVisible();
  476 |   await expect(page.locator('button[class*="listItem"]').filter({ hasText: "Mid-Term Examination" })).toBeVisible();
  477 |   await expect(page.locator('a[class*="listItemHoliday"]').filter({ hasText: "Eid-e-Milad" })).toBeVisible();
  478 |   await page.waitForTimeout(250);
  479 |   await page.screenshot({ path: path.join(outputDir, "academic-calendar-list.png"), fullPage: true });
  480 | 
  481 |   // Back to the month grid for a clean capture.
  482 |   await page.getByRole("button", { name: "Month" }).click();
  483 |   await expect(page.locator('[class*="weekdays"]')).toBeVisible();
  484 | 
  485 |   assert.deepEqual(errors, [], `Page errors: ${errors.join("\n")}`);
  486 | });
  487 | 
```