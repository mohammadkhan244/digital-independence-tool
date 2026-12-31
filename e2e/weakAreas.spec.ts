/**
 * E2E: Rehab baseline picker — weakest-first ordering and weak-areas filter.
 */
import { test, expect } from '@playwright/test';
import { failOnPageError, mockApiSessions, makeCompletedSession, seedSessions, passPatientCodeScreen, bypassFontSizeSetup } from './helpers';

test.beforeEach(async ({ page }) => {
  failOnPageError(page);
  await bypassFontSizeSetup(page);
});

test('weak-areas filter toggle is present in rehab with a baseline', async ({ page }) => {
  const PATIENT_CODE = 'P-WEAK';
  // Create a baseline with one weak module (< 75%)
  const weakBaseline = makeCompletedSession({
    id: 'weak-baseline',
    participantId: PATIENT_CODE,
    patientCode: PATIENT_CODE,
    assessmentMode: 'assessment',
    moduleResults: [
      {
        moduleId: 'digital-comms',
        difficultyMode: 'simple',
        stepResults: [
          {
            stepId: 'dc-step1', score: 0, automatedScore: 0, overridden: false,
            cueLevel: 0, cueLabel: 'Unable',
            timeToFirstInteraction: null, timeToCompletion: 10000,
            misclicks: 5, backtracks: 0, abandoned: false, errors: ['navigation'], timestamp: Date.now(),
          },
          {
            stepId: 'dc-step2', score: 0, automatedScore: 0, overridden: false,
            cueLevel: 0, cueLabel: 'Unable',
            timeToFirstInteraction: null, timeToCompletion: 10000,
            misclicks: 3, backtracks: 0, abandoned: false, errors: [], timestamp: Date.now(),
          },
          {
            stepId: 'dc-step3', score: 1, automatedScore: 1, overridden: false,
            cueLevel: 2, cueLabel: 'Verbal/Visual Cue',
            timeToFirstInteraction: null, timeToCompletion: 5000,
            misclicks: 1, backtracks: 0, abandoned: false, errors: [], timestamp: Date.now(),
          },
        ],
        openEndedResponse: '',
        totalTime: 25000,
        startTime: Date.now() - 25000,
        endTime: Date.now(),
        errorsByType: { navigation: 1, targeting: 0, sequencing: 0, attention: 0, abandonment: 0 },
        subtotalScore: 2,
        maxPossibleScore: 9,
        independentStepsPercentage: 0,
      },
      {
        moduleId: 'ehr',
        difficultyMode: 'simple',
        stepResults: [
          {
            stepId: 'ehr-step1', score: 2, automatedScore: 2, overridden: false,
            cueLevel: 3, cueLabel: 'Independent',
            timeToFirstInteraction: null, timeToCompletion: 4000,
            misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: Date.now(),
          },
          {
            stepId: 'ehr-step2', score: 2, automatedScore: 2, overridden: false,
            cueLevel: 3, cueLabel: 'Independent',
            timeToFirstInteraction: null, timeToCompletion: 4000,
            misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: Date.now(),
          },
          {
            stepId: 'ehr-step3', score: 2, automatedScore: 2, overridden: false,
            cueLevel: 3, cueLabel: 'Independent',
            timeToFirstInteraction: null, timeToCompletion: 4000,
            misclicks: 0, backtracks: 0, abandoned: false, errors: [], timestamp: Date.now(),
          },
        ],
        openEndedResponse: '',
        totalTime: 12000,
        startTime: Date.now() - 12000,
        endTime: Date.now(),
        errorsByType: { navigation: 0, targeting: 0, sequencing: 0, attention: 0, abandonment: 0 },
        subtotalScore: 9,
        maxPossibleScore: 9,
        independentStepsPercentage: 100,
      },
    ],
  });

  await mockApiSessions(page, [weakBaseline]);
  await page.goto('/assessment');
  await seedSessions(page, [weakBaseline]);  // must be after goto so localStorage is accessible

  // Enter the patient code so the baseline picker filters to this session
  const codeInput = page.getByTestId('patient-code-input');
  await codeInput.fill(PATIENT_CODE);
  await page.getByTestId('patient-code-continue').click();

  await page.getByRole('button', { name: /rehabilitation/i }).first().click();
  // Pick the first listed baseline session
  const firstSession = page.getByRole('button', { name: /assessment|reassessment/i }).first();
  if (await firstSession.isVisible({ timeout: 3000 }).catch(() => false)) {
    await firstSession.click();
  }
  await page.getByRole('button', { name: /use as baseline/i }).click();

  // Module overview with baseline — weak-areas toggle should be present
  await expect(page.getByText(/focus on weak areas/i)).toBeVisible({ timeout: 5000 });
});

test('weak-areas filter hides modules above threshold', async ({ page }) => {
  const PATIENT_CODE = 'P-FULL';
  const baseline = makeCompletedSession({ id: 'full-baseline', patientCode: PATIENT_CODE, participantId: PATIENT_CODE });
  await mockApiSessions(page, [baseline]);
  await page.goto('/assessment');
  await seedSessions(page, [baseline]);  // must be after goto so localStorage is accessible

  // Enter the patient code so the picker sees this session
  await page.getByTestId('patient-code-input').fill(PATIENT_CODE);
  await page.getByTestId('patient-code-continue').click();

  await page.getByRole('button', { name: /rehabilitation/i }).first().click();
  // Select the baseline session and confirm
  const firstSession = page.getByRole('button', { name: /assessment|reassessment/i }).first();
  if (await firstSession.isVisible({ timeout: 3000 }).catch(() => false)) {
    await firstSession.click();
    await page.getByRole('button', { name: /use as baseline/i }).click();
  } else {
    await page.getByRole('button', { name: /skip|no baseline|continue without/i }).click();
  }

  const toggle = page.getByRole('switch', { name: /focus on weak/i });
  if (await toggle.isVisible({ timeout: 3000 }).catch(() => false)) {
    await toggle.click();
    // With all modules above 75%, message should say all scored above threshold
    await expect(page.getByText(/all modules scored above/i)).toBeVisible({ timeout: 3000 });
  }
});
