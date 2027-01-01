/**
 * E2E: Patient isolation — two patients' histories must never mix.
 *
 * Tests:
 *   • Rehab entry via ModeSelection: picker only shows the entered code's sessions
 *   • Rehab entry via "New Rehab Session" after completion: same isolation
 *   • After Skip (no code): picker shows nothing, never everyone's history
 *   • Dashboard patient filter: each code sees only its own sessions
 *
 * Session counts differ per patient to prove the count itself is verified:
 *   Alice → alice-s1, alice-s2  (2 sessions)
 *   Bob   → bob-s1              (1 session)
 */
import { test, expect } from '@playwright/test';
import {
  failOnPageError,
  mockApiSessions,
  makeCompletedSession,
  makeMixedScoreSession,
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

  test("Alice's rehab picker shows only Alice's sessions (2 rows, exact IDs)", async ({ page }) => {
    await page.goto('/assessment');
    // Alice has 2 sessions, Bob has 1 — counts must differ so a broken filter is detectable
    await seedSessions(page, [
      makeSession('alice-s1', ALICE),
      makeSession('alice-s2', ALICE),
      makeSession('bob-s1', BOB),
    ]);
    await page.reload();

    await page.getByTestId('patient-code-input').fill(ALICE);
    await page.getByTestId('patient-code-continue').click();
    await page.getByTestId('mode-btn-rehabilitation').click();

    // Wait for picker rows then assert exact count and IDs
    await expect(page.locator('[data-testid="baseline-session-row"]').first()).toBeVisible();
    await expect(page.locator('[data-testid="baseline-session-row"]')).toHaveCount(2);
    await expect(page.locator('[data-session-id="alice-s1"]')).toBeVisible();
    await expect(page.locator('[data-session-id="alice-s2"]')).toBeVisible();
    await expect(page.locator('[data-session-id="bob-s1"]')).not.toBeVisible();
    await expect(page.getByText(BOB)).not.toBeVisible();
  });

  test("Bob's rehab picker shows only Bob's session (1 row, exact ID)", async ({ page }) => {
    await page.goto('/assessment');
    await seedSessions(page, [
      makeSession('alice-s1', ALICE),
      makeSession('alice-s2', ALICE),
      makeSession('bob-s1', BOB),
    ]);
    await page.reload();

    await page.getByTestId('patient-code-input').fill(BOB);
    await page.getByTestId('patient-code-continue').click();
    await page.getByTestId('mode-btn-rehabilitation').click();

    await expect(page.locator('[data-testid="baseline-session-row"]').first()).toBeVisible();
    await expect(page.locator('[data-testid="baseline-session-row"]')).toHaveCount(1);
    await expect(page.locator('[data-session-id="bob-s1"]')).toBeVisible();
    await expect(page.locator('[data-session-id="alice-s1"]')).not.toBeVisible();
    await expect(page.locator('[data-session-id="alice-s2"]')).not.toBeVisible();
    await expect(page.getByText(ALICE)).not.toBeVisible();
  });

  test('after Skip: picker shows nothing, not all sessions', async ({ page }) => {
    await page.goto('/assessment');
    await seedSessions(page, [
      makeSession('alice-s1', ALICE),
      makeSession('alice-s2', ALICE),
      makeSession('bob-s1', BOB),
    ]);
    await page.reload();

    await passPatientCodeScreen(page);
    await page.getByTestId('mode-btn-rehabilitation').click();

    // No session rows at all — just the empty state message
    await expect(page.locator('[data-testid="baseline-session-row"]')).toHaveCount(0);
    await expect(page.getByText(ALICE)).not.toBeVisible();
    await expect(page.getByText(BOB)).not.toBeVisible();
    await expect(page.getByText(/no patient code entered/i)).toBeVisible();
  });

  test('picker shows exact 50% score for Alice mixed-score session', async ({ page }) => {
    // Display test (seeded session): verifies the picker renders a non-100% score correctly.
    // makeMixedScoreSession produces DC=78%, EHR=22%, overall=50% exactly.
    const mixed = makeMixedScoreSession({ id: 'alice-mixed-01', patientCode: ALICE, participantId: ALICE });
    await page.goto('/assessment');
    await seedSessions(page, [mixed]);
    await page.reload();

    await page.getByTestId('patient-code-input').fill(ALICE);
    await page.getByTestId('patient-code-continue').click();
    await page.getByTestId('mode-btn-rehabilitation').click();

    await expect(page.locator('[data-testid="baseline-session-row"]')).toHaveCount(1);
    await expect(page.locator('[data-session-id="alice-mixed-01"]')).toBeVisible();
    // Overall score pill must read exactly 50%
    await expect(page.locator('[data-session-id="alice-mixed-01"]')).toContainText('50%');
    // Module badges must not claim 100%
    await expect(page.locator('[data-session-id="alice-mixed-01"]')).not.toContainText('100%');
  });
});

// ── "New Rehab Session" entry after completion ────────────────────────────────

test.describe('"New Rehab Session" baseline picker isolation', () => {
  test.beforeEach(async ({ page }) => {
    failOnPageError(page);
    await bypassFontSizeSetup(page);
    await mockApiSessions(page);
  });

  test('picker opened from "New Rehab Session" uses same patient code, shows exact IDs, hides other patients', async ({ page }) => {
    test.setTimeout(60_000);

    await page.goto('/assessment');
    // Alice has 2 sessions, Bob has 1 — picker must show only Alice's 2
    await seedSessions(page, [
      makeSession('alice-s1', ALICE),
      makeSession('alice-s2', ALICE),
      makeSession('bob-s1', BOB),
    ]);
    await page.reload();

    await page.getByTestId('patient-code-input').fill(ALICE);
    await page.getByTestId('patient-code-continue').click();
    await page.getByTestId('mode-btn-assessment').click();

    // Inject a fully-completed in-progress session so allDone branch fires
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

    await page.reload();
    const resumeBtn = page.getByRole('button', { name: /resume/i });
    if (await resumeBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await resumeBtn.click();
    }

    await expect(page.getByRole('button', { name: /new rehab session/i })).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /new rehab session/i }).click();

    // Picker opens — must show Alice's 2 sessions only
    await expect(page.locator('[data-testid="baseline-session-row"]').first()).toBeVisible({ timeout: 5000 });
    await expect(page.locator('[data-testid="baseline-session-row"]')).toHaveCount(2);
    await expect(page.locator('[data-session-id="alice-s1"]')).toBeVisible();
    await expect(page.locator('[data-session-id="alice-s2"]')).toBeVisible();
    await expect(page.locator('[data-session-id="bob-s1"]')).not.toBeVisible();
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
    await seedSessions(page, [
      makeSession('alice-s1', ALICE),
      makeSession('alice-s2', ALICE),
      makeSession('bob-s1', BOB),
    ]);
    await page.reload();

    await page.locator('select').first().selectOption(ALICE);

    await expect(page.getByText(`Participant ${ALICE}`)).toBeVisible();
    await expect(page.getByText(`Participant ${BOB}`)).not.toBeVisible();
  });

  test("filtering by Bob's code shows only Bob's sessions", async ({ page }) => {
    await page.goto('/dashboard');
    await seedSessions(page, [
      makeSession('alice-s1', ALICE),
      makeSession('alice-s2', ALICE),
      makeSession('bob-s1', BOB),
    ]);
    await page.reload();

    await page.locator('select').first().selectOption(BOB);

    await expect(page.getByText(`Participant ${BOB}`)).toBeVisible();
    await expect(page.getByText(`Participant ${ALICE}`)).not.toBeVisible();
  });

  test('old sessions without patientCode are displayed by participantId', async ({ page }) => {
    const oldSession = makeCompletedSession({ id: 'old-1', participantId: 'P-OLD' });
    await page.goto('/dashboard');
    await seedSessions(page, [oldSession]);
    await page.reload();
    await expect(page.getByText('Participant P-OLD')).toBeVisible();
  });
});
