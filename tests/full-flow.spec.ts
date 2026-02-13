import 'dotenv/config';
import { test, expect, type Page } from '@playwright/test';
import {
  hasCredentials,
  getCredentials,
  gotoLogin,
  submitLogin,
  expectLoginSuccess,
} from './support/login-helpers';

const delayMs = Math.min(800, Number(process.env.IMS_DEMO_DELAY_MS ?? 500));

async function delay(page: Page): Promise<void> {
  if (delayMs > 0) await page.waitForTimeout(delayMs);
}

async function openSection(
  page: Page,
  headingPattern: RegExp,
  locator: () => ReturnType<Page['getByRole']>,
) {
  const el = locator();
  await el.waitFor({ state: 'visible', timeout: 15_000 });
  await el.click();
  await delay(page);
  await page.waitForLoadState('networkidle', { timeout: 15_000 });
  await delay(page);
  const heading = page.getByRole('heading', { name: headingPattern }).first();
  if ((await heading.count()) > 0) await expect(heading).toBeVisible({ timeout: 10_000 });
}

test.describe('@full-flow login, all pages and subpages, logout', () => {
  test.skip(!hasCredentials, 'Set IMS_ADMIN_EMAIL and IMS_ADMIN_PASSWORD in .env');

  test('login, verify all pages and subpages load, logout', async ({ page }) => {
    test.setTimeout(180_000);
    const { email, password } = getCredentials();
    await gotoLogin(page);
    await submitLogin(page, email, password);
    await expectLoginSuccess(page, { verifyUserMenu: false });

    // Health Calendar + subpages
    await page.getByRole('button', { name: 'Health Calendar' }).waitFor({ state: 'visible', timeout: 15_000 });
    await page.getByRole('button', { name: 'Health Calendar' }).click();
    await delay(page);
    await page.waitForLoadState('networkidle', { timeout: 15_000 });
    await delay(page);

    const healthSections = [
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
    for (const s of healthSections) await openSection(page, s.heading, s.locator);

    // Dental Calendar + subpages
    await page.getByRole('button', { name: 'Dental Calendar' }).waitFor({ state: 'visible', timeout: 15_000 });
    await page.getByRole('button', { name: 'Dental Calendar' }).click();
    await delay(page);
    await page.waitForLoadState('networkidle', { timeout: 15_000 });
    await delay(page);

    const dentalSections = [
      { heading: /analytics/i, locator: () => page.getByRole('link', { name: /analytics/i }) },
      { heading: /appointments/i, locator: () => page.getByRole('link', { name: /appointments/i }) },
      { heading: /visit types/i, locator: () => page.getByRole('link', { name: /visit types/i }) },
      { heading: /logs/i, locator: () => page.getByRole('link', { name: /logs/i }) },
    ];
    for (const s of dentalSections) await openSection(page, s.heading, s.locator);

    // Account Receivables + subpages
    await page.getByRole('button', { name: 'Account Receivables' }).waitFor({ state: 'visible', timeout: 15_000 });
    await page.getByRole('button', { name: 'Account Receivables' }).click();
    await delay(page);
    await page.waitForLoadState('networkidle', { timeout: 15_000 });
    await delay(page);

    const arSections = [
      { heading: /ar operations/i, locator: () => page.getByRole('link', { name: /ar operations/i }) },
      { heading: /invoice list/i, locator: () => page.getByRole('link', { name: /invoice list/i }) },
      { heading: /patients/i, locator: () => page.getByRole('link', { name: /patients/i }) },
    ];
    for (const s of arSections) await openSection(page, s.heading, s.locator);
    await delay(page);

    // Insurance & other tabs + subpages
    const insuranceSections = [
      { heading: /insurance chat/i, locator: () => page.getByRole('link', { name: /insurance chat/i }) },
      { heading: /plans & packages/i, locator: () => page.getByRole('link', { name: /plans & packages/i }) },
      { heading: /sales material/i, locator: () => page.getByRole('link', { name: /sales material/i }) },
      { heading: /phone directory/i, locator: () => page.getByRole('link', { name: /phone directory/i }) },
      { heading: /staff management/i, locator: () => page.getByRole('link', { name: /staff management/i }) },
    ];
    for (const s of insuranceSections) await openSection(page, s.heading, s.locator);
    await delay(page);

    // Logout
    await page.waitForLoadState('networkidle', { timeout: 15_000 });
    await delay(page);
    const userMenu = page.getByRole('button').filter({ hasText: /clinic|admin/i }).first();
    await userMenu.waitFor({ state: 'visible', timeout: 30_000 });
    await userMenu.scrollIntoViewIfNeeded();
    await userMenu.click();
    await page.getByRole('menuitem', { name: /logout/i }).waitFor({ state: 'visible', timeout: 10_000 });
    await page.getByRole('menuitem', { name: /logout/i }).click();
    await page.waitForLoadState('networkidle', { timeout: 15_000 });
    // Login page can be at base (/) or /login; check path
    await expect(page).toHaveURL(
      (url: URL) => {
        const path = url.pathname.replace(/\/$/, '') || '/';
        return path === '/' || /\/login/i.test(path);
      },
      { timeout: 15_000 },
    );
    await expect(page.getByRole('button', { name: /login/i })).toBeVisible();
  });
});
