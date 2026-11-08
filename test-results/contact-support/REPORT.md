# Contact Support (`/admin/support`) — Browser Test Report

Date: 2026-11-08
Branch: `feat/contact-support-redesign` (frontend + backend)
No commit, push, or merge performed.

## 1. Environment

| Item | Value |
| --- | --- |
| Browser | Google Chrome 157.0.8103.39 (system install, headless) |
| Driver | Playwright `@playwright/test` 1.64.1, `channel: "chrome"` |
| OS | macOS 13 (Playwright's bundled Chromium cannot be installed here) |
| Frontend | Vite dev server `http://localhost:5173` (HTTP 200) |
| API gateway | `http://localhost:8000` — all services `up` per `/health/services` |
| Database | PostgreSQL `schoolersdb`, real records (no mocks) |
| Auth | Real login `blue.horizon / admin123`; token placed in the same `localStorage` keys the login page uses |
| Suite | `tests/contact-support-browser.spec.mjs` + `playwright.contact-support.config.js` |
| Command | `npx playwright test --config=playwright.contact-support.config.js` |
| Result | **12 / 12 passed** — 6 layout + 6 functional |

### Viewports tested
1600×1000, 1440×900, 1366×768, 1024×768, 768×1024, 390×844.

## 2. Layout corrections verified against the written requirement table

Every correction in the user's table was implemented and verified with DOM metrics (no image input is available, so screenshots could not be read directly):

| Correction | Verified result |
| --- | --- |
| Two-column layout ~60% left / ~40% details | Measured 60 / 40 at 1600×1000 (746/498 px), 1440×900 (650/434), 1366×768 (606/404). Side-by-side asserted for ≥1280 px; stacks below 64 rem (1024×768 stacks as designed). |
| Subject / Category / Priority balanced three-column row | All three inputs equal width (232 px at 1600, 200 px at 1440, 185 px at 1366), on one row; each fills its column with explicit height/padding matching the Select trigger. |
| Full-width description textarea | Description spans the full card width at every breakpoint (712 px at 1600); explicit height 9 rem, padding, border, focus ring. |
| Upload area: stronger contrast, dashed border, upload icon, visible Choose Files | Drop zone is `2px dashed` teal on `#f7fafb`, `UploadCloud` icon 30 px, clear title/hint; **Choose Files** is a strong teal button (`rgb(16,72,99)` fill, white text), changed from ghost style. |
| Submit: prominent teal primary; disabled only when invalid or submitting | Submit is `#0e7490` teal (hover `#0b5f77`), page-scoped so global `.btn.primary` is untouched; disabled while required fields are empty, otherwise enabled. |
| "Your Tickets" white heading, muted subtitle on navy | Heading `rgb(244,248,250)`, subtitle `rgb(194,211,220)`, verified against navy `rgb(7,28,47)`. |
| Ticket count badge right of heading | Badge `2 Tickets` measured immediately right of the heading, same baseline, translucent white pill — not detached at the column edge. |
| Filter toolbar: all controls one row on desktop; wrap only when necessary | Search + Status + Category + Sort + Apply Filters + Clear Filters all on one row at 1600/1440/1366/1024 (row height 66 px); labels shortened (`All`, `All`, `Newest`, `Oldest`) so no select value is truncated; responsive wrapping below 48 rem. |
| Every ticket row shows a clearly visible View Details button | `View Details` button on every row, `rgb(16,72,99)` text/border on white, visible at all viewports (width 107–121 px). |
| Table columns consistent widths, aligned headers/cells | ID 8% / Subject 21% / Category 13% / Created 14% / Messages 13% / Status 10.5% / Action 20.5%; header text shrunk to ~11px; header ↔ cell geometry matches within 1 px; no cell overflow. |
| Pagination footer light, record count, rows-per-page, page controls | Footer `rgb(247,250,251)`, `Showing 1–2 of 2` in dark, page-size select filled, numbered pages with dark-teal active state (`rgb(16,72,99)` / white), Previous/Next ghost buttons with dark text. |
| Empty details panel: centered icon, heading, helpful instruction | Centered icon circle, `No ticket selected` heading (`rgb(20,44,59)`), body text, `Select a row or click View Details` hint chip. |
| Consistent card padding, gaps, radius, alignment | Raise / filter / table / details cards all use `--color-surface-raised` + `--color-border` + `--radius-lg`, unified padding/gaps. |

| Viewport | Main width | Left column | Right column | Table rows | Page H-scroll |
| --- | --- | --- | --- | --- | --- |
| 1600×1000 | 1340 | 746 (60%) | 498 (40%) | 57 px | none |
| 1440×900 | 1180 | 650 (60%) | 434 (40%) | 57 px | none |
| 1366×768 | 1106 | 606 (60%) | 404 (40%) | 57 px | none |
| 1024×768 | 764 | stacked below | stacked below | 57 px | none |
| 768×1024 | 768 | stacked below | stacked below | 53 px | none (table card scrolls) |
| 390×844 | 390 | stacked below | stacked below | 53 px | none (table card scrolls) |

No horizontal page scrollbar at any size (`document.scrollWidth === viewport width`).

## 3. Functional results (real backend + DB)

| Test | Result | Evidence |
| --- | --- | --- |
| A. Create ticket with attachment via UI, persist after reload | PASS | Ticket + generated attachment appear immediately, survive reload, detail panel opens on it |
| B. Search by subject and ID, status/category filters, sorting, clear filters | PASS | Every filtered row matches; sort flips first row; clear restores full count |
| C. Ticket details: subject, #id, school, status, sender name/role, timestamp, attachments, reply controls | PASS | Reads seeded + fixture records |
| D. Reply appears in thread and survives reload | PASS | Reply POST 201, visible after reload |
| E. Attachment download, invalid type, oversize | PASS | Link GET 200 and valid PNG bytes; `.bin`/octet-stream 400; 6 MB PDF 400 |
| F. Pagination | PASS | Set 5 → 5 rows, Next/Previous/numbered pages, boundaries disable, set 10, filtered counts accurate |

Layout assertions include: 60/40 ratio, balanced form columns, white section heading, muted subtitle, badge right of heading, one-row filter toolbar with no truncated select values, visible `View Details` on every row, light pager footer with count/page-size/controls, teal submit, dashed drop zone with icon and Choose Files button, guided empty state.

Unit tests: `node --test tests/support-flow.test.mjs tests/frontend-api-contracts.test.mjs tests/gallery-viewer.test.mjs` → **191 passed, 0 failed**.
Production build: `npm run build` → success (pre-existing >500 kB chunk warning only).

## 4. API / network results

| Request | Status |
| --- | --- |
| `POST /api/v1/auth/login` | 200 |
| `GET /api/v1/support/tickets` | 200 |
| `POST /api/v1/support/tickets` | 201 |
| `GET /api/v1/support/tickets/{id}` | 200 |
| `POST /api/v1/support/tickets/{id}/messages` | 201 |
| `POST /api/v1/schools/1/documents/upload` (valid PNG) | 200 |
| `POST /api/v1/schools/1/documents/upload` (`application/octet-stream`) | 400 |
| `POST /api/v1/schools/1/documents/upload` (6 MB PDF) | 400 |
| attachment `GET /api/v1/schools/1/uploads/<file>` | 200 |
| `GET /api/v1/schools/1/features` | 200 |
| `GET /api/v1/schools/uploads/1-blue-horizon-academy/images/school-logo.png` | **404 — known, pre-existing missing seed asset** |

## 5. Console / page errors

- No `pageerror` exceptions.
- No unexpected `console.error` entries.
- Only the known 404 for the seeded school logo. It is explicitly excluded from failure assertions and reported below. Resource failures are otherwise captured with URL and status by the suite.

## 6. Defects found and fixed during this pass

1. **Page crash** — `validateTicketDraft is not defined` (missing import) prevented the page from rendering. Restored the import.
2. **Form widths** — inputs/selects kept intrinsic widths; Subject was narrower than its column and description was stuck at 180 px. Added width rules; description now spans the card.
3. **Submit alignment** — moved action row to the right edge (bottom-right).
4. **Filter toolbar squeeze** — four fields + actions in one row squeezed selects. Reflowed to one desktop row with the search field taking the slack column and shortened option labels so no value truncates at 1366 px.
5. **Details panel presentation** — wrapped in a proper card with header/divider and a centered empty state; nested thread card flattened.
6. **Drop zone** — now dashed, drag/drop aware, with a visible **Choose Files** button and hint.
7. **Pagination hidden with one page** — footer now always renders when `total > 0` (`alwaysShow`), so counts and page-size control are always available.
8. **105 px table rows** — inherited `.data-table { overflow-wrap: anywhere }` split labels letter-by-letter. Scoped `overflow-wrap: normal` to the ticket table; rows are now 57 px (53 px mobile).
9. **Mobile table clipping** — list card scrolls horizontally below 48 rem instead of cutting off Status/Action.
10. **New ticket not visible until manual Refresh** — `onCreated` now opens the ticket and calls `refetch()`.
11. **Backend accepted arbitrary binaries as documents** — `application/octet-stream` was in `ALLOWED_DOCUMENT_TYPES`, so `.bin`/`.exe` payloads passed a control labelled "JPG, PNG, PDF, DOCX". Removed it; invalid type now returns 400 while valid PNG still returns 200. Schools service restarted on 8002.

## 7. Test-data handling

- Every write used a unique `E2E Contact Support <timestamp>` prefix.
- All run-created tickets/messages/uploads were deleted after the final run:
  - tickets 3–59 and their messages removed; uploaded E2E files removed.
- Seeded ticket `#1 test1`, `#2 test 2`, their 4 messages and the seeded attachment remain untouched.
- Post-cleanup DB: only tickets 1 and 2; messages 1–4; `media/1-blue-horizon-academy/documents/` only the seeded `doc_20261107_151108_925608.png`.
- Temporary probe scripts were deleted; Playwright failure artifacts removed.

## 8. Screenshots

All under `test-results/contact-support/`:

- `contact-support-desktop-1600.png`, `contact-support-desktop-1440.png`, `contact-support-desktop-1366.png`, `contact-support-desktop-1024.png`
- `contact-support-tablet-768.png`, `contact-support-mobile-390.png`
- `contact-support-desktop-1600-selected.png`, `contact-support-desktop-1440-selected.png` — real seeded ticket open in Ticket Details
- `created-tickets.json` — record of IDs created by the automated run (all deleted)

## 9. Remaining issues / notes

1. **School logo 404** — seeded demo school has no logo file on disk; sidebar falls back to the monogram. Pre-existing, unrelated to this page. Fix by adding the asset or correcting the seed.
2. **Attachment filename** — the UI shows the server-generated stored name (`doc_YYYYMMDD_HHMMSS_*.png`) because the upload API discards the original filename. Functional, but not the name the user uploaded. Optional improvement: return/display `original_filename`.
3. **Priority** — disabled and fixed at "Normal"; the backend schema has no priority field. This is a deliberate limitation of the current contract.
4. **1024×768** — details panel stacks below the list by breakpoint. If strict side-by-side is required at 1024, lower the breakpoint and reduce column gutters (the details card would be ~250 px wide).
5. **Numeric ID search** — search is a case-insensitive substring over subject and ID, so a short ID like `8` can also match digits inside another subject. It only surfaced because automated subjects contain timestamps; real subjects rarely do. Could be tightened to exact ID match.
6. **Build warning** — Vite warns about the pre-existing >500 kB vendor chunk; unrelated to Contact Support.

## 10. Verdict

**PASS** for all requested layout viewports and functional flows A–F. No unexpected browser errors. Defects found during testing were fixed and re-verified, and all test data was cleaned up.

Uncommitted changes (intentional):

- Frontend: `src/pages/admin/AdminSupport.jsx`, `src/pages/admin/AdminSupport.module.css`, `src/components/ui/DocumentUpload.jsx`, `src/styles/global.css`, `src/utils/support.js`; new untracked `tests/contact-support-browser.spec.mjs`, `playwright.contact-support.config.js`, `test-results/contact-support/`.
- Backend: `common/storage.py` (octet-stream removal); runtime `media/` remains untracked.
