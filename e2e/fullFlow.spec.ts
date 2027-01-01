/**
 * E2E: Full module flows — complete both modules end-to-end in each mode.
 *
 * Tests:
 *   • Assessment: both modules, verify scores reach dashboard
 *   • Rehabilitation: all 4 cues, Unable path, manual Complex switch
 *   • Reassessment: both modules, alternate content verified
 */
import { test, expect, Page } from '@playwright/test';
import type { AssessmentSession } from '../src/types/assessment';
import {
  failOnPageError,
  mockApiSessions,
  passPatientCodeScreen,
  bypassFontSizeSetup,
} from './helpers';

// ── Shared helpers ────────────────────────────────────────────────────────────

/** Wait for and click the "Accept & Continue" button after simulator fires. */
async function acceptScore(page: Page) {
  await expect(page.getByRole('button', { name: /accept.*continue/i })).toBeVisible({ timeout: 8000 });
  await page.getByRole('button', { name: /accept.*continue/i }).click();
}

/** After a module ends: dismiss congrats + submit empty open-ended answer. */
async function dismissModuleComplete(page: Page) {
  await expect(page.getByRole('button', { name: /answer question/i })).toBeVisible({ timeout: 8000 });
  await page.getByRole('button', { name: /answer question/i }).click();
  // Open-ended question: click Continue without typing
  await expect(page.getByRole('button', { name: /continue/i }).first()).toBeVisible({ timeout: 5000 });
  await page.getByRole('button', { name: /continue/i }).first().click();
}

/** Complete DC Step 1 (assessment): Messages → Emma → send message. */
async function completeDCStep1(page: Page) {
  // Click Messages in dock (home screen)
  await page.locator('#dock-messages').click();
  // Contact list: tap Emma (Daughter)
  await page.getByText(/Emma \(Daughter\)/i).first().click();
  // Conversation: type message mentioning appointment
  const input = page.getByPlaceholder(/type your message/i).first();
  await input.fill('Appointment is at 2pm today');
  await input.press('Enter');
}

/** Complete DC Step 2 (assessment): Gmail → Dr. Patel email → reply → send. */
async function completeDCStep2(page: Page) {
  // Gmail inbox shows; tap the target email
  await page.getByText(/Dr\. Patel|Patel'?s Office/i).first().click();
  // Thread view: tap Reply
  await page.getByRole('button', { name: /reply/i }).first().click();
  // Compose: type reply
  await page.getByPlaceholder(/Compose email|Type your reply/i).fill("I'll confirm my attendance.");
  // Send
  await page.getByRole('button', { name: /send/i }).first().click();
}

/** Complete DC Step 3 (assessment): Telehealth mute button. */
async function completeDCStep3(page: Page) {
  await page.getByTestId('telehealth-mute-btn').click();
}

/** Complete EHR Step 1 (assessment): Results → CBC. */
async function completeEHRStep1(page: Page) {
  await page.getByText(/Complete Blood Count \(CBC\)/i).first().click();
}

/** Complete EHR Step 2 (assessment): Appointments → expand card. */
async function completeEHRStep2(page: Page) {
  // Appointment card — click to expand
  await page.getByText(/Dr\. Sarah Patel/i).first().click();
}

/** Complete EHR Step 3 (assessment): Messages → New Message → send. */
async function completeEHRStep3(page: Page) {
  await page.getByRole('button', { name: /new message/i }).click();
  await page.getByPlaceholder(/Type your message/i).fill('Question about my medication');
  await page.getByRole('button', { name: /send/i }).last().click();
}

/** Override the auto-detected score: click "Override Score" then the target cue card. */
async function overrideScore(page: Page, cueLabelRegex: RegExp) {
  await expect(page.getByRole('button', { name: /override score/i })).toBeVisible({ timeout: 8000 });
  await page.getByRole('button', { name: /override score/i }).click();
  await expect(page.getByText(/select the correct cue level/i)).toBeVisible({ timeout: 3000 });
  await page.getByRole('button', { name: cueLabelRegex }).first().click();
  // Wait for the panel to advance before caller proceeds to the next step
  await expect(page.getByRole('button', { name: /override score/i })).not.toBeVisible({ timeout: 5000 });
}

// ── Assessment full flow ──────────────────────────────────────────────────────

test.describe('Assessment — full flow (both modules)', () => {
  test.beforeEach(async ({ page }) => {
    failOnPageError(page);
    await bypassFontSizeSetup(page);
    await mockApiSessions(page);
    await page.goto('/assessment');
    await passPatientCodeScreen(page);
  });

  test('completes DC and EHR with mixed cue overrides and saves exact 83% score', async ({ page }) => {
    test.setTimeout(120_000);
    //
    // Score plan (cueLevel per step, max=3 each):
    //   DC  s1=3 (accept)   s2=1 (override Demonstration)   s3=3 (accept Auto-detected) → 7/9
    //   EHR s1=3 (accept)   s2=2 (override Verbal/Visual)   s3=3 (accept Auto-detected) → 8/9
    //   Overall: (3+1+3+3+2+3) / (3×6) = 15/18 = 83.33% → toFixed(0) = "83"
    //
    await page.getByTestId('mode-btn-assessment').click();
    await page.getByText(/digital communications/i).first().click();

    // DC Step 1 — accept automated score (cueLevel 3 Independent)
    await completeDCStep1(page);
    await acceptScore(page);

    // DC Step 2 — override to Demonstration (cueLevel 1)
    await completeDCStep2(page);
    await overrideScore(page, /demonstration/i);

    // DC Step 3 — key prop resets ScoringPanel; auto-detect fires → assert "Auto-detected"
    await completeDCStep3(page);
    await expect(page.getByText(/auto-detected/i).first()).toBeVisible({ timeout: 8000 });
    await acceptScore(page);

    await dismissModuleComplete(page);
    await page.getByText(/patient portal/i).first().click();

    // EHR Step 1 — accept (cueLevel 3 Independent)
    await completeEHRStep1(page);
    await acceptScore(page);

    // EHR Step 2 — override to Verbal/Visual Cue (cueLevel 2)
    await completeEHRStep2(page);
    await overrideScore(page, /verbal.visual/i);

    // EHR Step 3 — key prop resets ScoringPanel; auto-detect fires → assert "Auto-detected"
    await completeEHRStep3(page);
    await expect(page.getByText(/auto-detected/i).first()).toBeVisible({ timeout: 8000 });
    await acceptScore(page);

    await dismissModuleComplete(page);
    await expect(page.getByText(/DIAL Results/i)).toBeVisible({ timeout: 10_000 });

    // Verify saved cue levels in localStorage before checking the display
    const sessionsA = await page.evaluate<AssessmentSession[]>(() => {
      const raw = localStorage.getItem('eadl_all_sessions');
      return raw ? JSON.parse(raw) : [];
    });
    const sA = sessionsA[sessionsA.length - 1];
    const dcA = sA.moduleResults[0].stepResults;
    const ehrA = sA.moduleResults[1].stepResults;
    expect(dcA[0].cueLevel).toBe(3); // accept → Independent
    expect(dcA[1].cueLevel).toBe(1); // override → Demonstration
    expect(dcA[2].cueLevel).toBe(3); // accept → Independent
    expect(ehrA[0].cueLevel).toBe(3); // accept → Independent
    expect(ehrA[1].cueLevel).toBe(2); // override → Verbal/Visual Cue
    expect(ehrA[2].cueLevel).toBe(3); // accept → Independent

    // Exact dashboard percentage: 15/18 = 83.33% → "83"
    await expect(page.getByText('83%').first()).toBeVisible();
  });

  test('marks Unable on step 1 before task completion, records cueLevel=0 abandoned=true, step 2 opens', async ({ page }) => {
    test.setTimeout(60_000);

    await page.getByTestId('mode-btn-assessment').click();
    await page.getByText(/digital communications/i).first().click();

    // Patient has not touched the simulator at all — cue cards are locked
    // The "Mark Unable" button must be visible and enabled regardless
    await expect(page.getByRole('button', { name: /mark unable/i })).toBeVisible({ timeout: 5000 });
    await page.getByRole('button', { name: /mark unable/i }).click();

    // Confirmation dialog
    await expect(page.getByRole('alertdialog')).toBeVisible({ timeout: 3000 });
    await page.getByRole('alertdialog').getByRole('button', { name: /mark unable/i }).click();

    // Step 1 saved: cueLevel=0, cueLabel='Unable', abandoned=true
    const progress = await page.evaluate(() => {
      const raw = localStorage.getItem('eadl_assessment_progress');
      return raw ? JSON.parse(raw) : null;
    });
    expect(progress).not.toBeNull();
    const step1 = progress.session.moduleResults[0].stepResults[0];
    expect(step1.cueLevel).toBe(0);
    expect(step1.cueLabel).toBe('Unable');
    expect(step1.abandoned).toBe(true);

    // Step 2 opens normally
    await expect(page.getByText(/step 2 of/i).first()).toBeVisible({ timeout: 5000 });
  });

  test('completes DC and EHR modules, then reaches dashboard with scores', async ({ page }) => {
    test.setTimeout(90_000);

    // ── Enter assessment mode ──
    await page.getByTestId('mode-btn-assessment').click();

    // ── Digital Communications module ──
    await page.getByText(/digital communications/i).first().click();

    // Step 1
    await completeDCStep1(page);
    await acceptScore(page);

    // Step 2
    await completeDCStep2(page);
    await acceptScore(page);

    // Step 3
    await completeDCStep3(page);
    await acceptScore(page);

    await dismissModuleComplete(page);

    // ── Patient Portal / EHR module ──
    await page.getByText(/patient portal/i).first().click();

    // Step 1
    await completeEHRStep1(page);
    await acceptScore(page);

    // Step 2
    await completeEHRStep2(page);
    await acceptScore(page);

    // Step 3
    await completeEHRStep3(page);
    await acceptScore(page);

    await dismissModuleComplete(page);

    // Both modules done — navigate to dashboard

    // Dashboard should show results
    await expect(page.getByText(/DIAL Results/i)).toBeVisible({ timeout: 10_000 });
    // Exact score: ScoringPanel infers cueLevel=3 from score=2 → 18/18 = 100%
    await expect(page.getByText('100%').first()).toBeVisible();
  });
});

// ── Rehabilitation full flow ──────────────────────────────────────────────────

test.describe('Rehabilitation — cues, Unable, and Complex switch', () => {
  test.beforeEach(async ({ page }) => {
    failOnPageError(page);
    await bypassFontSizeSetup(page);
    await mockApiSessions(page);
    await page.goto('/assessment');
    await passPatientCodeScreen(page);
    await page.getByTestId('mode-btn-rehabilitation').click();
    // Skip baseline
    const skipBtn = page.getByRole('button', { name: /skip|no baseline|continue without/i });
    if (await skipBtn.isVisible({ timeout: 3000 }).catch(() => false)) await skipBtn.click();
    // Enter DC module
    await page.getByText(/digital communications/i).first().click();
  });

  test('all 4 cues appear in sequence: Verbal → Visual → Demo → Step-by-Step', async ({ page }) => {
    // Cue 1 — Verbal
    await expect(page.getByRole('button', { name: /verbal cue/i })).toBeVisible();
    await page.getByRole('button', { name: /verbal cue/i }).click();
    await expect(page.getByText(/1 cue/i).first()).toBeVisible();

    // Cue 2 — Visual Highlight
    await expect(page.getByRole('button', { name: /visual highlight/i })).toBeVisible();
    await page.getByRole('button', { name: /visual highlight/i }).click();
    await expect(page.getByText(/2 cues/i).first()).toBeVisible();

    // Cue 3 — Demonstration
    await expect(page.getByRole('button', { name: /demonstration/i })).toBeVisible();
    await page.getByRole('button', { name: /demonstration/i }).click();
    await expect(page.getByText(/3 cues/i).first()).toBeVisible();

    // Cue 4 — Step-by-Step
    await expect(page.getByRole('button', { name: /step.by.step/i })).toBeVisible();
    await page.getByRole('button', { name: /step.by.step/i }).click();
    await expect(page.getByText(/4 cues/i).first()).toBeVisible();

    // After 4 cues: Mark Unable button appears (all cues given)
    await expect(page.getByRole('button', { name: /mark unable/i })).toBeVisible();
  });

  test('Unable path: Mark Unable records the step and advances', async ({ page }) => {
    // Give all 4 cues
    for (let i = 0; i < 4; i++) {
      const btn = page.getByRole('button', {
        name: /(verbal cue|visual highlight|demonstration|step.by.step)/i,
      });
      if (await btn.isVisible({ timeout: 3000 }).catch(() => false)) {
        await btn.click();
      }
    }
    // Mark Unable
    await page.getByRole('button', { name: /mark unable/i }).click();
    // Should advance: step 2 instruction visible or cue count resets
    await expect(page.getByText(/step 2 of/i).first()).toBeVisible({ timeout: 5000 });
  });

  test('completing step independently: Completed button in TherapistPanel', async ({ page }) => {
    // Complete the simulator task (DC step 1) without giving any cues
    await completeDCStep1(page);
    // Therapist panel should now show "Completed" button
    await expect(page.getByTestId('rehab-completed-btn')).toBeVisible({ timeout: 5000 });
    await page.getByTestId('rehab-completed-btn').click();
    // Advance to step 2
    await expect(page.getByText(/step 2 of/i).first()).toBeVisible({ timeout: 5000 });
  });

  test('manual Complex switch: difficulty toggle changes label', async ({ page }) => {
    // Difficulty toggle is visible in rehab mode
    const toggle = page.getByRole('button', { name: /simple|complex/i }).first();
    await expect(toggle).toBeVisible();
    await expect(toggle).toContainText(/simple/i);

    // Click to switch to Complex
    await toggle.click();
    await expect(toggle).toContainText(/complex/i);

    // Switch back
    await toggle.click();
    await expect(toggle).toContainText(/simple/i);
  });

  test('completing all DC steps independently triggers Complex upgrade', async ({ page }) => {
    test.setTimeout(60_000);

    // Step 1 — independent (no cues)
    await completeDCStep1(page);
    await expect(page.getByTestId('rehab-completed-btn')).toBeVisible({ timeout: 8000 });
    await page.getByTestId('rehab-completed-btn').click();

    // Step 2 — independent
    await completeDCStep2(page);
    await expect(page.getByTestId('rehab-completed-btn')).toBeVisible({ timeout: 8000 });
    await page.getByTestId('rehab-completed-btn').click();

    // Step 3 — independent
    await completeDCStep3(page);
    await expect(page.getByTestId('rehab-completed-btn')).toBeVisible({ timeout: 8000 });
    await page.getByTestId('rehab-completed-btn').click();

    // Module complete: dismiss
    await dismissModuleComplete(page);

    await page.getByRole('button', { name: /continue — patient portal/i }).click();
    // On module overview after DC: difficulty toggle should show "Complex"
    // (adaptive upgrade fires when ≥80% independent and ≤2 errors)
    const toggle = page.getByRole('button', { name: /complex/i }).first();
    await expect(toggle).toBeVisible({ timeout: 5000 });
  });

  test('completes both modules with 0/1/3/Unable cues and saves exact 61% score', async ({ page }) => {
    test.setTimeout(120_000);
    //
    // computeRehabCueResult: 0 cues→3, 1–2 cues→2, 3–4 cues→1; Unable explicit→0
    //   DC  s1=3 (0 cues)   s2=2 (1 cue)   s3=1 (3 cues) → 6/9 = 67%
    //   EHR s1=0 (Unable)   s2=3 (0 cues)  s3=2 (1 cue)  → 5/9 = 56%
    //   Overall: (3+2+1+0+3+2) / (3×6) = 11/18 = 61.11% → toFixed(0) = "61"
    //
    // DC module started by beforeEach

    // DC Step 1 — 0 cues → Independent (cueLevel 3)
    await completeDCStep1(page);
    await expect(page.getByTestId('rehab-completed-btn')).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('rehab-completed-btn').click();

    // DC Step 2 — 1 cue (Verbal) → Verbal/Visual (cueLevel 2)
    await page.getByRole('button', { name: /verbal cue/i }).click();
    await completeDCStep2(page);
    await expect(page.getByTestId('rehab-completed-btn')).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('rehab-completed-btn').click();

    // DC Step 3 — 3 cues (Verbal+Visual+Demo) → Demonstration (cueLevel 1)
    await page.getByRole('button', { name: /verbal cue/i }).click();
    await page.getByRole('button', { name: /visual highlight/i }).click();
    await page.getByRole('button', { name: /demonstration/i }).click();
    await completeDCStep3(page);
    await expect(page.getByTestId('rehab-completed-btn')).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('rehab-completed-btn').click();

    await dismissModuleComplete(page);
    await page.getByText(/patient portal/i).first().click();

    // EHR Step 1 — all 4 cues → Mark Unable (cueLevel 0; no simulator interaction)
    await page.getByRole('button', { name: /verbal cue/i }).click();
    await page.getByRole('button', { name: /visual highlight/i }).click();
    await page.getByRole('button', { name: /demonstration/i }).click();
    await page.getByRole('button', { name: /step.by.step/i }).click();
    await page.getByRole('button', { name: /mark unable/i }).click();
    await expect(page.getByText(/step 2 of/i).first()).toBeVisible({ timeout: 5000 });

    // EHR Step 2 — 0 cues → Independent (cueLevel 3)
    await completeEHRStep2(page);
    await expect(page.getByTestId('rehab-completed-btn')).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('rehab-completed-btn').click();

    // EHR Step 3 — 1 cue (Verbal) → Verbal/Visual (cueLevel 2)
    await page.getByRole('button', { name: /verbal cue/i }).click();
    await completeEHRStep3(page);
    await expect(page.getByTestId('rehab-completed-btn')).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('rehab-completed-btn').click();

    await dismissModuleComplete(page);
    await expect(page.getByText(/DIAL Results/i)).toBeVisible({ timeout: 10_000 });

    // Verify saved cue levels
    const sessionsR = await page.evaluate<AssessmentSession[]>(() => {
      const raw = localStorage.getItem('eadl_all_sessions');
      return raw ? JSON.parse(raw) : [];
    });
    const sR = sessionsR[sessionsR.length - 1];
    const dcR = sR.moduleResults[0].stepResults;
    const ehrR = sR.moduleResults[1].stepResults;
    expect(dcR[0].cueLevel).toBe(3); // 0 cues → Independent
    expect(dcR[1].cueLevel).toBe(2); // 1 cue  → Verbal/Visual
    expect(dcR[2].cueLevel).toBe(1); // 3 cues → Demonstration
    expect(ehrR[0].cueLevel).toBe(0); // Unable (4 cues + Mark Unable)
    expect(ehrR[1].cueLevel).toBe(3); // 0 cues → Independent
    expect(ehrR[2].cueLevel).toBe(2); // 1 cue  → Verbal/Visual

    // Exact dashboard percentage: 11/18 = 61.11% → "61"
    await expect(page.getByText('61%').first()).toBeVisible();
  });

  test('completes BOTH modules independently and shows exact 100% score', async ({ page }) => {
    test.setTimeout(120_000);

    async function rehabStep(action: () => Promise<void>) {
      await action();
      await expect(page.getByTestId('rehab-completed-btn')).toBeVisible({ timeout: 10_000 });
      await page.getByTestId('rehab-completed-btn').click();
    }

    // ── DC module (started in beforeEach) ──
    await rehabStep(() => completeDCStep1(page));
    await rehabStep(() => completeDCStep2(page));
    await rehabStep(() => completeDCStep3(page));
    await dismissModuleComplete(page);

    // ── EHR module ──
    await page.getByText(/patient portal/i).first().click();
    await rehabStep(() => completeEHRStep1(page));
    await rehabStep(() => completeEHRStep2(page));
    await rehabStep(() => completeEHRStep3(page));
    await dismissModuleComplete(page);

    // Dashboard — all independent (cueLevel=3), 18/18 = 100%
    await expect(page.getByText(/DIAL Results/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('100%').first()).toBeVisible();
  });
});

// ── Reassessment full flow ────────────────────────────────────────────────────

test.describe('Reassessment — full flow (both modules, alternate content)', () => {
  test.beforeEach(async ({ page }) => {
    failOnPageError(page);
    await bypassFontSizeSetup(page);
    await mockApiSessions(page);
    await page.goto('/assessment');
    await passPatientCodeScreen(page);
  });

  test('completes DC and EHR with mixed cue overrides and saves exact 72% score', async ({ page }) => {
    test.setTimeout(120_000);
    //
    // Score plan (cueLevel per step, max=3 each):
    //   DC  s1=3 (accept)   s2=0 (override Unable)          s3=3 (accept Auto-detected) → 6/9
    //   EHR s1=3 (accept)   s2=1 (override Demonstration)   s3=3 (accept Auto-detected) → 7/9
    //   Overall: (3+0+3+3+1+3) / (3×6) = 13/18 = 72.22% → toFixed(0) = "72"
    //
    await page.getByTestId('mode-btn-reassessment').click();
    await page.getByText(/digital communications/i).first().click();

    // DC Step 1 — accept (cueLevel 3 Independent)
    await page.locator('#dock-messages').click();
    await page.getByText(/Michael \(Son\)/i).first().click();
    const msgInputR = page.getByPlaceholder(/type your message/i).first();
    await msgInputR.fill('I picked up the prescription today');
    await msgInputR.press('Enter');
    await acceptScore(page);

    // DC Step 2 — override to Unable (cueLevel 0)
    await page.getByRole('button', { name: /OhioHealth Patient Services/i }).first().click();
    await page.getByRole('button', { name: /reply/i }).first().click();
    await page.getByPlaceholder(/Compose email|Type your reply/i).fill('Thank you for the summary.');
    await page.getByRole('button', { name: /send/i }).first().click();
    await overrideScore(page, /unable/i);

    // DC Step 3 — key prop resets ScoringPanel; auto-detect fires → assert "Auto-detected"
    await page.getByTestId('telehealth-camera-btn').click();
    await expect(page.getByText(/auto-detected/i).first()).toBeVisible({ timeout: 8000 });
    await acceptScore(page);

    await dismissModuleComplete(page);
    await page.getByText(/patient portal/i).first().click();

    // EHR Step 1 — accept (cueLevel 3 Independent)
    await page.getByText(/Lipid Panel/i).first().click();
    await acceptScore(page);

    // EHR Step 2 — override to Demonstration (cueLevel 1)
    await page.getByText(/Dr\. James Okafor/i).first().click();
    await overrideScore(page, /demonstration/i);

    // EHR Step 3 — key prop resets ScoringPanel; auto-detect fires → assert "Auto-detected"
    await page.getByRole('button', { name: /Nurse Coordinator/i }).first().click();
    await page.getByPlaceholder(/Type your reply/i).fill('I have a question about my refill.');
    await page.getByRole('button', { name: /send/i }).last().click();
    await expect(page.getByText(/auto-detected/i).first()).toBeVisible({ timeout: 8000 });
    await acceptScore(page);

    await dismissModuleComplete(page);
    await expect(page.getByText(/DIAL Results/i)).toBeVisible({ timeout: 10_000 });

    // Verify saved cue levels
    const sessionsRA = await page.evaluate<AssessmentSession[]>(() => {
      const raw = localStorage.getItem('eadl_all_sessions');
      return raw ? JSON.parse(raw) : [];
    });
    const sRA = sessionsRA[sessionsRA.length - 1];
    const dcRA = sRA.moduleResults[0].stepResults;
    const ehrRA = sRA.moduleResults[1].stepResults;
    expect(dcRA[0].cueLevel).toBe(3); // accept → Independent
    expect(dcRA[1].cueLevel).toBe(0); // override → Unable
    expect(dcRA[2].cueLevel).toBe(3); // accept → Independent
    expect(ehrRA[0].cueLevel).toBe(3); // accept → Independent
    expect(ehrRA[1].cueLevel).toBe(1); // override → Demonstration
    expect(ehrRA[2].cueLevel).toBe(3); // accept → Independent

    // Exact dashboard percentage: 13/18 = 72.22% → "72"
    await expect(page.getByText('72%').first()).toBeVisible();
  });

  test('reassessment DC step 1 uses Michael (Son) not Emma (Daughter)', async ({ page }) => {
    await page.getByTestId('mode-btn-reassessment').click();
    await page.getByText(/digital communications/i).first().click();
    // Instruction should reference Michael/Son
    await expect(page.getByText(/michael|son/i).first()).toBeVisible();
    await expect(page.getByText(/emma|daughter/i)).not.toBeVisible();
  });

  test('completes DC and EHR modules in reassessment, then reaches dashboard', async ({ page }) => {
    test.setTimeout(90_000);

    await page.getByTestId('mode-btn-reassessment').click();

    // ── Digital Communications module ──
    await page.getByText(/digital communications/i).first().click();

    // Step 1 (reassessment: Michael)
    await page.locator('#dock-messages').click();
    await page.getByText(/Michael \(Son\)/i).first().click();
    const msgInput = page.getByPlaceholder(/type your message/i).first();
    await msgInput.fill('I picked up the prescription today');
    await msgInput.press('Enter');
    await acceptScore(page);

    // Step 2 (reassessment: OhioHealth email)
    await page.getByRole('button', { name: /OhioHealth Patient Services/i }).first().click();
    await page.getByRole('button', { name: /reply/i }).first().click();
    await page.getByPlaceholder(/Compose email|Type your reply/i).fill('Thank you for the summary.');
    await page.getByRole('button', { name: /send/i }).first().click();
    await acceptScore(page);

    // Step 3 (reassessment: turn camera ON)
    await page.getByTestId('telehealth-camera-btn').click();
    await acceptScore(page);

    await dismissModuleComplete(page);

    // ── EHR module ──
    await page.getByText(/patient portal/i).first().click();

    // Step 1 (reassessment: Lipid Panel)
    await page.getByText(/Lipid Panel/i).first().click();
    await acceptScore(page);

    // Step 2 (reassessment: Dr. James Okafor appointment)
    await page.getByText(/Dr\. James Okafor/i).first().click();
    await acceptScore(page);

    // Step 3 (reassessment: reply to Nurse Coordinator)
    await page.getByRole('button', { name: /Nurse Coordinator/i }).first().click();
    await page.getByPlaceholder(/Type your reply/i).fill('I have a question about my refill.');
    await page.getByRole('button', { name: /send/i }).last().click();
    await acceptScore(page);

    await dismissModuleComplete(page);

    // Dashboard — exact score: ScoringPanel infers cueLevel=3 from score=2 → 18/18 = 100%
    await expect(page.getByText(/DIAL Results/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('100%').first()).toBeVisible();
  });
});
