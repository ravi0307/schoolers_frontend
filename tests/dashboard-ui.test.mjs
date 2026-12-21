import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const page = fs.readFileSync("src/pages/admin/AdminDashboard.jsx", "utf8");
const styles = fs.readFileSync("src/pages/admin/AdminDashboard.module.css", "utf8");

test("admin dashboard uses data-backed widgets, navigation, and responsive tokenized styles", () => {
  assert.match(page, /import styles from "\.\/AdminDashboard\.module\.css"/);
  assert.match(page, /schoolOverview\(user\?\.schoolId\)/);
  assert.match(page, /summarizeTransport\(routeRows, vehicleRows\)/);
  assert.match(page, /mergeRouteStatuses\(rawRouteRows, monitoringRows\)/);
  assert.match(page, /const date = localDateKey\(new Date\(\)\);/);
  assert.match(page, /tripsApi\.getVehicleMonitoring\(date\)\.then\(\(rows\) => \(\{ date, rows \}\)\)/);
  assert.match(page, /if \(!routeEnabled \|\| monitoring\.loading\) return undefined;/);
  assert.match(page, /const timer = window\.setTimeout\(\(\) => \{[\s\S]*?refetchMonitoring\(\)[\s\S]*?\}, 30_000\);/);
  assert.match(page, /return \(\) => window\.clearTimeout\(timer\);/);
  assert.doesNotMatch(page, /window\.setInterval/);
  assert.match(page, /monitoring\.data\?\.date === todayKey/);
  assert.match(page, /monitoring\.error\s*\? "Live trip status is unavailable; showing saved route statuses\."/);
  assert.match(page, /error=\{routes\.error \|\| vehicles\.error\}/);
  assert.doesNotMatch(page, /error=\{routes\.error \|\| vehicles\.error \|\| monitoring\.error\}/);
  assert.match(styles, /\.transportNote\s*\{/);
  assert.match(page, /studentsByClass\(studentRows, classRows\)/);
  assert.match(page, /upcomingSchoolEvents\(/);
  assert.match(page, /communicationApi\.listBroadcasts\(\)/);
  assert.match(page, /setRefreshKey\(\(key\) => key \+ 1\)/);
  assert.match(page, /Add Student/);
  assert.match(page, /Review Leave/);
  assert.match(page, /\/admin\/vehicle-monitoring/);
  assert.match(page, /routeEnabled \? transportApi\.listRoutes\(\)/);
  assert.doesNotMatch(page, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(styles, /#[0-9a-fA-F]{3,8}\b/);
  assert.match(styles, /background: var\(--color-surface\)/);
  assert.match(styles, /grid-template-columns: repeat\(8, minmax\(0, 1fr\)\)/);
  assert.match(styles, /@media \(max-width: 42rem\)/);
  assert.match(styles, /@media \(max-width: 78rem\)/);
  assert.match(styles, /overflow-x: auto/);
});
