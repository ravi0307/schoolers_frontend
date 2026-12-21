import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const contains = (file, patterns) => {
  const source = read(file);
  for (const pattern of patterns) {
    assert.match(source, pattern, `${file} is missing ${pattern}`);
  }
};

test("parent gallery client only calls read-only gallery endpoints", () => {
  const api = "src/api/gallery.js";
  contains(api, [
    /client\.get\("\/media\/parent\/gallery\/summary"\)/,
    /client\.get\("\/media\/parent\/gallery\/categories"\)/,
    /client\.get\("\/media\/parent\/gallery\/academic-years"\)/,
    /client\.get\("\/media\/parent\/gallery", \{ params: filters \}\)/,
    /client\.get\("\/media\/parent\/gallery\/albums", \{ params: filters \}\)/,
    /client\.get\(`\/media\/parent\/gallery\/albums\/\$\{albumId\}`\)/,
    /\.get\(`\/media\/parent\/gallery\/children\/\$\{studentId\}\/activities`/,
    /client\.get\(`\/media\/parent\/gallery\/media\/\$\{mediaId\}`\)/,
    /responseType: "blob"/,
    /client\.post\(`\/media\/parent\/gallery\/media\/\$\{mediaId\}\/reports`/,
  ]);
  // Write routes exist for staff only; they must not gain a parent wrapper.
  assert.doesNotMatch(read(api), /parent.*\.(post|patch|delete)\(`?\/media\/(?!parent)/);
});

test("parent gallery page is read-only and keeps child context", () => {
  const page = read("src/pages/parent/ParentGallery.jsx");
  for (const pattern of [
    /parentGalleryMedia/,
    /parentGalleryAlbums/,
    /parentGalleryChildActivities/,
    /useParentContext/,
    /selectedChildId/,
    /searchParams\.get\("albumId"\)/,
    /searchParams\.get\("mediaId"\)/,
    /searchParams\.get\("classId"\)/,
    /MediaDetailsDrawer/,
    /ReportDrawer/,
    /downloadParentGalleryMedia/,
    /reportParentGalleryMedia/,
    /You already reported this item/,
    /reportFormId\.current/,
    /formId !== reportFormId\.current/,
    /<ErrorBanner message=\{filterError \|\| null\} \/>/,
  ]) {
    assert.match(page, pattern, `ParentGallery is missing ${pattern}`);
  }
  assert.doesNotMatch(page, /apiErrorMessage\(filterError\)/);
  assert.doesNotMatch(page, /canUpload/);
  assert.doesNotMatch(page, /deleteGalleryMedia/);
  assert.doesNotMatch(page, /style=\{\{/i);
});

test("parent gallery exposes search, filters, sorting and all three views", () => {
  const page = read("src/pages/parent/ParentGallery.jsx");
  for (const pattern of [
    /id="gallery-search"/,
    /id="gallery-type"/,
    /id="gallery-album"/,
    /id="gallery-category"/,
    /id="gallery-year"/,
    /id="gallery-from"/,
    /id="gallery-to"/,
    /id="gallery-sort"/,
    /id="gallery-child-filter"/,
    /role="tablist"/,
    /"All Media"/,
    /"Albums"/,
    /"My Child's Activities"/,
    /Clear filters/,
    /<Pagination/,
    /\{tab !== "activities" && \(/,
    /\{tab === "media" && \(/,
    /activeAlbumSearch/,
    /aria-label="Clear album search"/,
    /\{isAlbumView && \(/,
    /activities\.length > 0 \|\| activityPageCount > 1/,
  ]) {
    assert.match(page, pattern, `ParentGallery is missing ${pattern}`);
  }
  assert.doesNotMatch(
    page,
    /\{tab === "activities" && selectedChildId != null && activities\.length > 0 && \(/,
  );
});

test("media cards and drawers cover unavailable previews, downloads and reports", () => {
  const cards = read("src/components/parent/ParentGalleryCards.jsx");
  for (const pattern of [
    /Preview unavailable/,
    /kind === "video"/,
    /<video/,
    /<img/,
    /Actions for \$\{item\.title\}/,
    /label: "Download"/,
    /label: "Report"/,
    /album\.photo_count/,
    /group\.album/,
  ]) {
    assert.match(cards, pattern, `cards are missing ${pattern}`);
  }
  const drawers = read("src/components/parent/ParentGalleryDrawers.jsx");
  for (const pattern of [
    /<RightDrawer/,
    /controls/,
    /Submit Report/,
    /title="Report Media"/,
    /REPORT_MAX_LENGTH = 500/,
    /maxLength=\{REPORT_MAX_LENGTH\}/,
    /media\?\.preview_url \|\| media\?\.thumbnail_url/,
    /src=\{source\}/,
    /media\?\.media_kind === "video"/,
    /src=\{reportSource\}/,
    /aria-label="Report preview unavailable"/,
  ]) {
    assert.match(drawers, pattern, `drawers are missing ${pattern}`);
  }
  assert.doesNotMatch(drawers, /src=\{media\.thumbnail_url \|\| media\.preview_url\}/);
  assert.doesNotMatch(drawers, /const reportSource = media\?\.thumbnail_url \|\| media\?\.preview_url/);
});

test("report reasons mirror the backend allow-list", () => {
  const reasons = read("src/utils/parentGallery.js");
  for (const key of [
    "incorrect_association",
    "privacy",
    "inappropriate",
    "incorrect_description",
    "other",
  ]) {
    assert.match(reasons, new RegExp(`"${key}"`));
  }
});

test("parent gallery stylesheets are tokenized and responsive", () => {
  for (const file of [
    "src/pages/parent/ParentGallery.module.css",
    "src/components/parent/ParentGalleryCards.module.css",
    "src/components/parent/ParentGalleryDrawers.module.css",
  ]) {
    const sheet = read(file);
    assert.match(sheet, /var\(--(?:color|space|font|radius)-/, `${file} should use tokens`);
    assert.match(sheet, /@media/, `${file} should be responsive`);
    assert.doesNotMatch(sheet, /#[0-9a-fA-F]{3,8}\b/, `${file} should not hard-code colors`);
    assert.doesNotMatch(sheet, /\b\d+(?:\.\d+)?px\b/i, `${file} should not use px`);
    assert.doesNotMatch(sheet, /!important/, `${file} should not use overrides`);
  }
});
