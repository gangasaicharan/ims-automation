import 'dotenv/config';
import { test, expect } from '@playwright/test';
import {
  gotoLogin,
  submitLogin,
  expectLoginSuccess,
  goToHealthCalendar,
  getCredentials,
  hasCredentials,
} from './support/login-helpers';

// Cap at 500ms so test stays under timeout; use env for demo viewing (e.g. 1500) when running with higher timeout
const demoDelayMs = Math.min(500, Number(process.env.IMS_DEMO_DELAY_MS ?? 0));

async function demoDelay(page: { waitForTimeout: (ms: number) => Promise<void> }): Promise<void> {
  if (demoDelayMs > 0) await page.waitForTimeout(demoDelayMs);
}

function randomPatient(): { firstName: string; lastName: string; dob: string; phone: string } {
  const firstNames = ['Mike', 'Jane', 'Alex', 'Sam', 'Jordan', 'Taylor', 'Morgan', 'Casey'];
  const lastNames = ['Smith', 'John', 'Lee', 'Brown', 'Davis', 'Wilson', 'Clark', 'Lewis'];
  const first = firstNames[Math.floor(Math.random() * firstNames.length)];
  const last = lastNames[Math.floor(Math.random() * lastNames.length)];
  const year = 1970 + Math.floor(Math.random() * 31);
  const month = String(1 + Math.floor(Math.random() * 12)).padStart(2, '0');
  const day = String(1 + Math.floor(Math.random() * 28)).padStart(2, '0');
  const phone = String(6 + Math.floor(Math.random() * 4)) + Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)).join('');
  return { firstName: first, lastName: last, dob: `${year}-${month}-${day}`, phone };
}

test.describe('Health Calendar – full flow', () => {
  test.setTimeout(60_000); // long flow: login + many pages

  test.beforeEach(async ({ page }) => {
    if (!hasCredentials) {
      test.skip();
      return;
    }
    await gotoLogin(page);
    await submitLogin(page, getCredentials().email, getCredentials().password);
    await expectLoginSuccess(page);
  });

  test('navigate Health Calendar pages with dynamic search, dates and time slots', async ({
    page,
  }) => {
    // --- Health Calendar → Patients (use services page if available, else already on a home) ---
    await goToHealthCalendar(page);
    await page.getByRole('link', { name: /patients/i }).click();

    // Search: flexible placeholder (UI may show "Search by name, phone number" or similar)
    const patientSearch = page.getByRole('textbox', {
      name: /search by name|phone/i,
    });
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

    // Search for the patient (dynamic: any search result layout)
    await patientSearch.click();
    await patientSearch.fill(patient.firstName.toLowerCase());
    await page.waitForLoadState('networkidle');

    // View first matching profile (don't assume exact button index)
    await page.getByRole('button', { name: /view profile/i }).first().click();

    // --- Schedule appointment: dynamic date and time slot ---
    await page.getByRole('button', { name: /schedule appointment/i }).click();

    const scheduleDate = getNextWeekdayDate();
    const dateInput = page.getByRole('textbox', { name: /select date/i });
    await dateInput.fill(scheduleDate);

    // Time slot: pick first available option (we don't know which slots exist)
    const timeSlotCombobox = page.getByRole('combobox', { name: /select time slot/i });
    await timeSlotCombobox.click();
    await page.waitForTimeout(300); // allow dropdown to open
    const firstTimeOption = page.getByRole('option').first();
    await expect(firstTimeOption).toBeVisible();
    await firstTimeOption.click();

    await page.getByRole('button', { name: /^schedule$/i }).click();

    // --- Reschedule: again dynamic date and time ---
    await page.getByRole('button', { name: /reschedule/i }).click();
    const rescheduleDate = getNextWeekdayDate(2); // different day
    await page.getByRole('textbox', { name: /select date/i }).fill(rescheduleDate);
    await timeSlotCombobox.click();
    await page.waitForTimeout(300);
    await page.getByRole('option').first().click();
    await page.getByRole('button', { name: /reschedule/i }).click();

    // --- Cancel appointment ---
    await page.getByRole('button', { name: /^cancel$/i }).click();
    await page.getByRole('button', { name: /confirm cancel/i }).click();
    await page.getByRole('button', { name: /back to patients/i }).click();

    // --- Appointments calendar (dynamic: any month/day) ---
    await page.getByRole('link', { name: /appointments/i }).click();
    await page.waitForLoadState('networkidle');
    // Click any visible day button in the calendar (first available)
    const dayButton = page.getByRole('button', { name: /^\d{1,2}$/ }).first();
    if ((await dayButton.count()) > 0) {
      await dayButton.click();
    }

    // --- Front Desk: dynamic search and first result ---
    await page.getByRole('link', { name: /front desk/i }).click();
    const frontDeskSearch = page.getByRole('textbox', {
      name: /search by name|phone/i,
    });
    await frontDeskSearch.click();
    await frontDeskSearch.fill('test');
    await frontDeskSearch.press('Enter');
    await page.waitForLoadState('networkidle');
    await frontDeskSearch.fill('');
    await page.waitForLoadState('networkidle');
    // Click first clinic/patient card (text varies: "Test Clinic...", "John Fmith...", etc.)
    const firstCard = page.getByRole('button', { name: /\(\d{3}\)\s*\d{3}-\d{4}/ }).first();
    if ((await firstCard.count()) > 0) {
      await firstCard.click();
    }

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

    // --- Logs (dynamic: filter labels may have counts like "Scheduled178" or "Scheduled") ---
    await page.getByRole('link', { name: /logs/i }).click();
    await page.waitForLoadState('networkidle');
    // Click filter chips by partial text (e.g. "Scheduled", "Rescheduled", "Cancelled")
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

/** Returns a date string YYYY-MM-DD for a weekday in the future (default +7 days). */
function getNextWeekdayDate(daysAhead = 7): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const day = d.getDay();
  if (day === 0) d.setDate(d.getDate() + 1); // Sunday -> Monday
  if (day === 6) d.setDate(d.getDate() + 2); // Saturday -> Monday
  return d.toISOString().slice(0, 10);
}
