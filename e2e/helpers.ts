import { Page } from '@playwright/test';
import { AssessmentSession } from '../src/types/assessment';

/**
 * Inject eadl_text_size into localStorage before the page loads so the
 * FontSizeSetup screen never appears during tests. Must be called before
 * every page.goto() call (addInitScript persists for all subsequent
 * navigations on the same page object).
 */
export async function bypassFontSizeSetup(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('eadl_text_size', 'normal');
  });
}

/** Seed localStorage with fake completed sessions so the dashboard has data. */
export async function seedSessions(page: Page, sessions: AssessmentSession[]) {
  await page.evaluate((data: AssessmentSession[]) => {
    localStorage.setItem('eadl_all_sessions', JSON.stringify(data));
  }, sessions);
}

/** Seed a single in-progress session (resume prompt will appear). */
export async function seedInProgress(page: Page, session: AssessmentSession) {
  await page.evaluate((s: AssessmentSession) => {
    const data = { session: s, savedAt: new Date().toISOString() };
    localStorage.setItem('eadl_assessment_progress', JSON.stringify(data));
  }, session);
}

/** Mock /api/sessions so tests don't need a real KV backend. */
export async function mockApiSessions(
  page: Page,
  sessions: AssessmentSession[] = [],
  statusCode = 200,
) {
  await page.route('**/api/sessions**', async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({
        status: statusCode,
        contentType: 'application/json',
        body: JSON.stringify({ sessions }),
      });
    } else {
      await route.fulfill({
        status: statusCode,
        contentType: 'application/json',
        body: JSON.stringify({ success: true }),
      });
    }
  });
}

/**
 * Click the Skip button on the patient-code entry step so tests can reach mode
 * selection without entering a code. The step is new as of Bug D; call this
 * immediately after every page.goto('/assessment') in test helpers.
 */
export async function passPatientCodeScreen(page: Page) {
  const skip = page.getByTestId('patient-code-skip');
  if (await skip.isVisible({ timeout: 3000 }).catch(() => false)) {
    await skip.click();
  }
}

/** Fail on any uncaught page error. */
export function failOnPageError(page: Page) {
  page.on('pageerror', (err) => {
    throw new Error(`Uncaught page error: ${err.message}`);
  });
}

/**
 * Build a completed session with a deliberately mixed (non-100%) score.
 * Score maths (all steps have score !== 'N/A', so maxPossible = 3 per step):
 *   DC  steps: cueLevel [3, 3, 1] → composite  7, max  9 → 78 %
 *   EHR steps: cueLevel [1, 1, 0] → composite  2, max  9 → 22 %
 *   Overall  :               total 9 / 18        → exactly 50 %
 */
export function makeMixedScoreSession(overrides: Partial<AssessmentSession> = {}): AssessmentSession {
  const now = Date.now();
  return {
    id: `mixed-${Math.random().toString(36).slice(2)}`,
    participantId: 'P-MIXED',
    startTime: now - 120_000,
    endTime: now,
    currentModuleIndex: 0,
    currentStepIndex: 0,
    difficultyMode: 'simple',
    adaptiveModeEnabled: true,
    eyeTrackingEnabled: false,
    assessmentMode: 'assessment',
    version: '1.0.0',
    moduleResults: [
      {
        moduleId: 'digital-comms',
        difficultyMode: 'simple',
        stepResults: [
          { stepId: 'dc-step1', score: 2, automatedScore: 2, overridden: false, cueLevel: 3, cueLabel: 'Independent', timeToFirstInteraction: null, timeToCompletion: 4000, misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 100_000 },
          { stepId: 'dc-step2', score: 2, automatedScore: 2, overridden: false, cueLevel: 3, cueLabel: 'Independent', timeToFirstInteraction: null, timeToCompletion: 5000, misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 90_000 },
          { stepId: 'dc-step3', score: 1, automatedScore: 1, overridden: false, cueLevel: 1, cueLabel: 'Verbal Cue', timeToFirstInteraction: null, timeToCompletion: 6000, misclicks: 1, backtracks: 0, abandoned: false, errors: [], timestamp: now - 80_000 },
        ],
        openEndedResponse: 'Test answer',
        totalTime: 15000,
        startTime: now - 120_000,
        endTime: now - 70_000,
        errorsByType: { navigation: 0, targeting: 0, sequencing: 0, attention: 0, abandonment: 0 },
        subtotalScore: 7,
        maxPossibleScore: 9,
        independentStepsPercentage: 67,
      },
      {
        moduleId: 'ehr',
        difficultyMode: 'simple',
        stepResults: [
          { stepId: 'ehr-step1', score: 1, automatedScore: 1, overridden: false, cueLevel: 1, cueLabel: 'Verbal Cue', timeToFirstInteraction: null, timeToCompletion: 4000, misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 65_000 },
          { stepId: 'ehr-step2', score: 1, automatedScore: 1, overridden: false, cueLevel: 1, cueLabel: 'Verbal Cue', timeToFirstInteraction: null, timeToCompletion: 5000, misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 55_000 },
          { stepId: 'ehr-step3', score: 0, automatedScore: 0, overridden: false, cueLevel: 0, cueLabel: 'Unable', timeToFirstInteraction: null, timeToCompletion: 3000, misclicks: 0, backtracks: 0, abandoned: true, errors: [], timestamp: now - 45_000 },
        ],
        openEndedResponse: 'Portal answer',
        totalTime: 15000,
        startTime: now - 70_000,
        endTime: now,
        errorsByType: { navigation: 0, targeting: 0, sequencing: 0, attention: 0, abandonment: 0 },
        subtotalScore: 2,
        maxPossibleScore: 9,
        independentStepsPercentage: 0,
      },
    ],
    ...overrides,
  };
}

/** Build a minimal completed session for seeding. */
export function makeCompletedSession(overrides: Partial<AssessmentSession> = {}): AssessmentSession {
  const now = Date.now();
  return {
    id: `seed-${Math.random().toString(36).slice(2)}`,
    participantId: 'P-SEED',
    startTime: now - 120_000,
    endTime: now,
    currentModuleIndex: 0,
    currentStepIndex: 0,
    difficultyMode: 'simple',
    adaptiveModeEnabled: true,
    eyeTrackingEnabled: false,
    assessmentMode: 'assessment',
    version: '1.0.0',
    moduleResults: [
      {
        moduleId: 'digital-comms',
        difficultyMode: 'simple',
        stepResults: [
          {
            stepId: 'dc-step1', score: 2, automatedScore: 2, overridden: false,
            cueLevel: 3, cueLabel: 'Independent',
            timeToFirstInteraction: null, timeToCompletion: 4000,
            misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 100_000,
          },
          {
            stepId: 'dc-step2', score: 2, automatedScore: 2, overridden: false,
            cueLevel: 3, cueLabel: 'Independent',
            timeToFirstInteraction: null, timeToCompletion: 5000,
            misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 90_000,
          },
          {
            stepId: 'dc-step3', score: 2, automatedScore: 2, overridden: false,
            cueLevel: 3, cueLabel: 'Independent',
            timeToFirstInteraction: null, timeToCompletion: 3000,
            misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 80_000,
          },
        ],
        openEndedResponse: 'Test answer',
        totalTime: 15000,
        startTime: now - 120_000,
        endTime: now - 70_000,
        errorsByType: { navigation: 0, targeting: 0, sequencing: 0, attention: 0, abandonment: 0 },
        subtotalScore: 9,
        maxPossibleScore: 9,
        independentStepsPercentage: 100,
      },
      {
        moduleId: 'ehr',
        difficultyMode: 'simple',
        stepResults: [
          {
            stepId: 'ehr-step1', score: 2, automatedScore: 2, overridden: false,
            cueLevel: 3, cueLabel: 'Independent',
            timeToFirstInteraction: null, timeToCompletion: 4000,
            misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 65_000,
          },
          {
            stepId: 'ehr-step2', score: 2, automatedScore: 2, overridden: false,
            cueLevel: 3, cueLabel: 'Independent',
            timeToFirstInteraction: null, timeToCompletion: 5000,
            misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 55_000,
          },
          {
            stepId: 'ehr-step3', score: 2, automatedScore: 2, overridden: false,
            cueLevel: 3, cueLabel: 'Independent',
            timeToFirstInteraction: null, timeToCompletion: 3000,
            misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: now - 45_000,
          },
        ],
        openEndedResponse: 'Portal answer',
        totalTime: 15000,
        startTime: now - 70_000,
        endTime: now,
        errorsByType: { navigation: 0, targeting: 0, sequencing: 0, attention: 0, abandonment: 0 },
        subtotalScore: 9,
        maxPossibleScore: 9,
        independentStepsPercentage: 100,
      },
    ],
    ...overrides,
  };
}
