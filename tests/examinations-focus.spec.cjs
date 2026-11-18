const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('schoolers_access_token', 'focus-test');
    localStorage.setItem('schoolers_user', JSON.stringify({ userId: 1, role: 'admin', schoolId: 1 }));
  });
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const body = path.endsWith('/features') ? { examinations_enabled: true }
      : path.endsWith('/auth/me') ? { role: 'admin', user_id: 1 }
      : path.endsWith('/examinations') ? [1, 2].map(exam_id => ({ exam_id, name: `Focus exam ${exam_id}`, status: 'draft', display_status: 'Draft', classes: [] }))
      : [];
    await route.fulfill({ json: body });
  });
  await page.goto('/admin/examinations');
  await expect(page.getByTitle('More actions')).toHaveCount(2);
});

for (const key of ['Tab', 'Shift+Tab']) {
  test(`${key} continues from the row trigger`, async ({ page }) => {
    const trigger = page.getByTitle('More actions').first();
    await trigger.focus();
    await page.keyboard.press(key);
    const expected = await page.evaluate(() => document.activeElement.outerHTML);
    await trigger.click();
    await expect(page.getByRole('menuitem').first()).toBeFocused();
    await page.keyboard.press(key);
    await expect(page.getByRole('menu')).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement.outerHTML)).toBe(expected);
  });
}

for (const kind of ['delete', 'cancel']) {
  test(`${kind} retains focus while pending and after failure`, async ({ page }) => {
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route(/\/api\/v1\/examinations\/1(?:\/cancel)?$/, async route => {
      await pending;
      await route.fulfill({ status: 500, json: { detail: 'Synthetic failure' } });
    });
    await page.getByTitle('More actions').first().click();
    await page.getByRole('menuitem', { name: kind === 'delete' ? 'Delete draft' : 'Cancel examination' }).click();
    const dialog = page.getByRole('dialog');
    if (kind === 'cancel') await dialog.getByLabel('Reason *').fill('Synthetic reason');
    const keep = dialog.getByRole('button', { name: 'Keep it' });
    const submit = dialog.getByRole('button', { name: kind === 'delete' ? 'Delete' : 'Cancel Examination', exact: true });
    await submit.click();
    await expect(submit).toBeDisabled();
    await expect(keep).toBeFocused();
    for (const key of ['Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Escape', 'Enter']) {
      await page.keyboard.press(key);
      await expect(dialog).toBeVisible();
      expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
    }
    release();
    await expect(submit).toBeEnabled();
    await expect(keep).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    if (kind === 'cancel') {
      await expect(dialog.getByLabel('Reason *')).toBeFocused();
      await page.keyboard.press('Shift+Tab');
    }
    await expect(submit).toBeFocused();
    await page.keyboard.press('Tab');
    if (kind === 'cancel') {
      await expect(dialog.getByLabel('Reason *')).toBeFocused();
      await page.keyboard.press('Tab');
    }
    await expect(keep).toBeFocused();
    await keep.click();
    await expect(dialog).toHaveCount(0);
  });
}
