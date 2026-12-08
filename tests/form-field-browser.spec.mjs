import assert from "node:assert/strict";
import { expect, test } from "@playwright/test";

test("FormField connects wrapped custom controls without labeling decorative siblings", async ({ page, baseURL }) => {
  const runtimeErrors = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") runtimeErrors.push(message.text());
  });
  await page.goto(`${baseURL}/login`, { waitUntil: "networkidle" });
  await page.evaluate(async () => {
    const target = document.createElement("div");
    target.id = "form-field-harness-root";
    document.body.appendChild(target);
    const { mountFormFieldHarness } = await import("/tests/form-field-harness.jsx");
    window.__formFieldHarnessUnmount = mountFormFieldHarness(target);
  });

  if (runtimeErrors.length > 0) {
    assert.fail(`FormField harness threw: ${runtimeErrors.join("\n")}`);
  }
  await expect(page.getByTestId("form-field-harness")).toBeVisible();
  const cityInput = page.getByLabel("City");
  await expect(cityInput).toHaveAttribute("id", "city");
  await expect(cityInput).toHaveAttribute("required", "");
  await expect(cityInput).toHaveAttribute("aria-invalid", "true");
  const describedBy = (await cityInput.getAttribute("aria-describedby")).split(/\s+/);
  assert.ok(describedBy.includes("city-hint"));
  assert.ok(describedBy.includes("city-error"));

  const icon = page.getByTestId("city-icon");
  await expect(icon).not.toHaveAttribute("id");
  await expect(icon).not.toHaveAttribute("required");
  await expect(icon).not.toHaveAttribute("aria-invalid");
  await expect(icon).not.toHaveAttribute("aria-describedby");

  const directInput = page.getByLabel("Direct field");
  await expect(directInput).toHaveAttribute("id", "direct");
  await expect(directInput).toHaveAttribute("required", "");
  await expect(directInput).toHaveAttribute("aria-describedby", "direct-hint");

  const fragmentInput = page.getByLabel("Fragment field");
  await expect(fragmentInput).toHaveAttribute("id", "fragment");
  await expect(fragmentInput).toHaveAttribute("required", "");
  await expect(fragmentInput).toHaveAttribute("aria-describedby", "fragment-hint");
  await expect(page.getByTestId("fragment-decoration")).not.toHaveAttribute("id");
});
