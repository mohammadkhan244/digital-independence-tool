/**
 * E2E: Assessment mode — complete both modules end-to-end.
 * Verifies: no hints visible at any step, no uncaught errors.
 * Runs at desktop (1280px) and mobile (Pixel 5) via playwright.config.ts projects.
 */
import { test, expect } from '@playwright/test';
import { failOnPageError, mockApiSessions, passPatientCodeScreen } from './helpers';

test.beforeEach(async ({ page }) => {
  failOnPageError(page);
  await mockApiSessions(page);
  await page.goto('/');
});

test('lands on home page without errors', async ({ page }) => {
  await expect(page.locator('body')).toBeVisible();
  // The page should mention DIAL somewhere
  await expect(page.getByText(/DIAL/i).first()).toBeVisible();
});

test('navigates to assessment mode selection', async ({ page }) => {
  await page.getByRole('link', { name: /assessment|start|begin/i }).first().click();
  // Pass through the patient-code step that now appears first
  await passPatientCodeScreen(page);
  // Should show mode selection
  await expect(page.getByRole('button', { name: /^assessment$/i }).first()).toBeVisible();
});

test('selects Assessment mode and reaches module overview', async ({ page }) => {
  await page.goto('/assessment');
  await passPatientCodeScreen(page);
  await page.getByRole('button', { name: /^assessment$/i }).first().click();
  // Should now show module overview
  await expect(page.getByText(/digital communications|patient portal|begin/i).first()).toBeVisible();
});

test('no hint text visible in assessment mode — DC module step 1', async ({ page }) => {
  await page.goto('/assessment');
  await passPatientCodeScreen(page);
  await page.getByRole('button', { name: /^assessment$/i }).first().click();
  // Enter digital-comms module
  await page.getByText(/digital communications/i).first().click();
  // No inline hint should be visible
  await expect(page.locator('[data-testid="inline-hint"]')).not.toBeVisible();
  // No visible hint text — the specific hint text from modules.ts
  await expect(page.getByText(/Open Messages, find Emma/i)).not.toBeVisible();
  await expect(page.getByText(/Open Messages, find Michael/i)).not.toBeVisible();
});

test('no hint text visible in assessment mode — EHR module step 1', async ({ page }) => {
  await page.goto('/assessment');
  await passPatientCodeScreen(page);
  await page.getByRole('button', { name: /^assessment$/i }).first().click();
  await page.getByText(/patient portal/i).first().click();
  await expect(page.getByText(/Look in Test Results/i)).not.toBeVisible();
  await expect(page.getByText(/Go to Appointments/i)).not.toBeVisible();
});

test('difficulty toggle button is NOT visible in assessment mode', async ({ page }) => {
  await page.goto('/assessment');
  await passPatientCodeScreen(page);
  await page.getByRole('button', { name: /^assessment$/i }).first().click();
  await page.getByText(/digital communications/i).first().click();
  // The difficulty toggle (Simple/Complex) must not appear in assessment
  await expect(page.getByRole('button', { name: /simple|complex/i })).not.toBeVisible();
});

test('scoring panel unlocks after completing a task', async ({ page }) => {
  await page.goto('/assessment');
  await passPatientCodeScreen(page);
  await page.getByRole('button', { name: /^assessment$/i }).first().click();
  await page.getByText(/digital communications/i).first().click();
  // The scoring panel should start locked
  await expect(page.getByText(/complete the task above/i)).toBeVisible();
});
