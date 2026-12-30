/**
 * E2E: Reassessment mode — verify alternate content and no hints.
 */
import { test, expect } from '@playwright/test';
import { failOnPageError, mockApiSessions, passPatientCodeScreen } from './helpers';

test.beforeEach(async ({ page }) => {
  failOnPageError(page);
  await mockApiSessions(page);
  await page.goto('/assessment');
  await passPatientCodeScreen(page);
});

test('selects Reassessment mode and shows module overview', async ({ page }) => {
  await page.getByRole('button', { name: /reassessment/i }).first().click();
  await expect(page.getByText(/digital communications|patient portal/i).first()).toBeVisible();
  // Mode badge should say Reassessment
  await expect(page.getByText(/reassessment mode/i)).toBeVisible();
});

test('no hint text visible in reassessment mode — DC module', async ({ page }) => {
  await page.getByRole('button', { name: /reassessment/i }).first().click();
  await page.getByText(/digital communications/i).first().click();
  // Assessment-only hint text must not appear
  await expect(page.getByText(/Open Messages, find Emma/i)).not.toBeVisible();
  // Reassessment-only hint text must not appear either
  await expect(page.getByText(/Open Messages, find Michael/i)).not.toBeVisible();
});

test('reassessment shows alternate step instruction for DC step 1', async ({ page }) => {
  await page.getByRole('button', { name: /reassessment/i }).first().click();
  await page.getByText(/digital communications/i).first().click();
  // The reassessment instruction mentions Michael (Son) not Emma (Daughter)
  await expect(page.getByText(/michael.*son|prescription.*ready/i)).toBeVisible();
  await expect(page.getByText(/emma.*daughter|appointment.*tomorrow/i)).not.toBeVisible();
});

test('no difficulty toggle in reassessment mode', async ({ page }) => {
  await page.getByRole('button', { name: /reassessment/i }).first().click();
  await page.getByText(/digital communications/i).first().click();
  await expect(page.getByRole('button', { name: /simple|complex/i })).not.toBeVisible();
});
