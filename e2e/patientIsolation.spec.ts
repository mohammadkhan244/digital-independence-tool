/**
 * E2E: Patient isolation — two patients' histories must never mix.
 *
 * Tests:
 *   • Rehab entry via ModeSelection: picker only shows the entered code's sessions
 *   • Rehab entry via "New Rehab Session" after completion: same isolation
 *   • After Skip (no code): picker shows nothing, never everyone's history
 *   • Dashboard patient filter: each code sees only its own sessions
 */
import { test, expect } from '@playwright/test';
import {
  failOnPageError,
  mockApiSessions,
  makeCompletedSession,
  seedSessions,
  bypassFontSizeSetup,
  passPatientCodeScreen,
} from './helpers';

const ALICE = 'P-ALICE';
const BOB = 'P-BOB';

function makeSession(id: string, code: string) {
  return makeCompletedSession({ id, patientCode: code, participantId: code });
}

// ── Rehab entry via ModeSelection ────────────────────────────────────────────

test.describe('ModeSelection → rehab baseline picker isolation', () => {
  test.beforeEach(async ({ page }) => {
    failOnPageError(page);
    await bypassFontSizeSetup(page);
    await mockApiSessions(page);
  });

  test("Alice's rehab picker shows only Alice's sessions", async ({ page }) => {
    await page.goto('/assessment');
    await seedSessions(page, [makeSession('alice-s1', ALICE), makeSession('bob-s1', BOB)]);
    await page.reload();

    // Enter Alice's code
    const codeInput = page.getByTestId('patient-code-input');
    await codeInput.fill(ALICE);
    await page.getByTestId('patient-code-continue').click();

    await page.getByTestId('mode-btn-rehabilitation').click();

    // Picker should appear — Alice's session is present
    await expect(page.getByText(/personalize|baseline|previous session/i).first()).toBeVisible();
    // Bob's code must NOT appear
    await expect(page.getByText(BOB)).not.toBeVisible();
  });

  test("Bob's rehab picker shows only Bob's sessions", async ({ page }) => {
    await page.goto('/assessment');
    await seedSessions(page, [makeSession('alice-s1', ALICE), makeSession('bob-s1', BOB)]);
    await page.reload();

    // Enter Bob's code
    const codeInput = page.getByTestId('patient-code-input');
    await codeInput.fill(BOB);
    await page.getByTestId('patient-code-continue').click();

    await page.getByTestId('mode-btn-rehabilitation').click();

    // Alice's code must NOT appear
    await expect(page.getByText(ALICE)).not.toBeVisible();
  });

  test('after Skip: picker shows nothing, not all sessions', async ({ page }) => {
    await page.goto('/assessment');
    await seedSessions(page, [makeSession('alice-s1', ALICE), makeSession('bob-s1', BOB)]);
    await page.reload();

    // Skip patient code
    await passPatientCodeScreen(page);

    await page.getByTestId('mode-btn-rehabilitation').click();

    // Neither patient's code should appear
    await expect(page.getByText(ALICE)).not.toBeVisible();
    await expect(page.getByText(BOB)).not.toBeVisible();
    // Empty state message must appear
    await expect(page.getByText(/no patient code entered/i)).toBeVisible();
  });
});

// ── "New Rehab Session" entry after completion ────────────────────────────────
// The "New Rehab Session" button (shown in Assessment.tsx when allDone) uses
// the skipToMode path which passes selectedPatientCode to BaselineSessionPicker.
// We verify this by injecting completed module results so allDone renders,
// then clicking "New Rehab Session" and asserting the other patient is hidden.

test.describe('"New Rehab Session" baseline picker isolation', () => {
  test.beforeEach(async ({ page }) => {
    failOnPageError(page);
    await bypassFontSizeSetup(page);
    await mockApiSessions(page);
  });

  test('picker opened from "New Rehab Session" uses same patient code and hides other patients', async ({ page }) => {
    test.setTimeout(60_000);

    // Seed Alice's history and Bob's history
    await page.goto('/assessment');
    await seedSessions(page, [makeSession('alice-s1', ALICE), makeSession('bob-s1', BOB)]);
    await page.reload();

    // Enter as Alice
    await page.getByTestId('patient-code-input').fill(ALICE);
    await page.getByTestId('patient-code-continue').click();

    // Choose Assessment mode → module overview appears
    await page.getByTestId('mode-btn-assessment').click();

    // Inject a fully-completed session into progress store so allDone branch fires
    await page.evaluate((code) => {
      const now = Date.now();
      const session = {
        id: 'alice-in-progress',
        participantId: code,
        patientCode: code,
        startTime: now - 300_000,
        currentModuleIndex: 1,
        currentStepIndex: 2,
        difficultyMode: 'simple',
        adaptiveModeEnabled: true,
        eyeTrackingEnabled: false,
        assessmentMode: 'assessment',
        version: '1.0.0',
        moduleResults: [
          {
            moduleId: 'digital-comms', difficultyMode: 'simple',
            stepResults: [
              { stepId: 'dc-step1', score: 2, automatedScore: 2, overridden: false, cueLevel: 3, cueLabel: 'Independent', timeToFirstInteraction: null, timeToCompletion: 4000, misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 200_000 },
              { stepId: 'dc-step2', score: 2, automatedScore: 2, overridden: false, cueLevel: 3, cueLabel: 'Independent', timeToFirstInteraction: null, timeToCompletion: 4000, misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 150_000 },
              { stepId: 'dc-step3', score: 2, automatedScore: 2, overridden: false, cueLevel: 3, cueLabel: 'Independent', timeToFirstInteraction: null, timeToCompletion: 4000, misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 100_000 },
            ],
            openEndedResponse: 'done', totalTime: 200_000, startTime: now - 300_000, endTime: now - 100_000,
            errorsByType: { navigation: 0, targeting: 0, sequencing: 0, attention: 0, abandonment: 0 },
            subtotalScore: 9, maxPossibleScore: 9, independentStepsPercentage: 100,
          },
          {
            moduleId: 'ehr', difficultyMode: 'simple',
            stepResults: [
              { stepId: 'ehr-step1', score: 2, automatedScore: 2, overridden: false, cueLevel: 3, cueLabel: 'Independent', timeToFirstInteraction: null, timeToCompletion: 4000, misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 90_000 },
              { stepId: 'ehr-step2', score: 2, automatedScore: 2, overridden: false, cueLevel: 3, cueLabel: 'Independent', timeToFirstInteraction: null, timeToCompletion: 4000, misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 60_000 },
              { stepId: 'ehr-step3', score: 2, automatedScore: 2, overridden: false, cueLevel: 3, cueLabel: 'Independent', timeToFirstInteraction: null, timeToCompletion: 4000, misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 30_000 },
            ],
            openEndedResponse: 'done', totalTime: 70_000, startTime: now - 100_000, endTime: now,
            errorsByType: { navigation: 0, targeting: 0, sequencing: 0, attention: 0, abandonment: 0 },
            subtotalScore: 9, maxPossibleScore: 9, independentStepsPercentage: 100,
          },
        ],
      };
      localStorage.setItem('eadl_assessment_progress', JSON.stringify({ session, savedAt: new Date().toISOString() }));
    }, ALICE);

    // Resume the in-progress session so allDone state appears
    await page.reload();
    // Resume prompt appears — resume the session
    const resumeBtn = page.getByRole('button', { name: /resume/i });
    if (await resumeBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await resumeBtn.click();
    }

    // The module overview should now show "All Done!" with the "New Rehab Session" button
    await expect(page.getByRole('button', { name: /new rehab session/i })).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /new rehab session/i }).click();

    // BaselineSessionPicker opens — Bob's session must NOT appear
    await expect(page.getByText(/personalize|baseline|previous session/i).first()).toBeVisible({ timeout: 5000 });
    await expect(page.getByText(BOB)).not.toBeVisible();
  });
});

// ── Dashboard patient filter isolation ───────────────────────────────────────

test.describe('Dashboard patient filter isolation', () => {
  test.beforeEach(async ({ page }) => {
    failOnPageError(page);
    await bypassFontSizeSetup(page);
    await mockApiSessions(page);
  });

  test("filtering by Alice's code shows only Alice's sessions", async ({ page }) => {
    await page.goto('/dashboard');
    await seedSessions(page, [makeSession('alice-s1', ALICE), makeSession('bob-s1', BOB)]);
    await page.reload();

    // Select Alice in the participant filter
    await page.locator('select').first().selectOption(ALICE);

    // Header should show Alice
    await expect(page.getByText(`Participant ${ALICE}`)).toBeVisible();
    // Bob must not appear in header
    await expect(page.getByText(`Participant ${BOB}`)).not.toBeVisible();
  });

  test("filtering by Bob's code shows only Bob's sessions", async ({ page }) => {
    await page.goto('/dashboard');
    await seedSessions(page, [makeSession('alice-s1', ALICE), makeSession('bob-s1', BOB)]);
    await page.reload();

    await page.locator('select').first().selectOption(BOB);

    await expect(page.getByText(`Participant ${BOB}`)).toBeVisible();
    await expect(page.getByText(`Participant ${ALICE}`)).not.toBeVisible();
  });

  test('old sessions without patientCode are displayed by participantId', async ({ page }) => {
    const oldSession = makeCompletedSession({ id: 'old-1', participantId: 'P-OLD' });
    // No patientCode set — legacy session
    await page.goto('/dashboard');
    await seedSessions(page, [oldSession]);
    await page.reload();
    await expect(page.getByText('Participant P-OLD')).toBeVisible();
  });
});
