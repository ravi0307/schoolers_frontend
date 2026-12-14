import { chromium } from "@playwright/test";

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1600 } });
const page = await context.newPage();
await page.goto("http://127.0.0.1:4178/login");
await page.getByLabel("Username", { exact: true }).fill("ananya.sen");
await page.getByLabel("Password", { exact: true }).fill("SchoolersTest123!");
await page.getByRole("button", { name: /log in/i }).click();
await page.waitForURL(/\/teacher/);
await page.goto("http://127.0.0.1:4178/teacher/broadcast");
await page.waitForTimeout(1500);
const out = await page.evaluate(() => {
  return [...document.querySelectorAll("button")].filter(b => /Save Draft|Preview/.test(b.textContent)).map(b => {
    const cs = getComputedStyle(b);
    return { text: b.textContent.trim(), cls: b.className, color: cs.color, bg: cs.backgroundColor, border: cs.borderColor, opacity: cs.opacity };
  });
});
console.log(JSON.stringify(out, null, 2));
await browser.close();
