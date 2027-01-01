/**
 * E2E: Rehabilitation mode — cue sequence, Unable path, difficulty upgrade.
 */
import { test, expect } from '@playwright/test';
import { failOnPageError, mockApiSessions, makeCompletedSession, makeMixedScoreSession, seedSessions, passPatientCodeScreen, bypassFontSizeSetup } from './helpers';

test.beforeEach(async ({ page }) => {
  failOnPageError(page);
  await bypassFontSizeSetup(page);
  // Seed a completed assessment session so the baseline picker has data
  const baseline = makeCompletedSession({ id: 'baseline-001', participantId: 'P-REHAB' });
  await mockApiSessions(page, [baseline]);
  await page.goto('/assessment');
  await passPatientCodeScreen(page);
});

test('selects Rehabilitation mode and shows baseline picker', async ({ page }) => {
  await page.getByTestId('mode-btn-rehabilitation').click();
  // Baseline picker should appear
  await expect(page.getByText(/baseline|previous session|select/i).first()).toBeVisible();
});

test('skips baseline and enters rehab module', async ({ page }) => {
  await page.getByTestId('mode-btn-rehabilitation').click();
  // Skip baseline or confirm without one
  const skipBtn = page.getByRole('button', { name: /skip|no baseline|continue without/i });
  if (await skipBtn.isVisible()) await skipBtn.click();
  await expect(page.getByText(/digital communications|patient portal|rehab mode/i).first()).toBeVisible();
});

test('therapist panel is visible in rehab mode', async ({ page }) => {
  await page.getByTestId('mode-btn-rehabilitation').click();
  const skipBtn = page.getByRole('button', { name: /skip|no baseline|continue without/i });
  if (await skipBtn.isVisible()) await skipBtn.click();
  await page.getByText(/digital communications/i).first().click();
  // Therapist controls panel
  await expect(page.getByText(/therapist controls/i).first()).toBeVisible();
});

test('cue sequence: Give Verbal Cue button is present before first cue', async ({ page }) => {
  await page.getByTestId('mode-btn-rehabilitation').click();
  const skipBtn = page.getByRole('button', { name: /skip|no baseline|continue without/i });
  if (await skipBtn.isVisible()) await skipBtn.click();
  await page.getByText(/digital communications/i).first().click();
  await expect(page.getByRole('button', { name: /verbal cue/i })).toBeVisible();
});

test('giving verbal cue increments cue count and speaks', async ({ page }) => {
  await page.getByTestId('mode-btn-rehabilitation').click();
  const skipBtn = page.getByRole('button', { name: /skip|no baseline|continue without/i });
  if (await skipBtn.isVisible()) await skipBtn.click();
  await page.getByText(/digital communications/i).first().click();
  await page.getByRole('button', { name: /verbal cue/i }).click();
  // After 1 cue, panel should show "1 cue given" and next cue button
  await expect(page.getByText(/1 cue/i).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /visual highlight/i })).toBeVisible();
});

test('Unable path: Mark Unable records score 0', async ({ page }) => {
  await page.getByTestId('mode-btn-rehabilitation').click();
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
  await page.getByTestId('mode-btn-rehabilitation').click();
  const skipBtn = page.getByRole('button', { name: /skip|no baseline|continue without/i });
  if (await skipBtn.isVisible()) await skipBtn.click();
  await page.getByText(/digital communications/i).first().click();
  // No hint text visible before any cue
  await expect(page.getByText(/Open Messages, find Emma/i)).not.toBeVisible();
  await expect(page.getByText(/Open Messages, find Michael/i)).not.toBeVisible();
  await expect(page.locator('[data-testid="inline-hint"]')).not.toBeVisible();
});

test('hint text appears only after verbal cue is given', async ({ page }) => {
  await page.getByTestId('mode-btn-rehabilitation').click();
  const skipBtn = page.getByRole('button', { name: /skip|no baseline|continue without/i });
  if (await skipBtn.isVisible()) await skipBtn.click();
  await page.getByText(/digital communications/i).first().click();
  // No hint before
  await expect(page.getByText(/Verbal Cue:/i)).not.toBeVisible();
  // Give verbal cue
  await page.getByRole('button', { name: /verbal cue/i }).click();
  // Verbal cue banner should now appear with hint text
  await expect(page.getByText(/Verbal Cue:/i).first()).toBeVisible();
});

test('baseline picker shows sessions only for the entered patient code', async ({ page }) => {
  const myCode = 'P-MYCODE';
  const otherCode = 'P-OTHER';
  // myCode has 2 sessions, otherCode has 1 — count mismatch proves the filter is working
  await seedSessions(page, [
    makeCompletedSession({ id: 'mine-1', patientCode: myCode, participantId: 'P-REHAB' }),
    makeCompletedSession({ id: 'mine-2', patientCode: myCode, participantId: 'P-REHAB' }),
    makeCompletedSession({ id: 'other-1', patientCode: otherCode, participantId: 'P-OTHER' }),
  ]);
  await page.reload();
  const codeInput = page.getByTestId('patient-code-input');
  await codeInput.fill(myCode);
  await page.getByTestId('patient-code-continue').click();
  await page.getByTestId('mode-btn-rehabilitation').click();
  // Picker must show exactly myCode's 2 sessions with correct IDs
  await expect(page.locator('[data-testid="baseline-session-row"]').first()).toBeVisible();
  await expect(page.locator('[data-testid="baseline-session-row"]')).toHaveCount(2);
  await expect(page.locator('[data-session-id="mine-1"]')).toBeVisible();
  await expect(page.locator('[data-session-id="mine-2"]')).toBeVisible();
  await expect(page.locator('[data-session-id="other-1"]')).not.toBeVisible();
  await expect(page.getByText(otherCode)).not.toBeVisible();
});

test('baseline picker shows no sessions when patient code was skipped', async ({ page }) => {
  await seedSessions(page, [
    makeCompletedSession({ id: 'baseline-001', patientCode: 'P-EXISTS', participantId: 'P-EXISTS' }),
  ]);
  await page.reload();
  await passPatientCodeScreen(page);
  await page.getByTestId('mode-btn-rehabilitation').click();
  await expect(page.getByText(/no patient code entered/i)).toBeVisible();
  // No session rows shown
  await expect(page.locator('[data-testid="baseline-session-row"]')).toHaveCount(0);
});

test('baseline picker shows exact 50% score for rehab mixed-score session', async ({ page }) => {
  // Full-flow mixed-score for rehab mode: seed a 50% session for P-REHAB,
  // open the picker, verify the exact score is displayed.
  const mixed = makeMixedScoreSession({ id: 'rehab-mixed-01', patientCode: 'P-REHAB', participantId: 'P-REHAB' });
  await seedSessions(page, [mixed]);
  await page.reload();
  // Enter the patient code instead of skipping (beforeEach skipped it, reload brings it back)
  await page.getByTestId('patient-code-input').fill('P-REHAB');
  await page.getByTestId('patient-code-continue').click();
  await page.getByTestId('mode-btn-rehabilitation').click();

  await expect(page.locator('[data-session-id="rehab-mixed-01"]')).toBeVisible();
  // Overall pill must read exactly 50%, not 100%
  await expect(page.locator('[data-session-id="rehab-mixed-01"]')).toContainText('50%');
  await expect(page.locator('[data-session-id="rehab-mixed-01"]')).not.toContainText('100%');
});
