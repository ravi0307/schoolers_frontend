# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: parent-gallery-browser.spec.mjs >> search, media type and album filters reach the parent API
- Location: tests/parent-gallery-browser.spec.mjs:265:1

# Error details

```
Error: locator.getAttribute: Error: strict mode violation: getByRole('button', { name: 'Filters' }) resolved to 2 elements:
    1) <button type="button" aria-expanded="true" class="_button_3qet7_1 _outline_3qet7_24">…</button> aka getByRole('button', { name: 'Filters', exact: true })
    2) <button disabled type="button" class="_button_3qet7_1 _outline_3qet7_24">…</button> aka getByRole('button', { name: 'Clear filters' })

Call log:
  - waiting for getByRole('button', { name: 'Filters' })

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
        - generic [ref=e17]: TS
        - generic [ref=e18]:
          - generic [ref=e19]: Test School
          - generic [ref=e20]: PARENT PORTAL
    - navigation "Portal" [ref=e21]:
      - link "Home" [ref=e22] [cursor=pointer]:
        - /url: /parent/home
        - img [ref=e23]
        - generic [ref=e26]: Home
      - group "Academics & Performance" [ref=e27]:
        - paragraph [ref=e28]: Academics & Performance
        - link "Marks" [ref=e29] [cursor=pointer]:
          - /url: /parent/marks
          - img [ref=e30]
          - generic [ref=e36]: Marks
        - link "My Report" [ref=e37] [cursor=pointer]:
          - /url: /parent/report
          - img [ref=e38]
          - generic [ref=e40]: My Report
        - link "Examination Schedule" [ref=e41] [cursor=pointer]:
          - /url: /parent/exams
          - img [ref=e42]
          - generic [ref=e46]: Examination Schedule
        - link "Academic Performance" [ref=e47] [cursor=pointer]:
          - /url: /parent/performance
          - img [ref=e48]
          - generic [ref=e51]: Academic Performance
      - group "Student Services" [ref=e52]:
        - paragraph [ref=e53]: Student Services
        - link "Attendance" [ref=e54] [cursor=pointer]:
          - /url: /parent/attendance
          - img [ref=e55]
          - generic [ref=e57]: Attendance
        - link "Timetable" [ref=e58] [cursor=pointer]:
          - /url: /parent/timetable
          - img [ref=e59]
          - generic [ref=e61]: Timetable
        - link "Leave" [ref=e62] [cursor=pointer]:
          - /url: /parent/leave
          - img [ref=e63]
          - generic [ref=e65]: Leave
      - button "Transport" [ref=e67] [cursor=pointer]:
        - img [ref=e68]
        - generic [ref=e72]: Transport
        - img [ref=e73]
      - button "Communication" [ref=e76] [cursor=pointer]:
        - img [ref=e77]
        - generic [ref=e80]: Communication
        - img [ref=e81]
      - group "Community" [ref=e83]:
        - paragraph [ref=e84]: Community
        - link "Gallery" [ref=e85] [cursor=pointer]:
          - /url: /parent/gallery
          - img [ref=e86]
          - generic [ref=e90]: Gallery
        - link "Barter" [ref=e91] [cursor=pointer]:
          - /url: /parent/barter
          - img [ref=e92]
          - generic [ref=e96]: Barter
    - generic [ref=e97]:
      - link "My Profile" [ref=e98] [cursor=pointer]:
        - /url: /parent/profile
        - img [ref=e99]
        - generic [ref=e102]: My Profile
      - button "Sign Out" [ref=e103] [cursor=pointer]:
        - img [ref=e104]
        - generic [ref=e107]: Sign Out
  - main [ref=e108]:
    - generic [ref=e109]:
      - generic [ref=e110]:
        - generic [ref=e112]:
          - generic [ref=e113]: AS
          - generic [ref=e114]: Viewing child
          - combobox "Viewing child" [ref=e115] [cursor=pointer]:
            - option "Aarav Sharma — Grade 6" [selected]
            - option "Neha Sharma — Grade 6"
          - img
        - generic [ref=e116]:
          - button "Notifications" [ref=e118] [cursor=pointer]:
            - img [ref=e119]
          - link "Demo Guardian Parent Portal" [ref=e122] [cursor=pointer]:
            - /url: /parent/profile
            - generic [ref=e123]: DG
            - generic [ref=e124]:
              - generic [ref=e125]: Demo Guardian
              - generic [ref=e126]: Parent Portal
            - img [ref=e127]
      - main [ref=e130]:
        - generic [ref=e132]:
          - generic [ref=e133]:
            - img [ref=e135]
            - heading "Gallery" [level=1] [ref=e140]
            - generic [ref=e142]:
              - img [ref=e143]
              - text: Test School
          - paragraph [ref=e146]: Explore photos and videos from your child's school.
        - region "Gallery summary" [ref=e147]:
          - article [ref=e148]:
            - img [ref=e150]
            - generic [ref=e153]:
              - generic [ref=e154]: "2"
              - generic [ref=e155]: Photos
          - article [ref=e156]:
            - img [ref=e158]
            - generic [ref=e161]:
              - generic [ref=e162]: "1"
              - generic [ref=e163]: Videos
          - article [ref=e164]:
            - img [ref=e166]
            - generic [ref=e171]:
              - generic [ref=e172]: "2"
              - generic [ref=e173]: Albums
          - article [ref=e174]:
            - img [ref=e176]
            - generic [ref=e179]:
              - generic [ref=e180]: "1"
              - generic [ref=e181]: Recently Added
        - tablist "Gallery sections" [ref=e182]:
          - tab "All Media" [selected] [ref=e183] [cursor=pointer]
          - tab "Albums" [ref=e184] [cursor=pointer]
          - tab "Photos" [ref=e185] [cursor=pointer]
          - tab "Videos" [ref=e186] [cursor=pointer]
          - tab "Events" [ref=e187] [cursor=pointer]
          - tab "My Child's Activities" [ref=e188] [cursor=pointer]
        - generic [ref=e189]:
          - generic [ref=e190]:
            - generic [ref=e191]:
              - img [ref=e192]
              - textbox [ref=e195]:
                - /placeholder: Search photos, videos or albums...
            - generic [ref=e196]:
              - button "Filters" [expanded] [ref=e197] [cursor=pointer]:
                - img [ref=e198]
                - text: Filters
              - generic [ref=e199]:
                - generic [ref=e200]: "Sort:"
                - generic [ref=e201]:
                  - combobox "Sort by" [ref=e202] [cursor=pointer]:
                    - generic [ref=e203]: Newest
                    - generic [ref=e204]: ⌄
                  - combobox
          - generic [ref=e206]:
            - generic [ref=e207]:
              - generic [ref=e208]: Media type
              - generic [ref=e209]:
                - combobox "Media type" [ref=e210] [cursor=pointer]:
                  - generic [ref=e211]: All media
                  - generic [ref=e212]: ⌄
                - combobox
            - generic [ref=e213]:
              - generic [ref=e214]: Album
              - generic [ref=e215]:
                - combobox "Album" [ref=e216] [cursor=pointer]:
                  - generic [ref=e217]: All albums
                  - generic [ref=e218]: ⌄
                - combobox
            - generic [ref=e219]:
              - generic [ref=e220]: Category
              - generic [ref=e221]:
                - combobox "Category" [ref=e222] [cursor=pointer]:
                  - generic [ref=e223]: All categories
                  - generic [ref=e224]: ⌄
                - combobox
            - generic [ref=e225]:
              - generic [ref=e226]: Academic year
              - generic [ref=e227]:
                - combobox "Academic year" [ref=e228] [cursor=pointer]:
                  - generic [ref=e229]: All years
                  - generic [ref=e230]: ⌄
                - combobox
            - generic [ref=e231]:
              - generic [ref=e232]: From
              - textbox "From" [ref=e233]
            - generic [ref=e234]:
              - generic [ref=e235]: To
              - textbox "To" [ref=e236]
            - generic [ref=e237]:
              - generic [ref=e238]: Child
              - generic [ref=e239]:
                - combobox "Child" [ref=e240] [cursor=pointer]:
                  - generic [ref=e241]: All children
                  - generic [ref=e242]: ⌄
                - combobox
            - generic [ref=e243]:
              - button "Clear filters" [disabled] [ref=e244]:
                - img [ref=e245]
                - text: Clear filters
              - button "Refresh gallery" [ref=e248] [cursor=pointer]: Refresh
        - region "Albums" [ref=e249]:
          - generic [ref=e250]:
            - heading "Albums" [level=2] [ref=e251]
            - button "View all albums" [ref=e252] [cursor=pointer]:
              - text: View all albums
              - img [ref=e253]
          - generic [ref=e255]:
            - article [ref=e256]:
              - button "Open album Annual Day 2026" [ref=e257] [cursor=pointer]
              - generic [ref=e258]:
                - generic [ref=e259]:
                  - heading "Annual Day 2026" [level=3] [ref=e260]
                  - button "Actions for Annual Day 2026" [ref=e262] [cursor=pointer]:
                    - img [ref=e263]
                - generic [ref=e267]:
                  - generic [ref=e268]:
                    - img [ref=e269]
                    - text: "2"
                  - generic [ref=e272]:
                    - img [ref=e273]
                    - text: "1"
                  - generic [ref=e276]: School Events
                - paragraph [ref=e277]:
                  - img [ref=e278]
                  - text: 20 Nov 2026
            - article [ref=e280]:
              - button "Open album Sports Day" [ref=e281] [cursor=pointer]:
                - generic [ref=e282]:
                  - img [ref=e283]
                  - generic [ref=e288]: School album
              - generic [ref=e289]:
                - generic [ref=e290]:
                  - heading "Sports Day" [level=3] [ref=e291]
                  - button "Actions for Sports Day" [ref=e293] [cursor=pointer]:
                    - img [ref=e294]
                - generic [ref=e298]:
                  - generic [ref=e299]:
                    - img [ref=e300]
                    - text: "1"
                  - generic [ref=e303]:
                    - img [ref=e304]
                    - text: "0"
                  - generic [ref=e307]: Sports Day
                - paragraph [ref=e308]:
                  - img [ref=e309]
                  - text: 14 Oct 2026
        - region "Gallery photos and videos" [ref=e311]:
          - generic [ref=e312]:
            - heading "Recent Photos & Videos" [level=2] [ref=e313]
            - generic [ref=e314]: 3 photos and videos
          - generic [ref=e315]:
            - article [ref=e316]:
              - button "Open Annual Day Photos" [ref=e317] [cursor=pointer]
              - generic [ref=e318]:
                - generic [ref=e319]:
                  - heading "Annual Day Photos" [level=3] [ref=e320]
                  - button "Actions for Annual Day Photos" [ref=e322] [cursor=pointer]:
                    - img [ref=e323]
                - generic [ref=e327]:
                  - generic [ref=e328]:
                    - img [ref=e329]
                    - text: Photo
                  - generic [ref=e332]:
                    - img [ref=e333]
                    - text: Annual Day 2026
                - paragraph [ref=e338]:
                  - img [ref=e339]
                  - text: 20 Nov 2026
            - article [ref=e341]:
              - button "Open Annual Day Video" [ref=e342] [cursor=pointer]:
                - img [ref=e344]
                - generic [ref=e346]: 2:34
              - generic [ref=e347]:
                - generic [ref=e348]:
                  - heading "Annual Day Video" [level=3] [ref=e349]
                  - button "Actions for Annual Day Video" [ref=e351] [cursor=pointer]:
                    - img [ref=e352]
                - generic [ref=e356]:
                  - generic [ref=e357]:
                    - img [ref=e358]
                    - text: Video
                  - generic [ref=e361]:
                    - img [ref=e362]
                    - text: Annual Day 2026
                - paragraph [ref=e367]:
                  - img [ref=e368]
                  - text: 20 Nov 2026
            - article [ref=e370]:
              - button "Open Sports Day Highlights" [ref=e371] [cursor=pointer]
              - generic [ref=e372]:
                - generic [ref=e373]:
                  - heading "Sports Day Highlights" [level=3] [ref=e374]
                  - button "Actions for Sports Day Highlights" [ref=e376] [cursor=pointer]:
                    - img [ref=e377]
                - generic [ref=e381]:
                  - generic [ref=e382]:
                    - img [ref=e383]
                    - text: Photo
                  - generic [ref=e386]:
                    - img [ref=e387]
                    - text: Sports Day
                - paragraph [ref=e392]:
                  - img [ref=e393]
                  - text: 14 Oct 2026
```

# Test source

```ts
  34  |     photo_count: 2,
  35  |     video_count: 1,
  36  |     media_count: 3,
  37  |   },
  38  |   {
  39  |     album_id: 2,
  40  |     title: "Sports Day",
  41  |     description: "Highlights from the sports field.",
  42  |     category_id: 2,
  43  |     category_name: "Sports Day",
  44  |     cover_url: null,
  45  |     event_date: "2026-10-14",
  46  |     published_at: "2026-10-15T09:00:00",
  47  |     photo_count: 1,
  48  |     video_count: 0,
  49  |     media_count: 1,
  50  |   },
  51  | ];
  52  | 
  53  | const MEDIA = [
  54  |   {
  55  |     media_id: 1,
  56  |     title: "Annual Day Photos",
  57  |     description: "Class 6 on stage.",
  58  |     media_kind: "image",
  59  |     preview_url: "/api/v1/media/files/annual.jpg?expires=1&token=preview",
  60  |     thumbnail_url: "/api/v1/media/files/annual-thumb.jpg?expires=1&token=preview",
  61  |     album_id: 1,
  62  |     album_title: "Annual Day 2026",
  63  |     category_name: "School Events",
  64  |     event_date: "2026-11-20",
  65  |     published_at: "2026-11-21T09:00:00",
  66  |     duration_seconds: null,
  67  |     allow_download: true,
  68  |     child_activity_count: 1,
  69  |   },
  70  |   {
  71  |     media_id: 2,
  72  |     title: "Annual Day Video",
  73  |     description: "The full performance.",
  74  |     media_kind: "video",
  75  |     preview_url: "/api/v1/media/files/annual.mp4?expires=1&token=preview",
  76  |     thumbnail_url: "/api/v1/media/files/annual-thumb.jpg?expires=1&token=preview",
  77  |     album_id: 1,
  78  |     album_title: "Annual Day 2026",
  79  |     category_name: "School Events",
  80  |     event_date: "2026-11-20",
  81  |     published_at: "2026-11-21T10:00:00",
  82  |     duration_seconds: 154,
  83  |     allow_download: true,
  84  |     child_activity_count: 1,
  85  |   },
  86  |   {
  87  |     media_id: 3,
  88  |     title: "Sports Day Highlights",
  89  |     description: "The relay race.",
  90  |     media_kind: "image",
  91  |     preview_url: "/api/v1/media/files/sports.jpg?expires=1&token=preview",
  92  |     thumbnail_url: null,
  93  |     album_id: 2,
  94  |     album_title: "Sports Day",
  95  |     category_name: "Sports Day",
  96  |     event_date: "2026-10-14",
  97  |     published_at: "2026-10-15T09:00:00",
  98  |     duration_seconds: null,
  99  |     allow_download: false,
  100 |     child_activity_count: 0,
  101 |   },
  102 | ];
  103 | 
  104 | const ACTIVITIES = [
  105 |   {
  106 |     media: MEDIA[0],
  107 |     album: ALBUMS[0],
  108 |     student_id: CHILDREN[0].student_id,
  109 |     event_date: "2026-11-20",
  110 |   },
  111 | ];
  112 | 
  113 | const GIF = Buffer.from(
  114 |   "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  115 |   "base64",
  116 | );
  117 | 
  118 | function pageOf(items) {
  119 |   return { items, total: items.length, page: 1, page_size: 12, total_pages: 1 };
  120 | }
  121 | 
  122 | async function chooseSelect(page, id, label) {
  123 |   await page.locator(`#${id}`).click();
  124 |   await page.getByRole("option", { name: label, exact: true }).click();
  125 | }
  126 | 
  127 | async function openCardMenu(page, title, action) {
  128 |   await page.getByRole("button", { name: `Actions for ${title}` }).click();
  129 |   await page.getByRole("menuitem", { name: action, exact: true }).click();
  130 | }
  131 | 
  132 | async function openFilters(page) {
  133 |   const toggle = page.getByRole("button", { name: "Filters" });
> 134 |   if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
      |                     ^ Error: locator.getAttribute: Error: strict mode violation: getByRole('button', { name: 'Filters' }) resolved to 2 elements:
  135 | }
  136 | 
  137 | async function installApiFixtures(page, overrides = {}) {
  138 |   const requests = [];
  139 |   await page.addInitScript((user) => {
  140 |     localStorage.setItem("schoolers_access_token", "gallery-browser-token");
  141 |     localStorage.setItem("schoolers_refresh_token", "gallery-browser-refresh");
  142 |     localStorage.setItem("schoolers_user", JSON.stringify(user));
  143 |   }, PARENT);
  144 | 
  145 |   await page.route("**/api/v1/**", async (route) => {
  146 |     const request = route.request();
  147 |     const url = new URL(request.url());
  148 |     const path = url.pathname;
  149 |     requests.push({ method: request.method(), path, query: Object.fromEntries(url.searchParams) });
  150 |     const respond = (body, status = 200) => route.fulfill({
  151 |       status,
  152 |       contentType: "application/json",
  153 |       body: JSON.stringify(body),
  154 |     });
  155 | 
  156 |     if (path.endsWith("/auth/me")) {
  157 |       return respond({
  158 |         user_id: PARENT.userId,
  159 |         role: "parent",
  160 |         username: PARENT.username,
  161 |         display_name: PARENT.displayName,
  162 |         email: "parent@example.test",
  163 |         school_name: "Test School",
  164 |         school_logo_url: null,
  165 |         linked_person_id: PARENT.linkedPersonId,
  166 |       });
  167 |     }
  168 |     if (path.includes("/parents/me/children")) return respond(overrides.children || CHILDREN);
  169 |     if (path.includes("/notifications")) {
  170 |       return respond({ items: [], total: 0, page: 1, total_pages: 1, count: 0 });
  171 |     }
  172 |     if (path.includes("/media/files/")) {
  173 |       return route.fulfill({ status: 200, contentType: "image/gif", body: GIF });
  174 |     }
  175 |     if (path.endsWith("/media/parent/gallery/summary")) {
  176 |       return respond(overrides.summary || {
  177 |         total_photos: 2,
  178 |         total_videos: 1,
  179 |         total_albums: 2,
  180 |         recently_added: 1,
  181 |       });
  182 |     }
  183 |     if (path.endsWith("/media/parent/gallery/categories")) return respond(CATEGORIES);
  184 |     if (path.endsWith("/media/parent/gallery/academic-years")) return respond(YEARS);
  185 |     if (path.endsWith("/media/parent/gallery/albums")) {
  186 |       const isChoiceRequest = url.searchParams.get("page_size") === "60" && overrides.albumChoices;
  187 |       let items = isChoiceRequest ? overrides.albumChoices : (overrides.albums || ALBUMS);
  188 |       if (url.searchParams.get("search")) {
  189 |         items = items.filter((album) =>
  190 |           album.title.toLowerCase().includes(url.searchParams.get("search").toLowerCase()));
  191 |       }
  192 |       return respond(pageOf(items));
  193 |     }
  194 |     if (path.includes("/media/parent/gallery/albums/")) {
  195 |       const albumId = Number(path.split("/").pop());
  196 |       const album = overrides.albumDetail || ALBUMS.find((entry) => entry.album_id === albumId);
  197 |       return album ? respond(album) : route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
  198 |     }
  199 |     if (path.includes("/media/parent/gallery/children/")) {
  200 |       const studentId = Number(path.split("/")[7]);
  201 |       if (overrides.activityHandler) return respond(overrides.activityHandler(url, studentId));
  202 |       return respond(pageOf(studentId === CHILDREN[0].student_id ? ACTIVITIES : []));
  203 |     }
  204 |     if (path.endsWith("/reports")) {
  205 |       if (overrides.reportHandler) return overrides.reportHandler(route, request);
  206 |       return respond({
  207 |         report_id: 9,
  208 |         media_id: Number(path.split("/")[7]),
  209 |         reason: JSON.parse(request.postData() || "{}").reason,
  210 |         description: null,
  211 |         status: "open",
  212 |         created_at: "2026-11-28T09:00:00",
  213 |         duplicate: false,
  214 |       });
  215 |     }
  216 |     if (path.endsWith("/download")) {
  217 |       return route.fulfill({ status: 200, contentType: "image/jpeg", body: Buffer.from("gallery-image") });
  218 |     }
  219 |     if (path.match(/\/media\/parent\/gallery\/media\/\d+$/)) {
  220 |       const mediaId = Number(path.split("/").pop());
  221 |       const media = MEDIA.find((entry) => entry.media_id === mediaId);
  222 |       return media ? respond(media) : route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
  223 |     }
  224 |     if (path.endsWith("/media/parent/gallery")) {
  225 |       let items = overrides.media || MEDIA;
  226 |       const type = url.searchParams.get("media_type");
  227 |       const albumId = url.searchParams.get("album_id");
  228 |       const search = url.searchParams.get("search");
  229 |       if (type) items = items.filter((item) => item.media_kind === type);
  230 |       if (albumId) items = items.filter((item) => String(item.album_id) === String(albumId));
  231 |       if (search) {
  232 |         items = items.filter((item) =>
  233 |           `${item.title} ${item.description}`.toLowerCase().includes(search.toLowerCase()));
  234 |       }
```