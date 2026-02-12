import { test, expect } from '@playwright/test';
import {
  hasCredentials,
  getCredentials,
  gotoLogin,
  submitLogin,
  expectLoginSuccess,
  imsBaseUrl,
} from './support/login-helpers';

test.describe('@i693 I-693 suite', () => {
  test.skip(!hasCredentials, 'Set IMS_ADMIN_EMAIL and IMS_ADMIN_PASSWORD in .env');

  test('I-693 smoke check after login', async ({ page }) => {
    const { email, password } = getCredentials();
    await gotoLogin(page);
    await submitLogin(page, email, password);
    await expectLoginSuccess(page, { verifyUserMenu: false });
    await expect(page).toHaveTitle(/IMS/i);
  });

  test('requires authentication', async ({ page }) => {
    await page.goto(imsBaseUrl);
    await expect(page).toHaveURL(new RegExp('/login', 'i'));
    await expect(page.getByRole('button', { name: /login/i })).toBeVisible();
  });
});
