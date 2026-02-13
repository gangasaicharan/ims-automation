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

const demoDelayMs = Math.min(500, Number(process.env.IMS_DEMO_DELAY_MS ?? 0));

async function demoDelay(page: { waitForTimeout: (ms: number) => Promise<void> }): Promise<void> {
  if (demoDelayMs > 0) await page.waitForTimeout(demoDelayMs);
}

test.describe('Logs, Insurance Chat, AR, Invoice, Patients – full refactor', () => {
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

  test('Health Calendar → Logs, Insurance Chat, AR Operations, Invoice List, AR Patients, Logout', async ({
    page,
  }) => {
    await goToHealthCalendar(page);

    // --- Logs: filter chips, view conversations, close ---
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
      const patientRow = page.getByText(/kalyan jeeva/i).first();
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
    const viewBtn = page.getByRole('button', { name: /^view$/i }).first();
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
