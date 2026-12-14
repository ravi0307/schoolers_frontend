import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const checkoutRoot = dirname(fileURLToPath(import.meta.url));
const OUT = join(checkoutRoot, ".comm-shots");
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1600 }, deviceScaleFactor: 2 });
const page = await context.newPage();
const errors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.on("pageerror", (err) => errors.push(`PAGEERROR: ${err.message}`));

await page.goto("http://127.0.0.1:4178/login");
await page.getByLabel("Username", { exact: true }).fill("ananya.sen");
await page.getByLabel("Password", { exact: true }).fill("SchoolersTest123!");
await page.getByRole("button", { name: /log in/i }).click();
await page.waitForURL(/\/teacher/);
await page.waitForTimeout(1500);

const shots = [
  ["dashboard", "/teacher/communication"],
  ["create", "/teacher/broadcast"],
  ["broadcasts-sent", "/teacher/broadcasts?tab=sent"],
  ["broadcasts-drafts", "/teacher/broadcasts?tab=drafts"],
  ["notifications", "/teacher/notifications"],
];
for (const [name, path] of shots) {
  await page.goto(`http://127.0.0.1:4178${path}`);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  console.log(`shot ${name}`);
}

// Broadcast drawer
await page.goto("http://127.0.0.1:4178/teacher/broadcasts?tab=sent");
await page.waitForTimeout(1500);
const viewBtn = page.getByRole("button", { name: /^View$/ }).first();
if (await viewBtn.count()) {
  await viewBtn.click();
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/broadcast-drawer.png`, fullPage: false });
  console.log("shot broadcast-drawer");
}

// Notification drawer
await page.goto("http://127.0.0.1:4178/teacher/notifications");
await page.waitForTimeout(1500);
const openBtn = page.getByRole("button", { name: /open details/i }).first();
const altBtn = page.getByRole("button", { name: /^Open$/ }).first();
if (await openBtn.count()) { await openBtn.click(); }
else if (await altBtn.count()) { await altBtn.click(); }
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/notification-drawer.png`, fullPage: false });
console.log("shot notification-drawer");

console.log("ERRORS:\n" + (errors.length ? errors.join("\n") : "none"));
await browser.close();
