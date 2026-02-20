/**
 * Helpers for I-693 form app (ezmedtech.com). Load .env and set I693_BASE_URL, I693_EMAIL, I693_PASSWORD.
 * Refactored from Ezmedtech Automation Scripts (Selenium/Java).
 */
import { config as loadEnv } from 'dotenv';
import { expect, type Page } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

loadEnv({ path: path.resolve(process.cwd(), '../.env') });
loadEnv();

function getI693BaseUrl(): string {
  const url = process.env.I693_BASE_URL ?? process.env.IMS_BASE_URL;
  if (!url?.trim()) {
    throw new Error('I693_BASE_URL (or IMS_BASE_URL) must be set in .env for I-693 specs.');
  }
  return url.trim().replace(/\/?$/, '/');
}

const i693Base = getI693BaseUrl();
const i693Email = process.env.I693_EMAIL ?? process.env.IMS_ADMIN_EMAIL ?? '';
const i693Password = process.env.I693_PASSWORD ?? process.env.IMS_ADMIN_PASSWORD ?? '';

export const i693BaseUrl = i693Base;
export const hasI693Credentials = Boolean(i693Email && i693Password);

/** Optional path to a PDF for I-693 file upload step. If not set, upload is skipped. */
export const i693UploadFilePath = process.env.I693_UPLOAD_FILE?.trim() || '';

export function getI693Credentials(): { email: string; password: string } {
  if (!hasI693Credentials) {
    throw new Error('Set I693_EMAIL and I693_PASSWORD (or IMS_*) in .env for I-693 tests.');
  }
  return { email: i693Email, password: i693Password };
}

export async function gotoI693Login(page: Page): Promise<void> {
  const origin = i693Base.replace(/\/$/, '');
  await page.goto(`${origin}/login`);
  await expect(page).toHaveURL(/\/login/i);
}

export async function submitI693Login(page: Page, email: string, password: string): Promise<void> {
  await page.getByRole('textbox', { name: /email/i }).or(page.locator('#loginEmail')).fill(email);
  await page.locator('#loginPassword').or(page.getByRole('textbox', { name: /password/i })).fill(password);
  await page.getByRole('button', { name: /login|sign in/i }).click();
  await page.waitForLoadState('networkidle');
}

export async function expectI693LoggedIn(page: Page): Promise<void> {
  await expect(page).not.toHaveURL(/\/login/i);
}

// --- Navigation ---

export async function openOnboardPatient(page: Page): Promise<void> {
  const link = page.getByRole('link', { name: /onboard patient/i }).or(
    page.locator('a:has-text("Onboard Patient"), li >> nth=1 >> a')
  );
  await link.first().click();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500);
}

/** Click Take Actions then "Fill for patient form"; returns the form page (new tab or same). */
export async function openTakeActionsAndFillForm(page: Page): Promise<Page> {
  const takeActionsBtn = page.getByRole('button', { name: /take action|actions/i }).first();
  await takeActionsBtn.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
  if (!(await takeActionsBtn.isVisible())) {
    throw new Error('Take Actions button not visible');
  }
  await takeActionsBtn.click();
  await page.waitForTimeout(500);
  const fillLink = page.getByRole('link', { name: /fill for patient form|fill patient form/i }).or(
    page.locator('a:has-text("Fill"), a:has-text("Fill for")')
  ).first();
  await fillLink.click();
  await page.waitForTimeout(1000);
  const pages = page.context().pages();
  const formPage = pages.length > 1 ? pages[pages.length - 1] : page;
  if (pages.length > 1) await formPage.bringToFront();
  await formPage.waitForLoadState('networkidle');
  await formPage.waitForTimeout(1000);
  return formPage;
}

export async function saveDraftAndNext(formPage: Page): Promise<void> {
  const saveDraft = formPage.getByRole('button', { name: /save draft/i }).first();
  const nextBtn = formPage.getByRole('button', { name: /^next$/i }).first();
  await saveDraft.scrollIntoViewIfNeeded();
  await saveDraft.click();
  await formPage.waitForTimeout(500);
  await nextBtn.scrollIntoViewIfNeeded();
  await nextBtn.click();
  await formPage.waitForTimeout(2000);
}

/** Draw a simple stroke on a canvas (signature). Use useLastCanvas=true for Preparer tab (second canvas). */
export async function drawSignatureOnCanvas(formPage: Page, useLastCanvas = false): Promise<void> {
  const canvas = useLastCanvas ? formPage.locator('canvas').last() : formPage.locator('canvas').first();
  await canvas.scrollIntoViewIfNeeded();
  await formPage.waitForTimeout(500);
  const box = await canvas.boundingBox();
  if (!box) return;
  const x = box.x + box.width / 4;
  const y = box.y + box.height / 2;
  await formPage.mouse.move(x, y);
  await formPage.mouse.down();
  for (let i = 0; i < 5; i++) {
    await formPage.mouse.move(x + 20 * (i + 1), y + 10);
    await formPage.mouse.move(x + 20 * (i + 1) + 15, y - 10);
  }
  await formPage.mouse.up();
  await formPage.waitForTimeout(300);
}

// --- Tab 1: Applicant Info ---

export interface Tab1Data {
  middle_name?: string;
  gender?: 'Female' | 'Male';
  birth_city?: string;
  country?: string;
  uscis_online_account?: string;
  alien_registration?: string;
  filling_for_self?: boolean;
  interpreter_needed?: boolean;
}

const defaultTab1: Required<Tab1Data> = {
  middle_name: 'Prashant',
  gender: 'Female',
  birth_city: 'Kolhapur',
  country: 'India',
  uscis_online_account: '1234567890123',
  alien_registration: '1234567890',
  filling_for_self: true,
  interpreter_needed: true,
};

export async function fillTab1ApplicantInfo(formPage: Page, overrides: Partial<Tab1Data> = {}): Promise<void> {
  const data = { ...defaultTab1, ...overrides };
  await formPage.locator('input[name="middle_name"], #middle_name').first().fill(data.middle_name);

  const genderControl = formPage.locator('.react-select__control').first();
  if (await genderControl.isVisible()) {
    await genderControl.click();
    await formPage.waitForTimeout(300);
    await formPage.getByText(data.gender, { exact: true }).click();
  }

  await formPage.locator('input#birth_city, input[name="birth_city"]').fill(data.birth_city);

  const countryControl = formPage.locator('div').filter({ has: formPage.locator('text=Country') }).locator('.react-select__control').first()
    .or(formPage.locator('.react-select__control').nth(1));
  if (await countryControl.isVisible()) {
    await countryControl.click();
    await formPage.waitForTimeout(300);
    await formPage.getByText(data.country, { exact: true }).first().click();
  }

  await formPage.locator('input#uscis_online_account, input[name="uscis_online_account"]').fill(data.uscis_online_account);
  await formPage.locator('input#alien_registration, input[name="alien_registration"]').fill(data.alien_registration);

  if (data.filling_for_self) {
    const fillingSelf = formPage.locator('#filling_for_self_on_behalf, [id*="filling_for_self"]').first();
    if (await fillingSelf.isVisible()) {
      await fillingSelf.scrollIntoViewIfNeeded();
      await fillingSelf.click();
    }
  }
  if (data.interpreter_needed) {
    const interpreterYes = formPage.locator('#interpreter_needed_yes_interpreter, [id*="interpreter_needed_yes"]').first();
    if (await interpreterYes.isVisible()) {
      await interpreterYes.scrollIntoViewIfNeeded();
      await interpreterYes.click();
    }
  }
}

// --- Tab 2: Contact Info ---

export interface Tab2Data {
  care_of_name?: string;
  street_number_name?: string;
  city?: string;
  mobile_phone?: string;
  daytime_phone?: string;
  email_address?: string;
  address_type_apt?: boolean;
  apt_suite_floor_number?: string;
  country?: string;
  state?: string;
  zip_code?: string;
  province?: string;
  postal_code?: string;
  clarify_checkbox?: boolean;
}

const defaultTab2: Required<Tab2Data> = {
  care_of_name: 'Prashant',
  street_number_name: '123 MG Road',
  city: 'Kolhapur',
  mobile_phone: '98233684145',
  daytime_phone: '98233684145',
  email_address: 'payal@gmail.com',
  address_type_apt: true,
  apt_suite_floor_number: '123456',
  country: 'India',
  state: 'Maharashtra',
  zip_code: '123456',
  province: 'Kolhapur',
  postal_code: '123456789',
  clarify_checkbox: true,
};

export async function fillTab2ContactInfo(formPage: Page, overrides: Partial<Tab2Data> = {}): Promise<void> {
  const data = { ...defaultTab2, ...overrides };
  await formPage.locator('input[name="care_of_name"]').first().waitFor({ state: 'visible', timeout: 15_000 });
  await formPage.locator('input[name="care_of_name"]').first().scrollIntoViewIfNeeded();
  await formPage.locator('input[name="care_of_name"]').first().fill(data.care_of_name);
  await formPage.locator('input[name="street_number_name"]').fill(data.street_number_name);
  await formPage.locator('input[name="city"]').fill(data.city);
  await formPage.locator('#mobile_phone, input[name="mobile_phone"]').fill(data.mobile_phone);
  await formPage.locator('#daytime_phone, input[name="daytime_phone"]').fill(data.daytime_phone);
  await formPage.locator('#email_address, input[name="email_address"]').fill(data.email_address);

  if (data.address_type_apt) {
    const aptCheck = formPage.locator('#address_type_apt_suite_floor_apartment').first();
    if (await aptCheck.isVisible()) await aptCheck.click();
  }
  await formPage.locator('input[name="apt_suite_floor_number"]').fill(data.apt_suite_floor_number);

  const countryInput = formPage.locator('.react-select__control').filter({ has: formPage.locator('input') }).first();
  if (await countryInput.isVisible()) {
    await countryInput.click();
    await formPage.waitForTimeout(500);
    await formPage.getByText(data.country, { exact: true }).first().click();
  }

  const stateControl = formPage.locator('.react-select__control').nth(1);
  if (await stateControl.isVisible()) {
    await stateControl.click();
    await formPage.waitForTimeout(500);
    await formPage.getByText(data.state, { exact: true }).first().click();
  }

  await formPage.locator('#zip_code, input[name="zip_code"]').fill(data.zip_code);
  await formPage.locator('#province, input[name="province"]').fill(data.province);
  await formPage.locator('#postal_code, input[name="postal_code"]').fill(data.postal_code);

  if (data.clarify_checkbox) {
    const cb = formPage.locator('#clarify_true_correct_true_and_correct').first();
    if (await cb.isVisible()) await cb.click();
  }
}

// --- Tab 3: Interpreter ---

export interface Tab3Data {
  language_interpreted?: string;
  interpreter_first_name?: string;
  interpreter_last_name?: string;
  interpreter_organization?: string;
  interpreter_phone?: string;
  interpreter_mobile?: string;
  interpreter_email_address?: string;
}

const defaultTab3: Required<Tab3Data> = {
  language_interpreted: 'English',
  interpreter_first_name: 'Aniket',
  interpreter_last_name: 'Patil',
  interpreter_organization: 'Wellness',
  interpreter_phone: '9928909879',
  interpreter_mobile: '9225849772',
  interpreter_email_address: 'aniket@gmail.com',
};

export async function fillTab3Interpreter(formPage: Page, overrides: Partial<Tab3Data> = {}): Promise<void> {
  const data = { ...defaultTab3, ...overrides };
  await formPage.locator('input[name="language_interpreted"]').fill(data.language_interpreted);
  await formPage.locator('input[name="interpreter_first_name"]').fill(data.interpreter_first_name);
  await formPage.locator('input[name="interpreter_last_name"]').fill(data.interpreter_last_name);
  await formPage.locator('input[name="interpreter_organization"]').fill(data.interpreter_organization);
  await formPage.locator('input[name="interpreter_phone"]').fill(data.interpreter_phone);
  await formPage.locator('input[name="interpreter_mobile"]').fill(data.interpreter_mobile);
  await formPage.locator('input[name="interpreter_email_address"]').fill(data.interpreter_email_address);

  const cert = formPage.locator('input[name="interpreter_certification"], [name="interpreter_certification"]').first();
  if (await cert.isVisible()) await cert.click();
  await formPage.waitForTimeout(300);
  await drawSignatureOnCanvas(formPage, false);
}

// --- Tab 4: Preparer ---

export interface Tab4Data {
  preparer_first_name?: string;
  preparer_last_name?: string;
  preparer_organization?: string;
  preparer_phone?: string;
  preparer_mobile?: string;
  preparer_email?: string;
}

const defaultTab4: Required<Tab4Data> = {
  preparer_first_name: 'Sakshi',
  preparer_last_name: 'Jadhav',
  preparer_organization: 'ION',
  preparer_phone: '9823368414',
  preparer_mobile: '9096898080',
  preparer_email: 'sakshi@gmail.com',
};

export async function fillTab4Preparer(formPage: Page, overrides: Partial<Tab4Data> = {}): Promise<void> {
  const data = { ...defaultTab4, ...overrides };
  await formPage.locator('input[name="preparer_first_name"]').first().fill(data.preparer_first_name);
  await formPage.locator('input[name="preparer_last_name"]').fill(data.preparer_last_name);
  await formPage.locator('input[name="preparer_organization"]').fill(data.preparer_organization);
  await formPage.locator('input[name="preparer_phone"]').fill(data.preparer_phone);
  await formPage.locator('input[name="preparer_mobile"]').fill(data.preparer_mobile);
  await formPage.locator('input[name="preparer_email"]').fill(data.preparer_email);

  const cert = formPage.locator('input[name="preparer_certification"], [name="preparer_certification"]').first();
  if (await cert.isVisible()) await cert.click();
  await formPage.waitForTimeout(300);
  await drawSignatureOnCanvas(formPage, true);
}

// --- Upload & OK ---

/** If I693_UPLOAD_FILE is set and file exists, set file on the first file input and wait for "Uploaded Files". */
export async function uploadFileIfProvided(formPage: Page): Promise<boolean> {
  if (!i693UploadFilePath) return false;
  const resolved = path.isAbsolute(i693UploadFilePath) ? i693UploadFilePath : path.resolve(process.cwd(), i693UploadFilePath);
  if (!fs.existsSync(resolved)) return false;
  const fileInput = formPage.locator('input[type="file"]').first();
  await fileInput.scrollIntoViewIfNeeded();
  await fileInput.setInputFiles(resolved);
  await formPage.getByRole('heading', { name: /uploaded files/i }).waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
  return true;
}

/** Click OK in the modal (e.g. after submission). */
export async function clickOKInModal(formPage: Page): Promise<void> {
  const okBtn = formPage.getByRole('button', { name: /^ok$/i }).or(
    formPage.locator('button.swal2-confirm').first()
  ).first();
  await okBtn.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {});
  if (await okBtn.isVisible()) await okBtn.click();
}

// --- Full form flow (tabs 1 -> 2 -> 3 -> 4 -> upload -> Save Draft -> OK) ---

export async function fillFullPatientForm(
  formPage: Page,
  options: {
    tab1?: Partial<Tab1Data>;
    tab2?: Partial<Tab2Data>;
    tab3?: Partial<Tab3Data>;
    tab4?: Partial<Tab4Data>;
    doUpload?: boolean;
    clickOK?: boolean;
  } = {}
): Promise<void> {
  const { tab1 = {}, tab2 = {}, tab3 = {}, tab4 = {}, doUpload = true, clickOK = true } = options;

  await fillTab1ApplicantInfo(formPage, tab1);
  await saveDraftAndNext(formPage);

  await fillTab2ContactInfo(formPage, tab2);
  await saveDraftAndNext(formPage);

  await formPage.waitForTimeout(1000);
  await fillTab3Interpreter(formPage, tab3);
  await saveDraftAndNext(formPage);

  await formPage.waitForTimeout(1000);
  await fillTab4Preparer(formPage, tab4);
  await saveDraftAndNext(formPage);

  if (doUpload && i693UploadFilePath) {
    const uploaded = await uploadFileIfProvided(formPage);
    if (uploaded) {
      const nextB = formPage.getByRole('button', { name: /^next$/i }).first();
      await nextB.scrollIntoViewIfNeeded();
      await nextB.click();
      await formPage.waitForTimeout(1000);
      const saveDraft = formPage.getByRole('button', { name: /save draft/i }).first();
      await saveDraft.scrollIntoViewIfNeeded();
      await saveDraft.click();
      await formPage.waitForTimeout(2000);
    }
  }

  if (clickOK) {
    await formPage.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await formPage.waitForTimeout(1000);
    await clickOKInModal(formPage);
  }
}
