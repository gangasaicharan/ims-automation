/**
 * Helpers for staging I-693 flow (e.g. staging-dev amplifyapp): Add patient, form tabs, upload, delete.
 * Used by i693.spec.ts (tagged @i693) so "I-693 Test" in the UI runs these too.
 */
import * as path from 'path';
import * as fs from 'fs';
import type { Page } from '@playwright/test';

const BASE_URL = (process.env.I693_BASE_URL || process.env.IMS_BASE_URL || 'https://staging-dev.d3ktzf2uq26ya4.amplifyapp.com').replace(/\/?$/, '');
const EMAIL = process.env.I693_EMAIL || process.env.IMS_ADMIN_EMAIL || 'saicharan+5@ezmedtech.ai';
const PASSWORD = process.env.I693_PASSWORD || process.env.IMS_ADMIN_PASSWORD || 'Admin@1234';

const FIRST_NAMES = ['James', 'Mary', 'John', 'Patricia', 'Robert', 'Jennifer', 'Michael', 'Linda', 'David', 'Elizabeth', 'William', 'Barbara', 'Richard', 'Susan', 'Joseph', 'Jessica', 'Thomas', 'Sarah', 'Charles', 'Karen'];
const LAST_NAMES = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Wilson', 'Anderson', 'Thomas', 'Taylor', 'Moore', 'Jackson', 'Martin', 'Lee'];
const CITIES = ['Hyderabad', 'Mumbai', 'Kolhapur', 'Pune', 'Chennai', 'Bangalore', 'Delhi', 'Kolkata', 'Ahmedabad', 'Jaipur'];
const GENDERS = ['Male', 'Female'] as const;

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
function randomDigits(len: number): string {
  return Array.from({ length: len }, () => Math.floor(Math.random() * 10)).join('');
}
function randomId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export type StagingPatient = { firstName: string; lastName: string; email: string; mobile: string; month: string; day: string; year: string };
export type StagingFormTab1 = { birthCity: string; birthCountry: string; gender: string };
export type StagingFormTab2 = { city: string; mobilePhone: string; daytimePhone: string; country: string; state: string; zipCode: string };

export function getRandomTestData(): { patient: StagingPatient; formTab1: StagingFormTab1; formTab2: StagingFormTab2 } {
  const firstName = pick(FIRST_NAMES);
  const lastName = pick(LAST_NAMES);
  const id = randomId();
  const mobile = randomDigits(10);
  const month = String(Math.floor(Math.random() * 12) + 1).padStart(2, '0');
  const day = String(Math.floor(Math.random() * 28) + 1).padStart(2, '0');
  const year = String(1980 + Math.floor(Math.random() * 25));
  const city = pick(CITIES);
  const zipCode = randomDigits(6);
  return {
    patient: { firstName, lastName, email: `test-${id}@ezmedtech.ai`, mobile, month, day, year },
    formTab1: { birthCity: city, birthCountry: 'India', gender: pick(GENDERS) },
    formTab2: { city, mobilePhone: mobile, daytimePhone: mobile, country: 'India', state: 'Telangana', zipCode },
  };
}

function resolveUploadPath(envOrRelative: string): string {
  const p = envOrRelative.trim();
  return path.isAbsolute(p) ? p : path.resolve(process.cwd(), p);
}
const UPLOAD_FILE = process.env.I693_ID_PROOF_FILE || process.env.I693_PATIENT_ID_FILE || 'id-proof (1).pdf';
export const UPLOAD_FILE_RESOLVED = resolveUploadPath(UPLOAD_FILE);

export const STEP_DELAY = Math.max(500, Number(process.env.IMS_DEMO_DELAY_MS ?? 500));
export const NAV_DELAY = Math.max(1000, STEP_DELAY + 500);

export const stagingBaseUrl = BASE_URL;
export const stagingEmail = EMAIL;
export const stagingPassword = PASSWORD;

export async function delay(page: Page, ms = STEP_DELAY) {
  await page.waitForTimeout(ms);
}

export async function stagingLogin(page: Page) {
  await page.goto(`${BASE_URL}/`);
  await delay(page, 800);
  await page.getByRole('textbox', { name: 'Email *' }).fill(EMAIL);
  await page.getByRole('textbox', { name: 'Password *' }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForLoadState('networkidle');
  await delay(page, NAV_DELAY);
}

export async function goToAllPatientsAndAddPatient(page: Page, patient: StagingPatient) {
  await page.getByRole('link', { name: /All Patients/i }).click();
  await page.waitForLoadState('networkidle');
  await delay(page, NAV_DELAY);
  await page.getByRole('button', { name: 'Add patient' }).click();
  await delay(page, 1000);
  await page.getByRole('textbox', { name: 'First Name *' }).fill(patient.firstName);
  await page.getByRole('textbox', { name: 'Last Name *' }).fill(patient.lastName);
  await page.getByRole('textbox', { name: 'Email *' }).fill(patient.email);
  await page.getByRole('textbox', { name: 'Mobile Number *' }).fill(patient.mobile);
  await page.getByRole('spinbutton', { name: 'Month' }).fill(patient.month);
  await page.getByRole('spinbutton', { name: 'Day' }).fill(patient.day);
  await page.getByRole('spinbutton', { name: 'Year' }).fill(patient.year);
  await page.getByRole('button', { name: 'Submit' }).click();
  await delay(page, 1500);
}

export async function fillStagingFormTab1(formPage: Page, patient: StagingPatient, formTab1: StagingFormTab1) {
  await delay(formPage, 1000);
  await formPage.getByRole('textbox', { name: 'First Name *' }).fill(patient.firstName);
  await formPage.getByRole('textbox', { name: 'Last name *' }).fill(patient.lastName);
  await delay(formPage);
  await formPage.getByRole('textbox', { name: 'Birth City *' }).fill(formTab1.birthCity);
  const countryControl = formPage.locator('.react-select__control').first();
  await countryControl.click();
  await delay(formPage);
  await formPage.getByRole('combobox', { name: /Birth Country/i }).fill('ind');
  await delay(formPage);
  await formPage.getByRole('option', { name: formTab1.birthCountry, exact: true }).click();
  await delay(formPage);
  const genderControl = formPage.locator('.react-select__input-container').first();
  if (await genderControl.isVisible()) {
    await genderControl.click();
    await delay(formPage);
    await formPage.getByRole('option', { name: formTab1.gender, exact: true }).click();
  }
  await delay(formPage);
  await formPage.getByRole('button', { name: 'Next' }).click();
}

export async function fillStagingFormTab2(formPage: Page, formTab2: StagingFormTab2) {
  await delay(formPage, 1000);
  const countrySelect = formPage.locator('div').filter({ hasText: /Select…/ }).nth(1);
  await countrySelect.click();
  await delay(formPage, 400);
  await formPage.getByRole('combobox', { name: /Country\*/i }).fill('ind');
  await delay(formPage, 400);
  await formPage.getByRole('option', { name: formTab2.country, exact: true }).click();
  await delay(formPage, 500);
  const stateControl = formPage.locator('.react-select__control').nth(1);
  if (await stateControl.isVisible()) {
    await stateControl.click();
    await delay(formPage, 500);
    await formPage.getByRole('combobox', { name: /State\*/i }).fill('te');
    await delay(formPage, 400);
    await formPage.getByRole('option', { name: /Telangana/i }).first().click();
    await delay(formPage, 500);
  }
  const zipField = formPage.getByRole('textbox', { name: 'Zip Code *' }).first();
  await zipField.click();
  await zipField.fill(formTab2.zipCode);
  await delay(formPage, 400);
  await formPage.keyboard.press('Tab');
  await formPage.getByRole('checkbox', { name: /I clarify that the/i }).check();
  await delay(formPage, 400);
  const cityField = formPage.getByRole('textbox', { name: 'City *' }).first();
  await cityField.click();
  await cityField.pressSequentially(formTab2.city, { delay: 50 });
  await delay(formPage, 500);
  await formPage.keyboard.press('Tab');
  const mobileField = formPage.getByRole('textbox', { name: /Mobile Phone/i }).or(formPage.getByPlaceholder(/Enter mobile phone/i)).first();
  await mobileField.click();
  await mobileField.pressSequentially(formTab2.mobilePhone, { delay: 50 });
  await delay(formPage, 500);
  await formPage.keyboard.press('Tab');
  const daytimeField = formPage.getByRole('textbox', { name: 'DayTime Phone *' }).first();
  await daytimeField.click();
  await daytimeField.pressSequentially(formTab2.daytimePhone, { delay: 50 });
  await delay(formPage, 600);
  await formPage.keyboard.press('Tab');
  await delay(formPage, 800);
  await formPage.getByRole('button', { name: 'Next' }).click();
}

export async function fillStagingFormTab3UploadAndSubmit(formPage: Page) {
  await delay(formPage, 1000);
  const fileInputs = formPage.locator('input[type="file"]');
  await fileInputs.first().waitFor({ state: 'attached', timeout: 10_000 }).catch(() => {});
  const count = await fileInputs.count();
  if (!fs.existsSync(UPLOAD_FILE_RESOLVED)) {
    await delay(formPage, 500);
    await formPage.getByRole('button', { name: 'Next' }).click();
    await delay(formPage, 1500);
    await formPage.getByRole('button', { name: 'Submit', exact: true }).click();
    await formPage.getByRole('heading', { name: /successfully/i }).waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    await formPage.getByRole('button', { name: 'OK' }).click();
    return;
  }
  if (count >= 1) {
    await fileInputs.nth(0).setInputFiles(UPLOAD_FILE_RESOLVED);
    await delay(formPage, 1000);
  }
  if (count >= 2) {
    await fileInputs.nth(1).setInputFiles(UPLOAD_FILE_RESOLVED);
    await delay(formPage, 1000);
  }
  await delay(formPage, 500);
  await formPage.getByRole('button', { name: 'Next' }).click();
  await delay(formPage, 1500);
  await formPage.getByRole('button', { name: 'Submit', exact: true }).click();
  await formPage.getByRole('heading', { name: /successfully/i }).waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
  await delay(formPage, 1000);
  await formPage.getByRole('button', { name: 'OK' }).click();
}
