# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: dropdown-browser.spec.mjs >> website builder context menu is a light keyboard-accessible portal menu
- Location: tests/dropdown-browser.spec.mjs:427:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('[aria-label="Website layout canvas"]')
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 10000ms
  - waiting for locator('[aria-label="Website layout canvas"]')

```

```yaml
- complementary "Primary navigation":
  - text: Schoolers
  - button "Collapse sidebar"
  - text: Blue Horizon Academy ADMIN PORTAL
  - navigation "Portal":
    - link "Dashboard":
      - /url: /admin/dashboard
    - group "School Operations":
      - paragraph: School Operations
      - button "Commute"
      - link "Leave Requests":
        - /url: /admin/leave
      - link "Holidays":
        - /url: /admin/holidays
      - link "Manage Timetable":
        - /url: /admin/timetable
    - group "Communication":
      - paragraph: Communication
      - link "Broadcast":
        - /url: /admin/broadcast
      - link "Notifications":
        - /url: /admin/notifications
      - link "Gallery":
        - /url: /admin/gallery
      - link "Contact Support":
        - /url: /admin/support
    - group "People & Learning":
      - paragraph: People & Learning
      - link "Students":
        - /url: /admin/students
      - link "Classes":
        - /url: /admin/classes
      - link "Attendance":
        - /url: /admin/attendance
      - link "Subjects":
        - /url: /admin/subjects
      - link "Staff":
        - /url: /admin/staff
      - button "Academics"
    - group "Finance & Insights":
      - paragraph: Finance & Insights
      - link "Accounts":
        - /url: /admin/accounts
      - link "Reporting":
        - /url: /admin/reports
    - group "Website":
      - paragraph: Website
      - link "Build Your Site":
        - /url: /admin/build-your-site
  - link "My Profile":
    - /url: /admin/profile
  - button "Sign Out"
- main:
  - strong: Build Your Site
  - text: Blue Horizon Academy Unsaved changes
  - group "Canvas preview width":
    - button "Desktop" [pressed]
    - button "Tablet"
    - button "Mobile"
  - group "History controls":
    - button "Undo" [disabled]
    - button "Redo" [disabled]
  - button "History"
  - button "Preview"
  - button "Save draft"
  - button "Publish website" [disabled]
  - tablist "Website builder views":
    - tab "Designer" [selected]
    - tab "Testimonials 3"
    - tab "User queries 0"
  - text: Draft not saved yet
  - complementary "Builder sidebar":
    - tablist "Builder tools":
      - tab "Add" [selected]
      - tab "Layers"
      - tab "Assets"
    - textbox "Search sections"
    - button "Hero banner Headline, intro and calls to action":
      - strong: Hero banner
      - text: Headline, intro and calls to action
    - button "Navigation header Brand, menu links and an apply button":
      - strong: Navigation header
      - text: Brand, menu links and an apply button
    - button "Footer Contact details and quick links":
      - strong: Footer
      - text: Contact details and quick links
    - button "About the school Story, mission and key numbers":
      - strong: About the school
      - text: Story, mission and key numbers
    - button "Programs Grade levels and learning pathways":
      - strong: Programs
      - text: Grade levels and learning pathways
    - button "Why choose us Reasons families pick your school":
      - strong: Why choose us
      - text: Reasons families pick your school
    - button "Facilities gallery Campus spaces and photo gallery":
      - strong: Facilities gallery
      - text: Campus spaces and photo gallery
    - button "News & events Latest updates and dates":
      - strong: News & events
      - text: Latest updates and dates
    - button "Testimonials Approved family stories":
      - strong: Testimonials
      - text: Approved family stories
    - button "Admissions & contact Enquiry steps and contact form":
      - strong: Admissions & contact
      - text: Enquiry steps and contact form
    - button "Text block Free-form rich text section":
      - strong: Text block
      - text: Free-form rich text section
    - button "School profile Logo, school name and motto":
      - strong: School profile
      - text: Logo, school name and motto
    - button "Load starter site"
  - main "Website canvas":
    - text: 10 visible sections Desktop Select a section, then click its text to edit inline Navigation header
    - button "Move Navigation header up"
    - button "Move Navigation header down"
    - button "Duplicate Navigation header"
    - button "Hide Navigation header"
    - button "Remove Navigation header"
    - region "Navigation header section":
      - link "Blue Horizon Academy A place to learn and grow":
        - /url: "#top"
        - strong: Blue Horizon Academy
        - text: A place to learn and grow
      - navigation "Website navigation":
        - link "About":
          - /url: "#about"
        - link "Programs":
          - /url: "#programs"
        - link "Campus":
          - /url: "#facilities"
        - link "Admissions":
          - /url: "#admissions"
        - link "Contact":
          - /url: "#admissions"
      - link "Apply now":
        - /url: "#admissions"
    - text: Hero banner
    - button "Move Hero banner up"
    - button "Move Hero banner down"
    - button "Duplicate Hero banner"
    - button "Hide Hero banner"
    - button "Remove Hero banner"
    - region "Hero banner section":
      - paragraph: WELCOME TO BLUE HORIZON ACADEMY
      - heading "A place to learn, grow and belong" [level=1]
      - paragraph: We combine strong academics with creativity, care and community so every child can discover what they are capable of.
      - link "Book a campus visit":
        - /url: "#admissions"
      - link "Explore programs":
        - /url: "#programs"
      - text: Caring teachers Safe campus Holistic learning
    - text: About the school
    - button "Move About the school up"
    - button "Move About the school down"
    - button "Duplicate About the school"
    - button "Hide About the school"
    - button "Remove About the school"
    - region "About the school section":
      - paragraph: ABOUT OUR SCHOOL
      - heading "Known, encouraged and inspired every day" [level=2]
      - paragraph: Our classrooms are warm, purposeful places where children are encouraged to ask questions, try new things and grow in confidence. Teachers know every learner by name and work in partnership with families.
      - term: 25+
      - definition: Years of learning
      - term: 1:12
      - definition: Teacher to student
      - term: 30+
      - definition: Clubs and activities
      - img "Blue Horizon Academy campus": B Campus life
    - text: Programs
    - button "Move Programs up"
    - button "Move Programs down"
    - button "Duplicate Programs"
    - button "Hide Programs"
    - button "Remove Programs"
    - region "Programs section":
      - paragraph: LEARNING PATHWAYS
      - heading "A programme for every stage" [level=2]
      - paragraph: From the first day of pre-primary to senior school, our curriculum builds strong foundations and gives students room to explore.
      - article:
        - text: "01"
        - heading "Pre-primary" [level=3]
        - paragraph: Play-led learning that builds curiosity, language and confidence.
        - text: Learn more
      - article:
        - text: "02"
        - heading "Primary school" [level=3]
        - paragraph: Strong literacy and numeracy foundations with hands-on discovery.
        - text: Learn more
      - article:
        - text: "03"
        - heading "Middle school" [level=3]
        - paragraph: Project work, critical thinking and a widening choice of subjects.
        - text: Learn more
      - article:
        - text: "04"
        - heading "Senior school" [level=3]
        - paragraph: Focused pathways, mentoring and preparation for life beyond school.
        - text: Learn more
    - text: Why choose us
    - button "Move Why choose us up"
    - button "Move Why choose us down"
    - button "Duplicate Why choose us"
    - button "Hide Why choose us"
    - button "Remove Why choose us"
    - region "Why choose us section":
      - paragraph: WHY FAMILIES CHOOSE US
      - heading "Small enough to know every child" [level=2]
      - paragraph: The details that make a school feel like a community.
      - heading "Caring teachers" [level=3]
      - paragraph: Experienced educators who notice, encourage and challenge each learner.
      - heading "Small class sizes" [level=3]
      - paragraph: More attention, more participation and stronger relationships.
      - heading "Holistic learning" [level=3]
      - paragraph: Sport, music, art and service sit alongside academic excellence.
      - heading "Safe campus" [level=3]
      - paragraph: Secure access, trained staff and a calm, welcoming environment.
    - text: Facilities gallery
    - button "Move Facilities gallery up"
    - button "Move Facilities gallery down"
    - button "Duplicate Facilities gallery"
    - button "Hide Facilities gallery"
    - button "Remove Facilities gallery"
    - region "Facilities gallery section":
      - paragraph: OUR CAMPUS
      - heading "Spaces built for discovery" [level=2]
      - paragraph: Bright classrooms, specialist labs and generous outdoor spaces give students room to learn by doing.
      - figure "Library and reading room":
        - img "Library and reading room": "01"
        - text: Library and reading room
      - figure "Science and innovation labs":
        - img "Science and innovation labs": "02"
        - text: Science and innovation labs
      - figure "Sports ground and courts":
        - img "Sports ground and courts": "03"
        - text: Sports ground and courts
      - figure "Arts and music studios":
        - img "Arts and music studios": "04"
        - text: Arts and music studios
    - text: News & events
    - button "Move News & events up"
    - button "Move News & events down"
    - button "Duplicate News & events"
    - button "Hide News & events"
    - button "Remove News & events"
    - region "News & events section":
      - paragraph: NEWS & EVENTS
      - heading "What is happening on campus" [level=2]
      - paragraph: Keep families up to date with school life, achievements and upcoming dates.
      - article:
        - strong: 12 Nov
        - text: 12 Nov
        - heading "Open house for prospective families" [level=3]
        - paragraph: Meet our teachers, tour the campus and ask questions about admissions.
      - article:
        - strong: 21 Nov
        - text: 21 Nov
        - heading "Annual science and innovation fair" [level=3]
        - paragraph: Students share experiments, prototypes and ideas with the school community.
      - article:
        - strong: 05 Dec
        - text: 05 Dec
        - heading "Winter concert and art showcase" [level=3]
        - paragraph: An evening of music, theatre and student artwork in the main hall.
    - text: Testimonials
    - button "Move Testimonials up"
    - button "Move Testimonials down"
    - button "Duplicate Testimonials"
    - button "Hide Testimonials"
    - button "Remove Testimonials"
    - region "Testimonials section":
      - paragraph: OUR COMMUNITY
      - heading "Families say it best" [level=2]
      - paragraph: Stories from parents, students and alumni.
      - blockquote:
        - paragraph: A warm, thoughtful school where our child feels seen and supported.
        - strong: Divya Shah
        - text: Parent
      - blockquote:
        - paragraph: The teachers helped me discover what I love and gave me the confidence to pursue it.
        - strong: Rohan Das
        - text: Alumnus
    - text: Admissions & contact
    - button "Move Admissions & contact up"
    - button "Move Admissions & contact down"
    - button "Duplicate Admissions & contact"
    - button "Hide Admissions & contact"
    - button "Remove Admissions & contact"
    - region "Admissions & contact section":
      - paragraph: ADMISSIONS
      - heading "Come and see our school" [level=2]
      - paragraph: Tell us a little about your family and our admissions team will help you with the next step.
      - list:
        - listitem:
          - text: "1"
          - strong: Enquire
          - paragraph: Share your details and the grade you are interested in.
        - listitem:
          - text: "2"
          - strong: Visit
          - paragraph: Tour the campus and meet the teachers who will work with your child.
        - listitem:
          - text: "3"
          - strong: Apply
          - paragraph: Complete the application and submit the required documents.
      - form "Contact the school":
        - text: SEND AN ENQUIRY
        - heading "We would love to hear from you" [level=3]
        - text: Your name
        - textbox "Your name" [disabled]
        - text: Email address
        - textbox "Email address" [disabled]
        - text: Message
        - textbox "Message" [disabled]
        - button "Submit message" [disabled]
    - text: Footer
    - button "Move Footer up"
    - button "Move Footer down"
    - button "Duplicate Footer"
    - button "Hide Footer"
    - button "Remove Footer"
    - region "Footer section":
      - strong: Blue Horizon Academy
      - paragraph: Learning together, growing with purpose.
      - navigation "Footer links":
        - link "About":
          - /url: "#about"
        - link "Programs":
          - /url: "#programs"
        - link "Admissions":
          - /url: "#admissions"
        - link "Contact":
          - /url: "#admissions"
      - text: © 2026 Blue Horizon Academy. All rights reserved.
  - complementary "Properties panel":
    - text: Site settings
    - strong: General website settings
    - strong: Blue Horizon Academy
    - text: School website Tagline
    - textbox "Tagline Shown next to the school name in the header.": A place to learn and grow
    - text: Shown next to the school name in the header.
    - strong: School logo
    - textbox "https://…"
    - button "Upload logo"
    - text: Brand accent
    - textbox "Brand accent picker": "#0f766e"
    - textbox "Brand accent hex or rgba": "#0f766e"
    - 'button "Set Brand accent to #0f766e"'
    - 'button "Set Brand accent to #104863"'
    - 'button "Set Brand accent to #0e7490"'
    - 'button "Set Brand accent to #7c3aed"'
    - 'button "Set Brand accent to #b45309"'
    - 'button "Set Brand accent to #be123c"'
    - text: Page background
    - textbox "Page background picker": "#ffffff"
    - textbox "Page background hex or rgba": "#ffffff"
    - 'button "Set Page background to #ffffff"'
    - 'button "Set Page background to #f8fafc"'
    - 'button "Set Page background to #f0f4f8"'
    - 'button "Set Page background to #ecfeff"'
    - 'button "Set Page background to #eff6ff"'
    - 'button "Set Page background to #f0fdf4"'
    - 'button "Set Page background to #fff7ed"'
    - 'button "Set Page background to #fdf2f8"'
    - 'button "Set Page background to #1e293b"'
    - 'button "Set Page background to #0f172a"'
    - text: Contact details Email
    - textbox "Email":
      - /placeholder: admissions@school.edu
    - text: Phone
    - textbox "Phone":
      - /placeholder: +91 98765 43210
    - text: Address
    - textbox "Address"
    - text: Footer note
    - textbox "Footer note": © 2026 Blue Horizon Academy. All rights reserved.
    - strong: Saved with the draft
    - paragraph: Publishing copies this draft to the live website. Your current published site is untouched until then.
```

# Test source

```ts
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
> 434 |     await expect(layoutCanvas).toBeVisible();
      |                                ^ Error: expect(locator).toBeVisible() failed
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