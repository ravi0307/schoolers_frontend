import { chromium } from "@playwright/test";

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto("http://127.0.0.1:4178/login");
await page.getByLabel("Username", { exact: true }).fill("ananya.sen");
await page.getByLabel("Password", { exact: true }).fill("SchoolersTest123!");
await page.getByRole("button", { name: /log in/i }).click();
await page.waitForURL(/\/teacher/);

for (const path of ["/teacher/notifications", "/teacher/broadcasts?tab=sent"]) {
  await page.goto(`http://127.0.0.1:4178${path}`);
  await page.waitForTimeout(1500);
  const info = await page.evaluate(() => {
    const wrap = document.querySelector('[class*="tableWrap"]');
    const table = wrap?.querySelector("table");
    const card = document.querySelector('[class*="tableCard"]');
    const pageEl = document.querySelector('[class*="page"]');
    return {
      viewport: window.innerWidth,
      page: pageEl?.getBoundingClientRect().width,
      card: card?.getBoundingClientRect().width,
      wrapClient: wrap?.clientWidth,
      wrapScroll: wrap?.scrollWidth,
      tableWidth: table?.getBoundingClientRect().width,
      bodyScroll: document.body.scrollWidth,
      docClient: document.documentElement.clientWidth,
    };
  });
  console.log(path, JSON.stringify(info));
}
// footer ghost computed color
await page.goto("http://127.0.0.1:4178/teacher/notifications");
await page.waitForTimeout(1200);
await page.getByRole("button", { name: /^Open$/ }).first().click();
await page.waitForTimeout(1200);
const ghost = await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find((b) => /mark as/i.test(b.textContent));
  if (!btn) return null;
  const cs = getComputedStyle(btn);
  return { color: cs.color, background: cs.backgroundColor, border: cs.borderColor, text: btn.textContent.trim() };
});
console.log("ghost", JSON.stringify(ghost));
await browser.close();
