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

/** Return an array of random weekday date strings (YYYY-MM-DD) in the next 2–60 days, so we try different dates. */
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

/**
 * Try multiple random dates until the time-slot dropdown has at least one real option
 * (not "No slots" / empty). Uses random weekdays so we don't keep checking the same date.
 */
async function selectDateWithAvailableSlot(
  page: Page,
  _startOffsetDays: number,
): Promise<boolean> {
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
    await page.waitForTimeout(800); // let UI/API refresh slots for this date

    let slotFound = await checkSlotsAndSelectFirst(page, timeSlotCombobox);
    if (slotFound) return true;

    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    // Optionally open calendar and pick a different date for next iteration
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

/** Open time-slot dropdown; if a real slot exists, click first and return true. */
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

/**
 * When no slots: open calendar (click date field), go to next month if available, pick a day.
 */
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

test.describe('Health Calendar – full flow with date/slot retry', () => {
  test.setTimeout(120_000); // login + health calendar + logs + insurance + AR + logout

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
    await page.getByRole('button', { name: /reschedule/i }).first().click();
    const rescheduleOk = await selectDateWithAvailableSlot(page, 3);
    expect(rescheduleOk, 'Should find a date with available slot for reschedule').toBe(true);
    await page.getByRole('button', { name: /reschedule/i }).first().click();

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
    await expect(page.getByText(/holidays.*synced|synced.*holidays/i).first()).toBeVisible();

    // --- Calendar Integrations ---
    await page.getByRole('link', { name: /calendar integrations/i }).click();

    // --- Logs (Health Calendar): filter chips, view conversations, close ---
    await page.getByRole('link', { name: /logs/i }).click();
    await page.waitForLoadState('networkidle');
    for (const label of ['Scheduled', 'Rescheduled', 'Cancelled', 'Failed', 'Total']) {
      const chip = page.locator('div').filter({ hasText: new RegExp(label, 'i') }).first();
      if ((await chip.count()) > 0 && (await chip.isVisible())) {
        await chip.click();
        await page.waitForTimeout(200);
      }
    }
    const viewConvBtn = page.getByRole('button', { name: /view conversation/i });
    const viewConvCount = await viewConvBtn.count();
    for (let i = 0; i < Math.min(viewConvCount, 3); i++) {
      await viewConvBtn.nth(i).click();
      await page.waitForTimeout(300);
      await page.getByRole('button', { name: /close/i }).first().click();
      await page.waitForTimeout(200);
    }

    // --- Insurance Chat ---
    await page.getByRole('link', { name: /insurance chat/i }).click();
    await page.waitForLoadState('networkidle');
    const startChatBtn = page.getByRole('button', { name: /start chat/i });
    if ((await startChatBtn.count()) > 0 && (await startChatBtn.isVisible())) {
      await startChatBtn.first().click();
      await page.waitForTimeout(500);
      const msgInput = page.getByRole('textbox', { name: /type your message/i });
      if ((await msgInput.count()) > 0) {
        await msgInput.first().fill('hi');
        await page.getByRole('button', { name: /send/i }).first().click();
        await page.waitForTimeout(500);
      }
    }

    // --- Account Receivables: AR Operations ---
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

    // --- Invoice List ---
    await page.getByRole('link', { name: /invoice list/i }).click();
    await page.waitForLoadState('networkidle');
    const viewBtn = page.getByRole('button', { name: /view/i }).first();
    if ((await viewBtn.count()) > 0 && (await viewBtn.isVisible())) {
      await viewBtn.click();
      await page.waitForTimeout(300);
      await page.getByRole('button', { name: /back to uploads/i }).first().click();
    }

    // --- AR Patients: Bin, Show Active ---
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

    // --- Logout ---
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
