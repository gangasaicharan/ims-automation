import 'dotenv/config';
import { test, expect, type Page } from '@playwright/test';
import {
  gotoLogin,
  submitLogin,
  expectLoginSuccess,
  goToHealthCalendar,
  getCredentials,
  hasCredentials,
} from './support/login-helpers';

const demoDelayMs = Math.min(500, Number(process.env.IMS_DEMO_DELAY_MS ?? 0));

async function demoDelay(page: { waitForTimeout: (ms: number) => Promise<void> }): Promise<void> {
  if (demoDelayMs > 0) await page.waitForTimeout(demoDelayMs);
}

function getNextWeekdayDate(daysAhead = 7): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const day = d.getDay();
  if (day === 0) d.setDate(d.getDate() + 1);
  if (day === 6) d.setDate(d.getDate() + 2);
  return d.toISOString().slice(0, 10);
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

/**
 * Try multiple dates until the time-slot dropdown has at least one real option
 * (not "No slots" / empty). Fills date, opens dropdown, selects first slot if available.
 */
async function selectDateWithAvailableSlot(
  page: Page,
  startOffsetDays: number,
): Promise<boolean> {
  const dateInput = page.getByRole('textbox', { name: /select date/i });
  const timeSlotCombobox = page.getByRole('combobox', { name: /select time slot/i });
  const maxTries = 14;

  for (let offset = startOffsetDays; offset < startOffsetDays + maxTries; offset++) {
    const dateStr = getNextWeekdayDate(offset);
    await dateInput.fill(dateStr);
    await page.waitForTimeout(400);
    await timeSlotCombobox.click();
    await page.waitForTimeout(500);

    const options = page.getByRole('option');
    const count = await options.count();
    if (count === 0) {
      await page.keyboard.press('Escape');
      continue;
    }

    const firstText = (await options.first().textContent())?.trim() ?? '';
    if (/no (available )?slot|no slot|unavailable/i.test(firstText)) {
      await page.keyboard.press('Escape');
      continue;
    }

    await options.first().click();
    return true;
  }
  return false;
}

test.describe('Health Calendar – full flow with date/slot retry', () => {
  test.setTimeout(90_000);

  test.beforeEach(async ({ page }) => {
    if (!hasCredentials) {
      test.skip();
      return;
    }
    await gotoLogin(page);
    await submitLogin(page, getCredentials().email, getCredentials().password);
    await expectLoginSuccess(page);
  });

  test('login, add patient, schedule/reschedule with date retry when no slots, then all page loads', async ({
    page,
  }) => {
    await goToHealthCalendar(page);
    await page.getByRole('link', { name: /patients/i }).click();

    const patientSearch = page.getByRole('textbox', { name: /search by name|phone/i });
    await patientSearch.click();
    await patientSearch.clear();
    await patientSearch.fill('');
    await page.getByRole('button', { name: /add patient/i }).click();

    const patient = randomPatient();
    await page.getByRole('textbox', { name: /first name/i }).fill(patient.firstName);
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

    // --- Schedule: try dates until we get available slots ---
    await page.getByRole('button', { name: /schedule appointment/i }).click();
    const scheduleOk = await selectDateWithAvailableSlot(page, 1);
    expect(scheduleOk, 'Should find a date with available slot for schedule').toBe(true);
    await page.getByRole('button', { name: /^schedule$/i }).click();

    // --- Reschedule: try dates (start from different offset) until we get slots ---
    await page.getByRole('button', { name: /reschedule/i }).click();
    const rescheduleOk = await selectDateWithAvailableSlot(page, 3);
    expect(rescheduleOk, 'Should find a date with available slot for reschedule').toBe(true);
    await page.getByRole('button', { name: /reschedule/i }).click();

    await page.getByRole('button', { name: /^cancel$/i }).click();
    await page.getByRole('button', { name: /confirm cancel/i }).click();
    await page.getByRole('button', { name: /back to patients/i }).click();

    // --- Appointments ---
    await page.getByRole('link', { name: /appointments/i }).click();
    await page.waitForLoadState('networkidle');
    const dayButton = page.getByRole('button', { name: /^\d{1,2}$/ }).first();
    if ((await dayButton.count()) > 0) await dayButton.click();

    // --- Front Desk ---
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

    // --- Refill Requests ---
    await page.getByRole('link', { name: /refill requests/i }).click();

    // --- Reminder Preferences ---
    await page.getByRole('link', { name: /reminder preferences/i }).click();
    const reminderSwitch = page.getByRole('switch').first();
    await reminderSwitch.click();
    await page.getByRole('button', { name: /disable/i }).click();
    await reminderSwitch.click();
    await page.getByRole('button', { name: /enable/i }).click();

    // --- Clinic Availability ---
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
    await expect(page.getByText(/holidays.*synced|synced.*holidays/i)).toBeVisible();

    // --- Calendar Integrations ---
    await page.getByRole('link', { name: /calendar integrations/i }).click();

    // --- Logs ---
    await page.getByRole('link', { name: /logs/i }).click();
    await page.waitForLoadState('networkidle');
    for (const label of ['Scheduled', 'Rescheduled', 'Cancelled', 'Failed', 'Total']) {
      const chip = page.locator('div').filter({ hasText: new RegExp(label, 'i') }).first();
      if ((await chip.count()) > 0 && (await chip.isVisible())) {
        await chip.click();
        await page.waitForTimeout(200);
      }
    }
    await page.getByRole('button', { name: /view conversation/i }).first().click();
    await page.getByRole('button', { name: /close/i }).click();
    const viewConvButtons = page.getByRole('button', { name: /view conversation/i });
    if ((await viewConvButtons.count()) > 1) {
      await viewConvButtons.nth(1).click();
      await page.getByRole('button', { name: /close/i }).click();
    }
  });
});
