/**
 * All scenarios: negative login tests + happy path (login → full flow → logout).
 * Run: npx playwright test tests/all-scenarios.spec.ts
 */
import 'dotenv/config';
import { test, expect, type Page } from '@playwright/test';
import {
  gotoLogin,
  submitLogin,
  expectLoginSuccess,
  expectLoginFailure,
  goToHealthCalendar,
  getCredentials,
  hasCredentials,
  imsBaseUrl,
} from './support/login-helpers';

const demoDelayMs = Math.min(500, Number(process.env.IMS_DEMO_DELAY_MS ?? 0));

async function demoDelay(page: { waitForTimeout: (ms: number) => Promise<void> }): Promise<void> {
  if (demoDelayMs > 0) await page.waitForTimeout(demoDelayMs);
}

// ---------- Helpers for happy path (Health Calendar schedule/reschedule) ----------
function getNextWeekdayDate(daysAhead = 7): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const day = d.getDay();
  if (day === 0) d.setDate(d.getDate() + 1);
  if (day === 6) d.setDate(d.getDate() + 2);
  return d.toISOString().slice(0, 10);
}

function getRandomWeekdayDates(count: number, minDaysAhead = 2, maxDaysAhead = 60): string[] {
  const dates: string[] = [];
  const seen = new Set<string>();
  while (dates.length < count) {
    const offset = minDaysAhead + Math.floor(Math.random() * (maxDaysAhead - minDaysAhead + 1));
    const dateStr = getNextWeekdayDate(offset);
    if (!seen.has(dateStr)) {
      seen.add(dateStr);
      dates.push(dateStr);
    }
  }
  return dates;
}

function randomPatient(): { firstName: string; lastName: string; dob: string; phone: string } {
  const firstNames = ['Mike', 'Jane', 'Alex', 'Sam', 'Jordan', 'Taylor', 'Morgan', 'Casey'];
  const lastNames = ['Smith', 'John', 'Lee', 'Brown', 'Davis', 'Wilson', 'Clark', 'Lewis'];
  const first = firstNames[Math.floor(Math.random() * firstNames.length)];
  const last = lastNames[Math.floor(Math.random() * lastNames.length)];
  const year = 1970 + Math.floor(Math.random() * 31);
  const month = String(1 + Math.floor(Math.random() * 12)).padStart(2, '0');
  const day = String(1 + Math.floor(Math.random() * 28)).padStart(2, '0');
  const phone =
    String(6 + Math.floor(Math.random() * 4)) +
    Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)).join('');
  return { firstName: first, lastName: last, dob: `${year}-${month}-${day}`, phone };
}

async function selectDateWithAvailableSlot(page: Page, _startOffsetDays: number): Promise<boolean> {
  const dateInput = page.getByRole('textbox', { name: /select date/i });
  const timeSlotCombobox = page.getByRole('combobox', { name: /select time slot/i });
  const maxTries = 20;
  const randomDates = getRandomWeekdayDates(maxTries, 1, 45);

  for (let i = 0; i < maxTries; i++) {
    const dateStr = randomDates[i];
    await dateInput.click();
    await dateInput.fill('');
    await page.waitForTimeout(200);
    await dateInput.fill(dateStr);
    await page.waitForTimeout(800);

    let slotFound = await checkSlotsAndSelectFirst(page, timeSlotCombobox);
    if (slotFound) return true;

    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    const calendarPicked = await openCalendarAndPickAnotherDate(page, dateInput);
    if (calendarPicked) {
      await page.waitForTimeout(800);
      slotFound = await checkSlotsAndSelectFirst(page, timeSlotCombobox);
      if (slotFound) return true;
      await page.keyboard.press('Escape');
    }
  }
  return false;
}

async function checkSlotsAndSelectFirst(
  page: Page,
  timeSlotCombobox: ReturnType<Page['getByRole']>,
): Promise<boolean> {
  await timeSlotCombobox.click();
  await page.waitForTimeout(500);
  const options = page.getByRole('option');
  const count = await options.count();
  if (count === 0) return false;
  const firstText = (await options.first().textContent())?.trim() ?? '';
  if (/no (available )?slot|no slot|unavailable/i.test(firstText)) return false;
  await options.first().click();
  return true;
}

async function openCalendarAndPickAnotherDate(
  page: Page,
  dateInput: ReturnType<Page['getByRole']>,
): Promise<boolean> {
  await page.waitForTimeout(300);
  await dateInput.click();
  await page.waitForTimeout(400);
  const nextMonth = page.getByRole('button', { name: /next month|>|forward/i }).first();
  if ((await nextMonth.count()) > 0 && (await nextMonth.isVisible())) {
    await nextMonth.click();
    await page.waitForTimeout(300);
  }
  const anyDay = page.getByRole('button', { name: /^\d{1,2}$/ }).first();
  if ((await anyDay.count()) > 0 && (await anyDay.isVisible())) {
    await anyDay.click();
    await page.waitForTimeout(400);
    return true;
  }
  await page.keyboard.press('Escape');
  return false;
}

// ==================== NEGATIVE TESTS ====================
test.describe('Negative: Login failures and unauthorized access', () => {
  test.skip(!hasCredentials, 'Set IMS_ADMIN_EMAIL and IMS_ADMIN_PASSWORD in .env');

  test.beforeEach(async ({ page }) => {
    await gotoLogin(page);
  });

  test('rejects login when password is invalid', async ({ page }) => {
    const { email } = getCredentials();
    await submitLogin(page, email, 'wrong-password-123');
    await expectLoginFailure(page);
  });

  test('rejects login when email is unknown', async ({ page }) => {
    const { password } = getCredentials();
    await submitLogin(page, `unknown-${Date.now()}@example.com`, password);
    await expectLoginFailure(page);
  });

  test('redirects to login when accessing services without auth', async ({ page }) => {
    await page.goto(`${imsBaseUrl.replace(/\/$/, '')}/services/services`);
    await expect(page).toHaveURL(/\/login/i);
    await expect(page.getByRole('button', { name: /login/i })).toBeVisible();
  });

  test.afterEach(async ({ context }) => {
    await context.clearCookies();
  });
});

// ==================== NEGATIVE: Form validations ====================
test.describe('Negative: Form validations', () => {
  test.skip(!hasCredentials, 'Set IMS_ADMIN_EMAIL and IMS_ADMIN_PASSWORD in .env');

  test('login: empty email shows error or stays on login', async ({ page }) => {
    await gotoLogin(page);
    await page.getByRole('textbox', { name: /password/i }).fill(getCredentials().password);
    await page.getByRole('button', { name: /login/i }).click();
    await page.waitForTimeout(1500);
    await expect(page.getByRole('button', { name: /login/i })).toBeVisible();
  });

  test('login: empty password shows error or stays on login', async ({ page }) => {
    await gotoLogin(page);
    await page.getByRole('textbox', { name: /email/i }).fill(getCredentials().email);
    await page.getByRole('button', { name: /login/i }).click();
    await page.waitForTimeout(1500);
    const stillOnLogin =
      (await page.getByRole('button', { name: /login/i }).isVisible()) ||
      (await page.getByRole('textbox', { name: /password/i }).isVisible());
    expect(stillOnLogin).toBe(true);
  });

  test('login: invalid email format shows error or stays on login', async ({ page }) => {
    await gotoLogin(page);
    await page.getByRole('textbox', { name: /email/i }).fill('not-an-email');
    await page.getByRole('textbox', { name: /password/i }).fill('somepassword');
    await page.getByRole('button', { name: /login/i }).click();
    await page.waitForTimeout(2000);
    const onLogin =
      (await page.getByRole('button', { name: /login/i }).count()) > 0 &&
      (await page.getByRole('button', { name: /login/i }).first().isVisible());
    const hasError =
      (await page.getByText(/invalid|required|email|error/i).count()) > 0 &&
      (await page.getByText(/invalid|required|email|error/i).first().isVisible());
    expect(onLogin || hasError).toBe(true);
  });

  test('login: empty email and password stays on login', async ({ page }) => {
    await gotoLogin(page);
    await page.getByRole('button', { name: /login/i }).click();
    await page.waitForTimeout(1000);
    await expect(page.getByRole('button', { name: /login/i })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /email/i })).toBeVisible();
  });

  test.afterEach(async ({ context }) => {
    await context.clearCookies();
  });
});

// ==================== HAPPY PATH: Full flow ====================
test.describe('Happy path: Login → all scenarios → Logout', () => {
  test.setTimeout(120_000);

  test.beforeEach(async ({ page }) => {
    if (!hasCredentials) {
      test.skip();
      return;
    }
    await gotoLogin(page);
    await submitLogin(page, getCredentials().email, getCredentials().password);
    await expectLoginSuccess(page);
  });

  test('login, Health Calendar (patients + schedule + reschedule + cancel + all pages), Logs, Insurance, AR, Invoice, Patients, logout', async ({
    page,
  }) => {
    await goToHealthCalendar(page);
    await page.getByRole('link', { name: /patients/i }).click();

    const patientSearch = page.getByRole('textbox', { name: /search by name|phone/i });
    await patientSearch.click();
    await patientSearch.clear();
    await patientSearch.fill('');
    await page.getByRole('button', { name: /add patient/i }).click();
    await page.waitForTimeout(500);

    // Add patient form validation (same session, no extra login)
    await page.getByRole('textbox', { name: /last name/i }).fill('Test');
    await page.locator('form').getByRole('button', { name: /add patient/i }).click();
    await page.waitForTimeout(800);
    await expect(page.getByRole('textbox', { name: /first name/i }).first()).toBeVisible();
    await page.getByRole('textbox', { name: /first name/i }).first().fill('Test');
    await page.getByRole('textbox', { name: /last name/i }).fill('User');
    await page.locator('input[type="date"]').fill('1990-01-15');
    await page.getByRole('textbox', { name: /XXXXXXXXXX|\d+/ }).fill('abcdefghij');
    await page.locator('form').getByRole('button', { name: /add patient/i }).click();
    await page.waitForTimeout(800);
    await expect(page.getByRole('textbox', { name: /XXXXXXXXXX|\d+/ }).first()).toBeVisible();

    const patient = randomPatient();
    await page.getByRole('textbox', { name: /first name/i }).first().fill(patient.firstName);
    await demoDelay(page);
    await page.getByRole('textbox', { name: /last name/i }).fill(patient.lastName);
    await demoDelay(page);
    await page.locator('input[type="date"]').fill(patient.dob);
    await page.getByRole('textbox', { name: /XXXXXXXXXX|\d+/ }).fill(patient.phone);
    await demoDelay(page);
    await page.locator('form').getByRole('button', { name: /add patient/i }).click();
    await demoDelay(page);

    await patientSearch.click();
    await patientSearch.fill(patient.firstName.toLowerCase());
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: /view profile/i }).first().click();

    await page.getByRole('button', { name: /schedule appointment/i }).click();
    const scheduleOk = await selectDateWithAvailableSlot(page, 1);
    expect(scheduleOk, 'Find date with slot for schedule').toBe(true);
    await page.getByRole('button', { name: /^schedule$/i }).click();

    await page.getByRole('button', { name: /reschedule/i }).first().click();
    const rescheduleOk = await selectDateWithAvailableSlot(page, 3);
    expect(rescheduleOk, 'Find date with slot for reschedule').toBe(true);
    await page.getByRole('button', { name: /reschedule/i }).first().click();

    await page.waitForTimeout(500);
    await page.getByRole('button', { name: /^cancel$/i }).first().click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /confirm cancel/i }).first().click();
    await page.getByRole('button', { name: /back to patients/i }).click();

    await page.getByRole('link', { name: /appointments/i }).click();
    await page.waitForLoadState('networkidle');
    const dayButton = page.getByRole('button', { name: /^\d{1,2}$/ }).first();
    if ((await dayButton.count()) > 0) await dayButton.click();

    await page.getByRole('link', { name: /front desk/i }).click();
    const frontDeskSearch = page.getByRole('textbox', { name: /search by name|phone/i });
    await frontDeskSearch.click();
    await frontDeskSearch.fill('test');
    await frontDeskSearch.press('Enter');
    await page.waitForLoadState('networkidle');
    await frontDeskSearch.fill('');
    await page.waitForLoadState('networkidle');
    const firstCard = page.getByRole('button', { name: /\(\d{3}\)\s*\d{3}-\d{4}/ }).first();
    if ((await firstCard.count()) > 0) await firstCard.click();

    await page.getByRole('link', { name: /refill requests/i }).click();

    await page.getByRole('link', { name: /reminder preferences/i }).click();
    const reminderSwitch = page.getByRole('switch').first();
    await reminderSwitch.click();
    await page.getByRole('button', { name: /disable/i }).click();
    await reminderSwitch.click();
    await page.getByRole('button', { name: /enable/i }).click();

    await page.getByRole('link', { name: /clinic availability/i }).click();
    await page.getByRole('button', { name: /mark as closed/i }).nth(4).click();
    await page.getByRole('button', { name: /save working hours/i }).click();
    await expect(page.getByText(/clinic working hours saved/i)).toBeVisible();
    await page.getByRole('button', { name: /mark as open/i }).first().click();
    await page.getByRole('button', { name: /save working hours/i }).click();
    await expect(page.getByText(/clinic working hours saved/i)).toBeVisible();
    await page.getByRole('tab', { name: /off days/i }).click();
    await page.getByRole('tab', { name: /public holidays/i }).click();
    await page.getByRole('button', { name: /sync holidays/i }).click();
    await expect(page.getByText(/holidays.*synced|synced.*holidays/i).first()).toBeVisible();

    await page.getByRole('link', { name: /calendar integrations/i }).click();

    await page.getByRole('link', { name: /logs/i }).click();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000); // wait for Logs list to load
    for (const label of ['Scheduled', 'Rescheduled', 'Cancelled', 'Failed', 'Total']) {
      const chip = page.locator('div').filter({ hasText: new RegExp(label, 'i') }).first();
      if ((await chip.count()) > 0 && (await chip.isVisible())) {
        await chip.click();
        await page.waitForTimeout(500); // wait for list to update
      }
    }
    const viewConvBtn = page.getByRole('button', { name: /view conversation/i }).or(
      page.getByRole('link', { name: /view conversation/i })
    );
    await viewConvBtn.first().waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {});
    const viewConvCount = await viewConvBtn.count();
    for (let i = 0; i < Math.min(viewConvCount, 3); i++) {
      const btn = viewConvBtn.nth(i);
      if (await btn.isVisible()) {
        await btn.click();
        await page.waitForTimeout(1500); // wait for conversation modal to open
        await page.getByRole('button', { name: /close/i }).first().click();
        await page.waitForTimeout(500);
      }
    }

    await page.getByRole('link', { name: /insurance chat/i }).click();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000); // wait for Insurance Chat UI to load
    const startChatBtn = page.getByRole('button', { name: /start chat/i });
    if ((await startChatBtn.count()) > 0 && (await startChatBtn.isVisible())) {
      await startChatBtn.first().click();
      await page.waitForTimeout(2000); // wait for chat to open
      const msgInput = page.getByRole('textbox', { name: /type your message/i });
      if ((await msgInput.count()) > 0) {
        await msgInput.first().fill('hi');
        await page.getByRole('button', { name: /send/i }).first().click();
        await page.waitForTimeout(3000); // wait for bot response
      }
    }

    await page.getByRole('button', { name: /account receivables/i }).first().click();
    await page.waitForLoadState('networkidle');
    await demoDelay(page);
    await page.getByRole('link', { name: /ar operations/i }).click();
    await page.waitForLoadState('networkidle');
    const arSearch = page.getByRole('textbox', { name: /patient name or phone/i });
    if ((await arSearch.count()) > 0) {
      await arSearch.first().fill('kal');
      await page.waitForTimeout(500);
      const patientRow = page.getByText(/Mike John/i).first();
      if ((await patientRow.count()) > 0 && (await patientRow.isVisible())) {
        await patientRow.click();
        await page.waitForTimeout(300);
        await page.getByRole('button', { name: /close/i }).first().click();
      }
      await arSearch.first().click();
      await arSearch.first().fill('');
    }
    const moreActions = page.getByRole('button', { name: /more actions/i }).first();
    if ((await moreActions.count()) > 0 && (await moreActions.isVisible())) {
      await moreActions.click();
      await page.getByRole('menuitem', { name: /sms/i }).click();
      await page.waitForTimeout(300);
      const sendSmsBtn = page.getByRole('button', { name: /send sms/i });
      if ((await sendSmsBtn.count()) > 0) await sendSmsBtn.first().click();
    }

    await page.getByRole('link', { name: /invoice list/i }).click();
    await page.waitForLoadState('networkidle');
    const viewBtn = page.getByRole('button', { name: /view/i }).first();
    if ((await viewBtn.count()) > 0 && (await viewBtn.isVisible())) {
      await viewBtn.click();
      await page.waitForTimeout(300);
      await page.getByRole('button', { name: /back to uploads/i }).first().click();
    }

    await page.getByRole('link', { name: /patients/i }).click();
    await page.waitForLoadState('networkidle');
    const binBtn = page.getByRole('button', { name: /bin/i });
    if ((await binBtn.count()) > 0 && (await binBtn.isVisible())) {
      await binBtn.first().click();
      await page.waitForTimeout(300);
    }
    const showActiveBtn = page.getByRole('button', { name: /show active/i });
    if ((await showActiveBtn.count()) > 0 && (await showActiveBtn.isVisible())) {
      await showActiveBtn.first().click();
    }

    await page.waitForLoadState('networkidle');
    await demoDelay(page);
    const userMenu = page.getByRole('button', { name: /clinic_admin|profile|user/i }).first();
    await userMenu.waitFor({ state: 'visible', timeout: 15_000 });
    await userMenu.click();
    await page.getByRole('menuitem', { name: /logout/i }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('button', { name: /login/i })).toBeVisible();
  });
});
