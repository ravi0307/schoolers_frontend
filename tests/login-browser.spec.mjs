import { expect, test } from "@playwright/test";

async function startRecovery(page, identifier = "  teacher1  ") {
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.getByLabel("Username or email address", { exact: true }).fill(identifier);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}

for (const status of [200, 500]) {
  test(`ignores abandoned lookup completion (${status}) while a new lookup is pending`, async ({ page }) => {
    const requests = [];
    await page.route("**/auth/forgot-password", route => { requests.push(route); });
    await page.goto("/login");
    await startRecovery(page, "old-user");
    await expect.poll(() => requests.length).toBe(1);
    await page.getByRole("button", { name: "Back to sign in", exact: true }).first().click();
    await expect(page.getByRole("heading", { name: "Schoolers Sign In" })).toBeVisible();
    await startRecovery(page, "current-user");
    await expect.poll(() => requests.length).toBe(2);
    await requests[0].fulfill({ status, json: { identifier: "old-user" } });
    // A second request's pending state must survive the stale finally block too.
    await expect(page.getByRole("button", { name: "Sending OTP…" })).toBeDisabled();
    await expect(page.getByLabel("Username or email address", { exact: true })).toHaveValue("current-user");
    await requests[1].fulfill({ json: { identifier: "current-user" } });
    await expect(page.getByLabel("OTP digit 1", { exact: true })).toBeVisible();
    await expect(page.locator(".otp-user")).toHaveText("current-user");
  });

  test(`current lookup (${status}) supports normalized reset, digit edits and paste`, async ({ page }) => {
    await page.route("**/auth/forgot-password", route => {
      expect(route.request().postDataJSON()).toEqual({ identifier: "teacher1" });
      return route.fulfill({ status, json: {} });
    });
    let reset;
    await page.route("**/auth/forgot-password/reset", route => {
      reset = route.request().postDataJSON();
      return route.fulfill({ json: { message: "Password updated" } });
    });
    await page.goto("/login");
    await expect(page.getByLabel("Username", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await startRecovery(page);
    const digits = page.locator(".otp-inputs input");
    await expect(digits).toHaveCount(6);
    await page.getByLabel("OTP digit 1", { exact: true }).focus();
    await page.keyboard.type("123456");
    await expect.poll(() => digits.evaluateAll(inputs => inputs.map(input => input.value))).toEqual(["1", "2", "3", "4", "5", "6"]);
    await digits.nth(2).fill("");
    await expect.poll(() => digits.evaluateAll(inputs => inputs.map(input => input.value))).toEqual(["1", "2", "", "4", "5", "6"]);
    await digits.nth(2).press("Backspace");
    await expect(digits.nth(1)).toBeFocused();
    await digits.nth(2).fill("9");
    await expect(digits.nth(3)).toBeFocused();
    await expect.poll(() => digits.evaluateAll(inputs => inputs.map(input => input.value))).toEqual(["1", "", "9", "4", "5", "6"]);
    // Use a real clipboard event so the browser supplies getData.
    await digits.first().evaluate(el => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text", "654321");
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true }));
    });
    await expect.poll(() => digits.evaluateAll(inputs => inputs.map(input => input.value))).toEqual(["6", "5", "4", "3", "2", "1"]);
    await page.getByLabel("New password", { exact: true }).fill("Newpass123");
    await page.getByLabel("Confirm new password", { exact: true }).fill("Newpass123");
    await page.getByRole("button", { name: "Update Password", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Password Updated" })).toBeVisible();
    expect(reset).toEqual({ identifier: "teacher1", otp: "654321", new_password: "Newpass123" });
  });
}
