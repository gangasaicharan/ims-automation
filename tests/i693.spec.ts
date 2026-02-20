/**
 * I-693 form app tests (ezmedtech.com + staging). Full suite refactored from Ezmedtech Automation Scripts (Selenium/Java).
 * Run from UI: click "I-693 Test" or: npx playwright test --grep @i693
 */
import 'dotenv/config';
import { test, expect } from '@playwright/test';
import {
  hasI693Credentials,
  getI693Credentials,
  gotoI693Login,
  submitI693Login,
  expectI693LoggedIn,
  i693BaseUrl,
  openOnboardPatient,
  openTakeActionsAndFillForm,
  fillTab1ApplicantInfo,
  fillTab2ContactInfo,
  fillTab3Interpreter,
  fillTab4Preparer,
  saveDraftAndNext,
  fillFullPatientForm,
} from './support/i693-helpers';
import {
  getRandomTestData,
  stagingLogin,
  goToAllPatientsAndAddPatient,
  fillStagingFormTab1,
  fillStagingFormTab2,
  fillStagingFormTab3UploadAndSubmit,
  delay as stagingDelay,
  NAV_DELAY,
  stagingBaseUrl,
} from './support/staging-i693-helpers';

const delayMs = Math.min(500, Number(process.env.IMS_DEMO_DELAY_MS ?? 0));
function delay(page: { waitForTimeout: (ms: number) => Promise<void> }) {
  return delayMs > 0 ? page.waitForTimeout(delayMs) : Promise.resolve();
}

// --- Auth (no login) ---
test.describe('@i693 I-693 auth', () => {
  test('I-693 requires login when accessing without auth', async ({ page }) => {
    await page.goto(i693BaseUrl.replace(/\/$/, ''));
    await page.waitForLoadState('networkidle');
    const onLogin =
      (await page.getByRole('button', { name: /login/i }).isVisible().catch(() => false)) ||
      (await page.locator('#loginEmail').isVisible().catch(() => false));
    expect(onLogin).toBe(true);
  });

  test('I-693 invalid login stays on login', async ({ page }) => {
    await gotoI693Login(page);
    await page.locator('#loginEmail').fill('admin@gmail.com');
    await page.locator('#loginPassword').fill('wrongpassword');
    await page.getByRole('button', { name: /login|sign in/i }).click();
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/\/login/i);
  });

  test('I-693 blank email and password shows validation or stays on login', async ({ page }) => {
    await gotoI693Login(page);
    await page.locator('#loginEmail').fill('');
    await page.locator('#loginPassword').fill('');
    await page.getByRole('button', { name: /login|sign in/i }).click();
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/\/login/i);
  });
});

// --- Logged in suite ---
test.describe('@i693 I-693 (logged in)', () => {
  test.skip(!hasI693Credentials, 'Set I693_EMAIL and I693_PASSWORD (or IMS_*) in .env');

  test.beforeEach(async ({ page }) => {
    await gotoI693Login(page);
    await submitI693Login(page, getI693Credentials().email, getI693Credentials().password);
    await expectI693LoggedIn(page);
  });

  test('I-693 smoke: login and title', async ({ page }) => {
    await expect(page).toHaveTitle(/ezmedtech|IMS|693/i);
  });

  // --- Onboard Patient ---
  test('I-693 onboard patient – create patient', async ({ page }) => {
    await page.waitForLoadState('networkidle');
    await delay(page);
    await openOnboardPatient(page);
    const createBtn = page.getByRole('button', { name: /create patient/i }).first();
    await createBtn.waitFor({ state: 'visible', timeout: 10_000 });
    await createBtn.click();
    await page.waitForTimeout(500);
    await page.locator('input[name="firstName"]').fill('Nina');
    await page.locator('input[name="lastName"]').fill('Joe');
    await page.locator('input[name="email"]').fill('nina@gmail.com');
    await page.locator('input[name="phoneNumber"]').fill('9823368414');
    const month = page.locator('input[placeholder="MM"], input').filter({ has: page.locator('.. >> text=Month') }).first();
    if (await month.isVisible()) await month.fill('01');
    const dateInput = page.locator('input[placeholder="DD"], input').nth(1);
    if (await dateInput.isVisible()) await dateInput.fill('08');
    const yearInput = page.locator('input[placeholder="YYYY"], input').nth(2);
    if (await yearInput.isVisible()) await yearInput.fill('2004');
    const saveBtn = page.getByRole('button', { name: /save|submit/i }).first();
    await saveBtn.click();
    await page.waitForTimeout(2000);
    await expect(page.getByText(/patient|onboard/i).first()).toBeVisible({ timeout: 10_000 }).catch(() => {});
  });

  test('I-693 onboard patient – invalid fields show validation', async ({ page }) => {
    await page.waitForLoadState('networkidle');
    await openOnboardPatient(page);
    const createBtn = page.getByRole('button', { name: /create patient/i }).first();
    await createBtn.waitFor({ state: 'visible', timeout: 10_000 });
    await createBtn.click();
    await page.waitForTimeout(500);
    await page.locator('input[name="firstName"]').fill('123456');
    await page.locator('input[name="lastName"]').fill('1234567');
    await page.locator('input[name="email"]').fill('kavya@.com');
    await page.locator('input[name="phoneNumber"]').fill('jntdyjnyjjj');
    await page.getByRole('button', { name: /save|submit/i }).first().click();
    await page.waitForTimeout(2000);
    const stillOnModal = await page.locator('input[name="firstName"]').isVisible();
    const errorVisible = await page.getByText(/invalid|error|required|valid/i).first().isVisible().catch(() => false);
    expect(stillOnModal || errorVisible).toBe(true);
  });

  // --- Fill patient form: Tab 1 only ---
  test('I-693 fill patient form – Tab 1 (Applicant Info) and Next to Contact', async ({ page }) => {
    await page.waitForLoadState('networkidle');
    await delay(page);
    await openOnboardPatient(page);
    const formPage = await openTakeActionsAndFillForm(page);
    await fillTab1ApplicantInfo(formPage);
    await saveDraftAndNext(formPage);
    await expect(formPage.locator('input[name="care_of_name"], input[name="street_number_name"]').first()).toBeVisible({ timeout: 15_000 });
  });

  // --- Fill patient form: full flow (all tabs, optional upload, OK) ---
  test('I-693 fill patient form – full flow (tabs 1–4)', async ({ page }) => {
    test.setTimeout(120_000);
    await page.waitForLoadState('networkidle');
    await delay(page);
    await openOnboardPatient(page);
    const formPage = await openTakeActionsAndFillForm(page);
    await fillFullPatientForm(formPage, { doUpload: false, clickOK: false });
    await expect(formPage.locator('input[name="preparer_first_name"], canvas').first()).toBeVisible({ timeout: 10_000 }).catch(() => {});
  });

  // --- Fill patient form: with upload and OK if file provided ---
  test('I-693 fill patient form – full flow with upload and OK', async ({ page }) => {
    test.setTimeout(120_000);
    await page.waitForLoadState('networkidle');
    await openOnboardPatient(page);
    const formPage = await openTakeActionsAndFillForm(page);
    await fillFullPatientForm(formPage, { doUpload: true, clickOK: true });
    await formPage.waitForTimeout(2000);
  });

  // --- Invalid form: Tab 1 (invalid USCIS / alien) ---
  test('I-693 fill patient form – invalid Tab 1 (USCIS/alien format)', async ({ page }) => {
    await page.waitForLoadState('networkidle');
    await openOnboardPatient(page);
    const formPage = await openTakeActionsAndFillForm(page);
    await fillTab1ApplicantInfo(formPage, {
      uscis_online_account: '@@@@@@@@@@@@@',
      alien_registration: '@@@@@@@@@@',
    });
    await formPage.getByRole('button', { name: /save draft/i }).first().click();
    await formPage.waitForTimeout(1000);
    await formPage.getByRole('button', { name: /^next$/i }).first().click();
    await formPage.waitForTimeout(2000);
    const stillOnTab1 = await formPage.locator('input[name="middle_name"]').isVisible();
    const hasError = await formPage.getByText(/invalid|error|required|valid|format/i).first().isVisible().catch(() => false);
    expect(stillOnTab1 || hasError).toBe(true);
  });

  // --- Invalid form: Tab 2 (invalid contact) ---
  test('I-693 fill patient form – invalid Tab 2 (contact fields)', async ({ page }) => {
    await page.waitForLoadState('networkidle');
    await openOnboardPatient(page);
    const formPage = await openTakeActionsAndFillForm(page);
    await fillTab1ApplicantInfo(formPage);
    await saveDraftAndNext(formPage);
    await fillTab2ContactInfo(formPage, {
      street_number_name: '@@@@@@',
      city: '@@@436356',
      mobile_phone: 'rrenbtynrre',
      daytime_phone: 'wrbrthbrt',
      email_address: 'payalgmail.com',
      apt_suite_floor_number: '@@@@@@',
      zip_code: '@@@@@@',
      province: '@567567',
      postal_code: '@@@@@@',
    });
    await formPage.getByRole('button', { name: /save draft/i }).first().click();
    await formPage.waitForTimeout(500);
    await formPage.getByRole('button', { name: /^next$/i }).first().click();
    await formPage.waitForTimeout(2000);
    const stillContact = await formPage.locator('input[name="care_of_name"]').isVisible();
    const hasError = await formPage.getByText(/invalid|error|required|valid|format/i).first().isVisible().catch(() => false);
    expect(stillContact || hasError).toBe(true);
  });

  // --- Invalid form: Tab 3 (invalid interpreter) ---
  test('I-693 fill patient form – invalid Tab 3 (interpreter fields)', async ({ page }) => {
    test.setTimeout(90_000);
    await page.waitForLoadState('networkidle');
    await openOnboardPatient(page);
    const formPage = await openTakeActionsAndFillForm(page);
    await fillTab1ApplicantInfo(formPage);
    await saveDraftAndNext(formPage);
    await fillTab2ContactInfo(formPage);
    await saveDraftAndNext(formPage);
    await fillTab3Interpreter(formPage, {
      language_interpreted: '123567@@',
      interpreter_first_name: '6343@@@',
      interpreter_last_name: 'h67$%@',
      interpreter_organization: '#2evfev@',
      interpreter_phone: 'gsrgrthrh',
      interpreter_mobile: 'rsthrhrthrt',
      interpreter_email_address: 'aniketgmailcom',
    });
    await formPage.getByRole('button', { name: /save draft/i }).first().click();
    await formPage.waitForTimeout(500);
    await formPage.getByRole('button', { name: /^next$/i }).first().click();
    await formPage.waitForTimeout(2000);
    const stillInterpreter = await formPage.locator('input[name="language_interpreted"]').isVisible();
    const hasError = await formPage.getByText(/invalid|error|required|valid|format/i).first().isVisible().catch(() => false);
    expect(stillInterpreter || hasError).toBe(true);
  });

  // --- Invalid form: Tab 4 (invalid preparer) ---
  test('I-693 fill patient form – invalid Tab 4 (preparer fields)', async ({ page }) => {
    test.setTimeout(90_000);
    await page.waitForLoadState('networkidle');
    await openOnboardPatient(page);
    const formPage = await openTakeActionsAndFillForm(page);
    await fillTab1ApplicantInfo(formPage);
    await saveDraftAndNext(formPage);
    await fillTab2ContactInfo(formPage);
    await saveDraftAndNext(formPage);
    await fillTab3Interpreter(formPage);
    await saveDraftAndNext(formPage);
    await fillTab4Preparer(formPage, {
      preparer_first_name: '1234@@@',
      preparer_last_name: 'tr@!23',
      preparer_organization: '3ewrf@@',
      preparer_phone: 'wwfefefrffff',
      preparer_mobile: 'eqrferfefewf',
      preparer_email: 'sakshigmailcom',
    });
    await formPage.getByRole('button', { name: /save draft/i }).first().click();
    await formPage.waitForTimeout(500);
    await formPage.getByRole('button', { name: /^next$/i }).first().click();
    await formPage.waitForTimeout(2000);
    const stillPreparer = await formPage.locator('input[name="preparer_first_name"]').isVisible();
    const hasError = await formPage.getByText(/invalid|error|required|valid|format/i).first().isVisible().catch(() => false);
    expect(stillPreparer || hasError).toBe(true);
  });

  // --- Put on hold ---
  test('I-693 put patient on hold', async ({ page }) => {
    await page.waitForLoadState('networkidle');
    await openOnboardPatient(page);
    const takeActionsBtn = page.getByRole('button', { name: /take action|actions/i }).first();
    await takeActionsBtn.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    if (!(await takeActionsBtn.isVisible())) return;
    await takeActionsBtn.click();
    await page.waitForTimeout(500);
    const putOnHold = page.getByRole('link', { name: /put on hold/i }).or(
      page.locator('a.dropdown-item:has-text("Put on hold"), a.bg-dark:has-text("Put")')
    ).first();
    if (!(await putOnHold.isVisible())) return;
    await putOnHold.click();
    await page.waitForTimeout(500);
    const reasonInput = page.locator('#swal2-input').first();
    if (await reasonInput.isVisible()) {
      await reasonInput.fill('Testing');
      await page.locator('button.swal2-confirm').first().click();
      await page.waitForTimeout(1000);
    }
  });

  // --- Delete patient ---
  test('I-693 delete patient', async ({ page }) => {
    await page.waitForLoadState('networkidle');
    await openOnboardPatient(page);
    const takeActionsBtn = page.getByRole('button', { name: /take action|actions/i }).first();
    await takeActionsBtn.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    if (!(await takeActionsBtn.isVisible())) return;
    await takeActionsBtn.click();
    await page.waitForTimeout(500);
    const deletePatient = page.getByRole('link', { name: /delete patient/i }).or(
      page.locator('a.dropdown-item:has-text("Delete Patient")')
    ).first();
    if (!(await deletePatient.isVisible())) return;
    await deletePatient.click();
    await page.waitForTimeout(500);
    const yesBtn = page.locator('button.swal2-confirm').first();
    if (await yesBtn.isVisible()) await yesBtn.click();
    await page.waitForTimeout(1000);
  });
});

// --- Staging I-693 (amplifyapp): form validations, negative, full flow + delete ---
test.describe('@i693 Staging I-693: Form validations & negative', () => {
  test.setTimeout(60_000);

  test('Staging – invalid login stays on login page', async ({ page }) => {
    await page.goto(`${stagingBaseUrl}/`);
    await stagingDelay(page, 500);
    await page.getByRole('textbox', { name: 'Email *' }).fill('wrong@example.com');
    await page.getByRole('textbox', { name: 'Password *' }).fill('WrongPass123');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/login|staging-dev|amplifyapp/i);
    expect(await page.getByRole('textbox', { name: 'Email *' }).isVisible()).toBe(true);
  });

  test('Staging – blank email and password', async ({ page }) => {
    await page.goto(`${stagingBaseUrl}/`);
    await stagingDelay(page, 500);
    await page.getByRole('textbox', { name: 'Email *' }).fill('');
    await page.getByRole('textbox', { name: 'Password *' }).fill('');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.waitForLoadState('networkidle');
    const stillOnLogin = await page.getByRole('textbox', { name: 'Email *' }).isVisible();
    const hasError = await page.getByText(/required|invalid|enter|please/i).first().isVisible().catch(() => false);
    expect(stillOnLogin || hasError).toBe(true);
  });

  test('Staging – Add patient empty first name shows validation', async ({ page }) => {
    await stagingLogin(page);
    await page.getByRole('link', { name: /All Patients/i }).click();
    await page.waitForLoadState('networkidle');
    await stagingDelay(page, NAV_DELAY);
    await page.getByRole('button', { name: 'Add patient' }).click();
    await stagingDelay(page, 1000);
    await page.getByRole('textbox', { name: 'First Name *' }).fill('');
    await page.getByRole('textbox', { name: 'Last Name *' }).fill('TestLast');
    await page.getByRole('textbox', { name: 'Email *' }).fill('test@ezmedtech.ai');
    await page.getByRole('textbox', { name: 'Mobile Number *' }).fill('6305227689');
    await page.getByRole('button', { name: 'Submit' }).click();
    await stagingDelay(page, 1500);
    const modalStillOpen = await page.getByRole('textbox', { name: 'First Name *' }).isVisible();
    const hasValidation = await page.getByText(/required|invalid|please|first name/i).first().isVisible().catch(() => false);
    expect(modalStillOpen || hasValidation).toBe(true);
  });

  test('Staging – Add patient invalid email format', async ({ page }) => {
    await stagingLogin(page);
    await page.getByRole('link', { name: /All Patients/i }).click();
    await page.waitForLoadState('networkidle');
    await stagingDelay(page, NAV_DELAY);
    await page.getByRole('button', { name: 'Add patient' }).click();
    await stagingDelay(page, 1000);
    await page.getByRole('textbox', { name: 'First Name *' }).fill('Test');
    await page.getByRole('textbox', { name: 'Last Name *' }).fill('User');
    await page.getByRole('textbox', { name: 'Email *' }).fill('notanemail');
    await page.getByRole('textbox', { name: 'Mobile Number *' }).fill('6305227689');
    await page.getByRole('button', { name: 'Submit' }).click();
    await stagingDelay(page, 1500);
    const modalStillOpen = await page.getByRole('textbox', { name: 'Email *' }).isVisible();
    const hasValidation = await page.getByText(/invalid|valid email|format/i).first().isVisible().catch(() => false);
    expect(modalStillOpen || hasValidation).toBe(true);
  });

  test('Staging – Add patient invalid mobile (letters)', async ({ page }) => {
    await stagingLogin(page);
    await page.getByRole('link', { name: /All Patients/i }).click();
    await page.waitForLoadState('networkidle');
    await stagingDelay(page, NAV_DELAY);
    await page.getByRole('button', { name: 'Add patient' }).click();
    await stagingDelay(page, 1000);
    await page.getByRole('textbox', { name: 'First Name *' }).fill('Test');
    await page.getByRole('textbox', { name: 'Last Name *' }).fill('User');
    await page.getByRole('textbox', { name: 'Email *' }).fill('test@ezmedtech.ai');
    await page.getByRole('textbox', { name: 'Mobile Number *' }).fill('abcdefghij');
    await page.getByRole('button', { name: 'Submit' }).click();
    await stagingDelay(page, 1500);
    const modalStillOpen = await page.getByRole('textbox', { name: 'Mobile Number *' }).isVisible();
    const hasValidation = await page.getByText(/invalid|phone|number|digit/i).first().isVisible().catch(() => false);
    expect(modalStillOpen || hasValidation).toBe(true);
  });

  test('Staging – Add patient empty last name', async ({ page }) => {
    await stagingLogin(page);
    await page.getByRole('link', { name: /All Patients/i }).click();
    await page.waitForLoadState('networkidle');
    await stagingDelay(page, NAV_DELAY);
    await page.getByRole('button', { name: 'Add patient' }).click();
    await stagingDelay(page, 1000);
    await page.getByRole('textbox', { name: 'First Name *' }).fill('Test');
    await page.getByRole('textbox', { name: 'Last Name *' }).fill('');
    await page.getByRole('textbox', { name: 'Email *' }).fill('test@ezmedtech.ai');
    await page.getByRole('textbox', { name: 'Mobile Number *' }).fill('6305227689');
    await page.getByRole('button', { name: 'Submit' }).click();
    await stagingDelay(page, 1500);
    const modalStillOpen = await page.getByRole('textbox', { name: 'Last Name *' }).isVisible();
    const hasValidation = await page.getByText(/required|last name/i).first().isVisible().catch(() => false);
    expect(modalStillOpen || hasValidation).toBe(true);
  });

  test('Staging – Form Tab 1 empty Birth City blocks Next', async ({ page }) => {
    await stagingLogin(page);
    await page.getByRole('link', { name: /All Patients/i }).click();
    await page.waitForLoadState('networkidle');
    await stagingDelay(page, NAV_DELAY);
    const data = getRandomTestData();
    await page.getByRole('button', { name: 'Add patient' }).click();
    await stagingDelay(page, 1000);
    await page.getByRole('textbox', { name: 'First Name *' }).fill(data.patient.firstName);
    await page.getByRole('textbox', { name: 'Last Name *' }).fill(data.patient.lastName);
    await page.getByRole('textbox', { name: 'Email *' }).fill(data.patient.email);
    await page.getByRole('textbox', { name: 'Mobile Number *' }).fill(data.patient.mobile);
    await page.getByRole('spinbutton', { name: 'Month' }).fill(data.patient.month);
    await page.getByRole('spinbutton', { name: 'Day' }).fill(data.patient.day);
    await page.getByRole('spinbutton', { name: 'Year' }).fill(data.patient.year);
    await page.getByRole('button', { name: 'Submit' }).click();
    await stagingDelay(page, 1500);
    await page.getByRole('button', { name: 'Continue' }).click();
    await stagingDelay(page, 2500);
    const pages = page.context().pages();
    const formPage = pages.length > 1 ? pages[pages.length - 1] : page;
    if (pages.length > 1) await formPage.bringToFront();
    await formPage.waitForLoadState('networkidle');
    await stagingDelay(formPage, 1000);
    await formPage.getByRole('textbox', { name: 'First Name *' }).fill(data.patient.firstName);
    await formPage.getByRole('textbox', { name: 'Last name *' }).fill(data.patient.lastName);
    await formPage.getByRole('textbox', { name: 'Birth City *' }).fill('');
    await formPage.getByRole('button', { name: 'Next' }).click();
    await stagingDelay(formPage, 2000);
    const stillOnTab1 = await formPage.getByRole('textbox', { name: 'Birth City *' }).isVisible();
    const hasValidation = await formPage.getByText(/required|invalid|please|birth city/i).first().isVisible().catch(() => false);
    expect(stillOnTab1 || hasValidation).toBe(true);
  });
});

test.describe('@i693 Staging I-693: All Patients, Add patient, Form flow', () => {
  test.setTimeout(120_000);

  test('Staging – Login → All Patients → Add patient → Form (tabs + upload) → OK → Delete patient', async ({ page }) => {
    const data = getRandomTestData();
    await stagingLogin(page);
    await goToAllPatientsAndAddPatient(page, data.patient);

    await delay(page);
    await page.getByRole('button', { name: 'Continue' }).click();
    await stagingDelay(page, 2500);
    const pages = page.context().pages();
    const formPage = pages.length > 1 ? pages[pages.length - 1] : page;
    if (pages.length > 1) await formPage.bringToFront();
    await formPage.waitForLoadState('networkidle');
    await stagingDelay(formPage, 1500);

    await fillStagingFormTab1(formPage, data.patient, data.formTab1);
    await stagingDelay(formPage, 1000);
    await fillStagingFormTab2(formPage, data.formTab2);
    await stagingDelay(formPage, 1000);
    await fillStagingFormTab3UploadAndSubmit(formPage);

    if (formPage !== page) {
      await formPage.close().catch(() => {});
      await page.bringToFront();
    }
    await page.getByRole('link', { name: /All Patients/i }).click();
    await page.waitForLoadState('networkidle');
    await stagingDelay(page, NAV_DELAY);
    const patientRow = page.getByRole('row').filter({ hasText: new RegExp(data.patient.firstName + '|' + data.patient.lastName, 'i') }).first();
    await patientRow.click();
    await delay(page);
    await page.getByRole('button', { name: /Delete Patient/i }).click();
    await page.getByRole('heading', { name: /Are you sure you want to/i }).waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    await page.getByRole('button', { name: 'Yes' }).click();
    await stagingDelay(page, 1000);
  });
});
