/**
 * E2E: Resume after exit — in-progress session is saved to localStorage and
 * a resume prompt appears on next visit.
 */
import { test, expect } from '@playwright/test';
import { failOnPageError, mockApiSessions, seedInProgress, passPatientCodeScreen, bypassFontSizeSetup } from './helpers';

function makeInProgressSession() {
  return {
    id: 'in-progress-001',
    participantId: 'P-RESUME',
    startTime: Date.now() - 30_000,
    currentModuleIndex: 0,
    currentStepIndex: 1,
    difficultyMode: 'simple' as const,
    adaptiveModeEnabled: true,
    eyeTrackingEnabled: false,
    assessmentMode: 'assessment' as const,
    version: '1.0.0',
    moduleResults: [],
  };
}

test.beforeEach(async ({ page }) => {
  failOnPageError(page);
  await bypassFontSizeSetup(page);
  await mockApiSessions(page);
});

test('resume prompt appears when in-progress session exists', async ({ page }) => {
  await page.goto('/assessment');
  await seedInProgress(page, makeInProgressSession());
  await page.reload();
  await expect(page.getByText(/resume/i).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /resume/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /start over/i })).toBeVisible();
});

test('clicking Resume dismisses prompt and continues session', async ({ page }) => {
  await page.goto('/assessment');
  await seedInProgress(page, makeInProgressSession());
  await page.reload();
  await page.getByRole('button', { name: /resume/i }).click();
  // After resuming, the resume prompt should be gone
  await expect(page.getByText(/you have an unfinished/i)).not.toBeVisible();
  // Should be on the assessment/module view
  await expect(page.getByText(/step|module/i).first()).toBeVisible();
});

test('clicking Start Over clears session and shows mode selection', async ({ page }) => {
  await page.goto('/assessment');
  await seedInProgress(page, makeInProgressSession());
  await page.reload();
  await page.getByRole('button', { name: /start over/i }).click();
  // Should now show the patient-code step (first step of mode selection), not resume prompt
  await expect(page.getByText(/you have an unfinished/i)).not.toBeVisible();
  // Patient code screen appears first; skip through to mode selection
  await passPatientCodeScreen(page);
  await expect(page.getByRole('button', { name: /assessment|rehabilitation|reassessment/i }).first()).toBeVisible();
});

test('no resume prompt when localStorage is empty', async ({ page }) => {
  await page.goto('/assessment');
  await expect(page.getByText(/you have an unfinished/i)).not.toBeVisible();
  await expect(page.getByRole('button', { name: /resume/i })).not.toBeVisible();
});
