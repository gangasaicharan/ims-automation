import { config as loadEnv } from 'dotenv';
import { expect, type Page } from '@playwright/test';

loadEnv({ path: require('path').resolve(process.cwd(), '../.env') });
loadEnv();

const DEFAULT_DEMO_DELAY_MS = 1500;
const INVALID_MESSAGE_REGEX = /Invalid email or password/i;

function getBaseUrl(): string {
  const url = process.env.IMS_BASE_URL;
  if (!url?.trim()) {
    throw new Error('IMS_BASE_URL must be set in .env before running IMS specs.');
  }
  return normalizeBaseUrl(url.trim());
}

const baseURLInternal = getBaseUrl();
const validEmail = process.env.IMS_ADMIN_EMAIL ?? '';
const validPassword = process.env.IMS_ADMIN_PASSWORD ?? '';
const demoDelayMs = Number(process.env.IMS_DEMO_DELAY_MS ?? DEFAULT_DEMO_DELAY_MS);
const imsOrigin = baseURLInternal.replace(/\/$/, '');

export const imsBaseUrl = baseURLInternal;
export const hasCredentials = Boolean(validEmail && validPassword);

export type Credentials = {
  email: string;
  password: string;
};

export function getCredentials(): Credentials {
  if (!hasCredentials) {
    throw new Error('Set IMS_ADMIN_EMAIL and IMS_ADMIN_PASSWORD before running IMS specs.');
  }

  return {
    email: validEmail,
    password: validPassword,
  };
}

export async function gotoLogin(page: Page): Promise<void> {
  await page.context().grantPermissions(['geolocation'], { origin: imsOrigin });
  await page.goto(imsBaseUrl);
  await expect(page).toHaveURL(new RegExp(escapeForRegex(imsBaseUrl)));
  await pauseForDemo(page);
}

export async function submitLogin(page: Page, email: string, password: string): Promise<void> {
  const emailField = page.getByRole('textbox', { name: /email/i });
  const passwordField = page.getByRole('textbox', { name: /password/i });
  const submitButton = page.getByRole('button', { name: /login/i });

  await emailField.fill(email);
  await passwordField.fill(password);
  await pauseForDemo(page);
  await submitButton.click();
  await page.waitForLoadState('networkidle');
  await pauseForDemo(page);
}

type SuccessOptions = {
  verifyUserMenu?: boolean;
};

export async function expectLoginSuccess(page: Page, options: SuccessOptions = {}): Promise<void> {
  const { verifyUserMenu = true } = options;
  const dashboardUrlPattern = new RegExp(
    `${escapeForRegex(imsBaseUrl)}(services|dashboard|home)(/.*)?`,
    'i',
  );

  await page.waitForURL(dashboardUrlPattern, {
    timeout: 30_000,
    waitUntil: 'networkidle',
  });
  await expect(page).not.toHaveURL(/\/login/i);

  const dashboardHeading = page.getByRole('heading', { name: /services|dashboard|calendar/i }).first();
  if ((await dashboardHeading.count()) > 0) {
    await expect(dashboardHeading).toBeVisible();
  }

  const healthCalendarButton = page.getByRole('button', { name: /health calendar/i }).first();
  if ((await healthCalendarButton.count()) > 0) {
    await expect(healthCalendarButton).toBeVisible();
  }

  if (verifyUserMenu) {
    // Prefer pattern that matches user menu (e.g. "RK Rakesh Kumar clinic_admin") but not sidebar "Account Receivables"
    const userMenuButton = page.getByRole('button', { name: /clinic_admin|profile|user/i }).first();
    await expect(userMenuButton).toBeVisible();
    await userMenuButton.click();
    await expect(page.getByRole('menuitem', { name: /logout/i })).toBeVisible();
  }

  await pauseForDemo(page);
}

/**
 * After login we may land on the services page or a first-service home. Always
 * go to the services list URL so the Health Calendar button is present, then
 * open it only if its dropdown is not already open.
 */
export async function goToHealthCalendar(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  const base = imsOrigin;
  const servicesUrl = `${base}/services/services`;

  await page.goto(servicesUrl, { waitUntil: 'networkidle', timeout: 30_000 });
  await pauseForDemo(page);

  // Button or link that opens Health Calendar (sidebar entry)
  const healthCalendarEntry = page
    .getByRole('button', { name: /health calendar/i })
    .or(page.getByRole('link', { name: /health calendar/i }))
    .first();
  await expect(healthCalendarEntry).toBeVisible({ timeout: 20_000 });

  const patientsLink = page.getByRole('link', { name: /patients/i }).first();
  const dropdownAlreadyOpen = await patientsLink.isVisible();
  if (!dropdownAlreadyOpen) {
    await healthCalendarEntry.click();
    await pauseForDemo(page);
  }
}

export async function expectLoginFailure(page: Page): Promise<void> {
  const errorBanner = page.getByText(INVALID_MESSAGE_REGEX);
  await expect(errorBanner).toBeVisible();
  await expect(page.getByRole('button', { name: /login/i })).toBeEnabled();
  await expect(page).toHaveURL(new RegExp(escapeForRegex(imsBaseUrl)));
  await pauseForDemo(page);
}

export function normalizeBaseUrl(url: string): string {
  return url.endsWith('/') ? url : `${url}/`;
}

function escapeForRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function pauseForDemo(page: Page, delay = demoDelayMs): Promise<void> {
  if (delay > 0) {
    await page.waitForTimeout(delay);
  }
}
