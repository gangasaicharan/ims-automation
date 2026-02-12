import { test, expect } from '@playwright/test';

test('test', async ({ page }) => {
  await page.goto('https://staging-ims.ezmedtech.ai/');
  await page.getByRole('textbox', { name: 'Email' }).click();
  await page.getByRole('textbox', { name: 'Email' }).fill('jnanendra@ezmedtech.ai');
  await page.getByRole('textbox', { name: 'Password' }).click();
  await page.getByRole('textbox', { name: 'Password' }).fill('india123');
  await page.getByRole('button', { name: 'Login →' }).click();
  await page.getByRole('button', { name: 'MN Martha Nelson clinic_admin' }).click();
  await page.getByRole('menuitem', { name: 'Logout' }).click();
});