import { test, expect, type Page } from '@playwright/test';
import {
  hasCredentials,
  getCredentials,
  gotoLogin,
  submitLogin,
  expectLoginSuccess,
  expectLoginFailure,
  imsBaseUrl,
} from './support/login-helpers';

const demoDelay = Number(process.env.IMS_DEMO_DELAY_MS ?? 1500);

function pause(page: Page) {
  return demoDelay > 0 ? page.waitForTimeout(demoDelay) : Promise.resolve();
}

function openSection(
  page: Page,
  headingPattern: RegExp,
  locator: () => ReturnType<Page['getByRole']>,
) {
  return async () => {
    const el = locator();
    await el.waitFor({ state: 'visible' });
    await el.click();
    await page.waitForLoadState('networkidle');
    await pause(page);
    const heading = page.getByRole('heading', { name: headingPattern }).first();
    if ((await heading.count()) > 0) await expect(heading).toBeVisible();
    await pause(page);
  };
}

test.describe('@ims IMS login flows', () => {
  test.skip(!hasCredentials, 'Set IMS_ADMIN_EMAIL and IMS_ADMIN_PASSWORD in .env');

  test.beforeEach(async ({ page }) => {
    await gotoLogin(page);
  });

  test('authenticates clinic admin credentials', async ({ page }) => {
    const { email, password } = getCredentials();
    await submitLogin(page, email, password);
    await expectLoginSuccess(page);
  });

  test('rejects login when password is invalid', async ({ page }) => {
    const { email } = getCredentials();
    await submitLogin(page, email, 'incorrect-password!');
    await expectLoginFailure(page);
  });

  test('rejects login when email is unknown', async ({ page }) => {
    const { password } = getCredentials();
    await submitLogin(page, `qa+${Date.now()}@example.com`, password);
    await expectLoginFailure(page);
  });

  test.afterEach(async ({ context }) => {
    await context.clearCookies();
    await context.clearPermissions();
  });
});

test.describe('@ims IMS health calendar navigation', () => {
  test.skip(!hasCredentials, 'Set IMS_ADMIN_EMAIL and IMS_ADMIN_PASSWORD in .env');

  test('visits major calendar sections', async ({ page }) => {
    const { email, password } = getCredentials();
    await gotoLogin(page);
    await submitLogin(page, email, password);
    await expectLoginSuccess(page, { verifyUserMenu: false });

    await page.getByRole('button', { name: 'Health Calendar' }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Health Calendar' }).click();
    await page.waitForLoadState('networkidle');
    await pause(page);

    const sections = [
      { heading: /analytics/i, locator: () => page.getByRole('link', { name: /analytics/i }) },
      { heading: /patients/i, locator: () => page.getByRole('link', { name: /patients/i }) },
      { heading: /appointments/i, locator: () => page.getByRole('link', { name: /appointments/i }) },
      { heading: /front desk/i, locator: () => page.getByRole('link', { name: /front desk/i }) },
      { heading: /refill requests/i, locator: () => page.getByRole('link', { name: /refill requests/i }) },
      { heading: /reminder preferences/i, locator: () => page.getByRole('link', { name: /reminder preferences/i }) },
      { heading: /clinic availability/i, locator: () => page.getByRole('link', { name: /clinic availability/i }) },
      { heading: /calendar integrations/i, locator: () => page.getByRole('link', { name: /calendar integrations/i }) },
      { heading: /logs/i, locator: () => page.getByRole('link', { name: /logs/i }) },
    ];

    for (const s of sections) {
      await openSection(page, s.heading, s.locator)();
    }
  });

  test('redirects unauthorized access to login', async ({ page }) => {
    await page.goto(`${imsBaseUrl}services/services`);
    await expect(page).toHaveURL(new RegExp('/login', 'i'));
    await expect(page.getByRole('button', { name: /login/i })).toBeVisible();
  });
});

test.describe('@ims IMS dental calendar navigation', () => {
  test.skip(!hasCredentials, 'Set IMS_ADMIN_EMAIL and IMS_ADMIN_PASSWORD in .env');

  test('visits dental calendar sections', async ({ page }) => {
    const { email, password } = getCredentials();
    await gotoLogin(page);
    await submitLogin(page, email, password);
    await expectLoginSuccess(page, { verifyUserMenu: false });

    await page.getByRole('button', { name: 'Dental Calendar' }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Dental Calendar' }).click();
    await page.waitForLoadState('networkidle');
    await pause(page);

    const sections = [
      { heading: /analytics/i, locator: () => page.getByRole('link', { name: /analytics/i }) },
      { heading: /appointments/i, locator: () => page.getByRole('link', { name: /appointments/i }) },
      { heading: /visit types/i, locator: () => page.getByRole('link', { name: /visit types/i }) },
      { heading: /logs/i, locator: () => page.getByRole('link', { name: /logs/i }) },
    ];

    for (const s of sections) {
      await openSection(page, s.heading, s.locator)();
    }
  });

  test('redirects unauthorized access to login', async ({ page }) => {
    await page.goto(`${imsBaseUrl}services/dental`);
    await expect(page).toHaveURL(new RegExp('/login', 'i'));
    await expect(page.getByRole('button', { name: /login/i })).toBeVisible();
  });
});

test.describe('@ims IMS account receivables', () => {
  test.skip(!hasCredentials, 'Set IMS_ADMIN_EMAIL and IMS_ADMIN_PASSWORD in .env');

  test('loads account receivable sections', async ({ page }) => {
    const { email, password } = getCredentials();
    await gotoLogin(page);
    await submitLogin(page, email, password);
    await expectLoginSuccess(page, { verifyUserMenu: false });

    await page.getByRole('button', { name: 'Account Receivables' }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Account Receivables' }).click();
    await page.waitForLoadState('networkidle');
    await pause(page);

    const sections = [
      { heading: /ar operations/i, locator: () => page.getByRole('link', { name: /ar operations/i }) },
      { heading: /invoice list/i, locator: () => page.getByRole('link', { name: /invoice list/i }) },
      { heading: /patients/i, locator: () => page.getByRole('link', { name: /patients/i }) },
    ];

    for (const s of sections) {
      await openSection(page, s.heading, s.locator)();
    }
  });
});

test.describe('@ims IMS insurance and other tabs', () => {
  test.skip(!hasCredentials, 'Set IMS_ADMIN_EMAIL and IMS_ADMIN_PASSWORD in .env');

  test('loads insurance and other tab sections', async ({ page }) => {
    const { email, password } = getCredentials();
    await gotoLogin(page);
    await submitLogin(page, email, password);
    await expectLoginSuccess(page, { verifyUserMenu: false });

    const sections = [
      { heading: /insurance chat/i, locator: () => page.getByRole('link', { name: /insurance chat/i }) },
      { heading: /patient acquisition/i, locator: () => page.getByRole('link', { name: /patient acquisition/i }) },
      { heading: /plans & packages/i, locator: () => page.getByRole('link', { name: /plans & packages/i }) },
      { heading: /sales material/i, locator: () => page.getByRole('link', { name: /sales material/i }) },
      { heading: /phone directory/i, locator: () => page.getByRole('link', { name: /phone directory/i }) },
      { heading: /staff management/i, locator: () => page.getByRole('link', { name: /staff management/i }) },
    ];

    for (const s of sections) {
      await openSection(page, s.heading, s.locator)();
    }
  });

  test('requires authentication', async ({ page }) => {
    await page.goto(imsBaseUrl);
    await expect(page).toHaveURL(new RegExp('/login', 'i'));
    await expect(page.getByRole('button', { name: /login/i })).toBeVisible();
  });
});
