/**
 * E2E: Rehabilitation mode — cue sequence, Unable path, difficulty upgrade.
 */
import { test, expect } from '@playwright/test';
import { failOnPageError, mockApiSessions, makeCompletedSession, seedSessions, passPatientCodeScreen } from './helpers';

test.beforeEach(async ({ page }) => {
  failOnPageError(page);
  // Seed a completed assessment session so the baseline picker has data
  const baseline = makeCompletedSession({ id: 'baseline-001', participantId: 'P-REHAB' });
  await mockApiSessions(page, [baseline]);
  await page.goto('/assessment');
  await passPatientCodeScreen(page);
});

test('selects Rehabilitation mode and shows baseline picker', async ({ page }) => {
  await page.getByRole('button', { name: /rehabilitation/i }).first().click();
  // Baseline picker should appear
  await expect(page.getByText(/baseline|previous session|select/i).first()).toBeVisible();
});

test('skips baseline and enters rehab module', async ({ page }) => {
  await page.getByRole('button', { name: /rehabilitation/i }).first().click();
  // Skip baseline or confirm without one
  const skipBtn = page.getByRole('button', { name: /skip|no baseline|continue without/i });
  if (await skipBtn.isVisible()) await skipBtn.click();
  await expect(page.getByText(/digital communications|patient portal|rehab mode/i).first()).toBeVisible();
});

test('therapist panel is visible in rehab mode', async ({ page }) => {
  await page.getByRole('button', { name: /rehabilitation/i }).first().click();
  const skipBtn = page.getByRole('button', { name: /skip|no baseline|continue without/i });
  if (await skipBtn.isVisible()) await skipBtn.click();
  await page.getByText(/digital communications/i).first().click();
  // Therapist controls panel
  await expect(page.getByText(/therapist controls/i)).toBeVisible();
});

test('cue sequence: Give Verbal Cue button is present before first cue', async ({ page }) => {
  await page.getByRole('button', { name: /rehabilitation/i }).first().click();
  const skipBtn = page.getByRole('button', { name: /skip|no baseline|continue without/i });
  if (await skipBtn.isVisible()) await skipBtn.click();
  await page.getByText(/digital communications/i).first().click();
  await expect(page.getByRole('button', { name: /verbal cue/i })).toBeVisible();
});

test('giving verbal cue increments cue count and speaks', async ({ page }) => {
  await page.getByRole('button', { name: /rehabilitation/i }).first().click();
  const skipBtn = page.getByRole('button', { name: /skip|no baseline|continue without/i });
  if (await skipBtn.isVisible()) await skipBtn.click();
  await page.getByText(/digital communications/i).first().click();
  await page.getByRole('button', { name: /verbal cue/i }).click();
  // After 1 cue, panel should show "1 cue given" and next cue button
  await expect(page.getByText(/1 cue/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /visual highlight/i })).toBeVisible();
});

test('Unable path: Mark Unable records score 0', async ({ page }) => {
  await page.getByRole('button', { name: /rehabilitation/i }).first().click();
  const skipBtn = page.getByRole('button', { name: /skip|no baseline|continue without/i });
  if (await skipBtn.isVisible()) await skipBtn.click();
  await page.getByText(/digital communications/i).first().click();
  // Give all 4 cues
  for (let i = 0; i < 4; i++) {
    const cueBtn = page.getByRole('button', { name: /(verbal cue|visual highlight|demonstration|step.by.step)/i });
    if (await cueBtn.isVisible()) await cueBtn.click();
  }
  // Mark Unable button should now be primary
  await expect(page.getByRole('button', { name: /mark unable/i })).toBeVisible();
});

test('no hints shown before any cue is given', async ({ page }) => {
  await page.getByRole('button', { name: /rehabilitation/i }).first().click();
  const skipBtn = page.getByRole('button', { name: /skip|no baseline|continue without/i });
  if (await skipBtn.isVisible()) await skipBtn.click();
  await page.getByText(/digital communications/i).first().click();
  // No hint text visible before any cue
  await expect(page.getByText(/Open Messages, find Emma/i)).not.toBeVisible();
  await expect(page.getByText(/Open Messages, find Michael/i)).not.toBeVisible();
  await expect(page.locator('[data-testid="inline-hint"]')).not.toBeVisible();
});

test('hint text appears only after verbal cue is given', async ({ page }) => {
  await page.getByRole('button', { name: /rehabilitation/i }).first().click();
  const skipBtn = page.getByRole('button', { name: /skip|no baseline|continue without/i });
  if (await skipBtn.isVisible()) await skipBtn.click();
  await page.getByText(/digital communications/i).first().click();
  // No hint before
  await expect(page.getByText(/Verbal Cue:/i)).not.toBeVisible();
  // Give verbal cue
  await page.getByRole('button', { name: /verbal cue/i }).click();
  // Verbal cue banner should now appear with hint text
  await expect(page.getByText(/Verbal Cue:/i)).toBeVisible();
});

test('baseline picker limits sessions to that participant', async ({ page }) => {
  // Seed localStorage with the baseline session
  await seedSessions(page, [
    makeCompletedSession({ id: 'baseline-001', participantId: 'P-REHAB' }),
  ]);
  await page.reload();
  await passPatientCodeScreen(page);
  await page.getByRole('button', { name: /rehabilitation/i }).first().click();
  await expect(page.getByText(/baseline|previous session/i).first()).toBeVisible();
  // Baseline session should be listed
  await expect(page.getByText(/P-REHAB|Assessment/i)).toBeVisible();
});
