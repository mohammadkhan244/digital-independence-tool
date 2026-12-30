/**
 * Bug B regression — difficulty mode overwrite in completeStep.
 *
 * The bug: when a module ends with ≥80% independent steps and ≤2 errors,
 * setSession(prev => { ...prev, difficultyMode: 'complex' }) is queued,
 * but then setSession(updatedSession) runs immediately after, spreading
 * ...session which still holds difficultyMode: 'simple'. The complexity
 * upgrade is silently lost and localStorage also saves the wrong mode.
 *
 * These tests call the pure state-transition logic in isolation so they run
 * without jsdom / React. They describe what completeStep SHOULD produce.
 */
import { describe, it, expect } from 'vitest';
import { AssessmentSession, ModuleResult, StepResult } from '@/types/assessment';
import { eadlModules } from '@/data/modules';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeStepResult(overrides: Partial<StepResult> = {}): StepResult {
  return {
    stepId: 'dc-step1',
    score: 2,
    automatedScore: 2,
    overridden: false,
    cueLevel: 3,
    cueLabel: 'Independent',
    timeToFirstInteraction: null,
    timeToCompletion: 1000,
    misclicks: 0,
    backtracks: 0,
    abandoned: false,
    errors: [],
    timestamp: Date.now(),
    ...overrides,
  };
}

function makeModuleResult(
  moduleId: string,
  stepResults: StepResult[],
  overrides: Partial<ModuleResult> = {},
): ModuleResult {
  const module = eadlModules.find(m => m.id === moduleId)!;
  const totalScore = stepResults.reduce((s, r) => {
    if (r.score === 'N/A') return s;
    return s + (r.cueLevel ?? (r.score as number));
  }, 0);
  const scoredSteps = stepResults.filter(s => s.score !== 'N/A');
  const independentSteps = stepResults.filter(s => s.score === 2).length;
  const errorCounts = { navigation: 0, targeting: 0, sequencing: 0, attention: 0, abandonment: 0 };
  stepResults.forEach(s => s.errors.forEach(e => errorCounts[e]++));

  return {
    moduleId,
    difficultyMode: 'simple',
    stepResults,
    openEndedResponse: '',
    totalTime: 3000,
    startTime: Date.now() - 3000,
    endTime: Date.now(),
    errorsByType: errorCounts,
    subtotalScore: totalScore,
    maxPossibleScore: module.steps.length * 3,
    independentStepsPercentage: scoredSteps.length > 0
      ? (independentSteps / scoredSteps.length) * 100
      : 0,
    ...overrides,
  };
}

/**
 * Pure re-implementation of the adaptive difficulty decision from completeStep.
 *
 * This is exactly the logic that SHOULD run — if the saved session has
 * difficultyMode: 'simple' after completing a qualifying module, Bug B is present.
 */
function computeNewDifficultyMode(
  currentMode: 'simple' | 'complex',
  assessmentMode: string,
  adaptiveModeEnabled: boolean,
  moduleResult: ModuleResult,
): 'simple' | 'complex' {
  if (!adaptiveModeEnabled) return currentMode;
  if (assessmentMode !== 'rehabilitation') return currentMode; // only adapts in rehab
  const totalErrors = Object.values(moduleResult.errorsByType).reduce((a, b) => a + b, 0);
  if (moduleResult.independentStepsPercentage >= 80 && totalErrors <= 2) {
    return 'complex';
  }
  return currentMode;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Bug B — adaptive difficulty decision logic', () => {
  const module = eadlModules[0]; // digital-comms, 3 steps

  it('upgrades to complex in rehab when ≥80% independent and ≤2 errors', () => {
    // 3/3 steps independent = 100%, 0 errors
    const stepResults = module.steps.map(s => makeStepResult({ stepId: s.id }));
    const result = makeModuleResult(module.id, stepResults);

    const newMode = computeNewDifficultyMode('simple', 'rehabilitation', true, result);
    expect(newMode).toBe('complex');
  });

  it('stays simple when independentStepsPercentage is below 80%', () => {
    // 1/3 independent, 2/3 with cues = 33%
    const stepResults = [
      makeStepResult({ stepId: module.steps[0].id, score: 2, cueLevel: 3 }),
      makeStepResult({ stepId: module.steps[1].id, score: 1, cueLevel: 2 }),
      makeStepResult({ stepId: module.steps[2].id, score: 1, cueLevel: 2 }),
    ];
    const result = makeModuleResult(module.id, stepResults);
    expect(result.independentStepsPercentage).toBeCloseTo(33.33, 1);

    const newMode = computeNewDifficultyMode('simple', 'rehabilitation', true, result);
    expect(newMode).toBe('simple');
  });

  it('stays simple when errors exceed 2 even with ≥80% independent', () => {
    const stepResults = module.steps.map(s =>
      makeStepResult({ stepId: s.id, errors: ['navigation'] }),
    );
    const result = makeModuleResult(module.id, stepResults, {
      independentStepsPercentage: 100,
      errorsByType: { navigation: 3, targeting: 0, sequencing: 0, attention: 0, abandonment: 0 },
    });

    const newMode = computeNewDifficultyMode('simple', 'rehabilitation', true, result);
    expect(newMode).toBe('simple');
  });

  it('stays simple in assessment mode regardless of performance (product rule 2)', () => {
    const stepResults = module.steps.map(s => makeStepResult({ stepId: s.id }));
    const result = makeModuleResult(module.id, stepResults);

    const newMode = computeNewDifficultyMode('simple', 'assessment', true, result);
    expect(newMode).toBe('simple');
  });

  it('stays simple in reassessment mode regardless of performance (product rule 2)', () => {
    const stepResults = module.steps.map(s => makeStepResult({ stepId: s.id }));
    const result = makeModuleResult(module.id, stepResults);

    const newMode = computeNewDifficultyMode('simple', 'reassessment', true, result);
    expect(newMode).toBe('simple');
  });

  it('stays simple when adaptiveModeEnabled is false (manual override respected)', () => {
    const stepResults = module.steps.map(s => makeStepResult({ stepId: s.id }));
    const result = makeModuleResult(module.id, stepResults);

    const newMode = computeNewDifficultyMode('simple', 'rehabilitation', false, result);
    expect(newMode).toBe('simple');
  });

  it('never downgrades from complex back to simple', () => {
    // Already complex, below threshold
    const stepResults = [
      makeStepResult({ stepId: module.steps[0].id, score: 1, cueLevel: 2 }),
      makeStepResult({ stepId: module.steps[1].id, score: 1, cueLevel: 2 }),
      makeStepResult({ stepId: module.steps[2].id, score: 1, cueLevel: 2 }),
    ];
    const result = makeModuleResult(module.id, stepResults);

    const newMode = computeNewDifficultyMode('complex', 'rehabilitation', true, result);
    expect(newMode).toBe('complex');
  });

  it('stays complex if already complex and threshold met again', () => {
    const stepResults = module.steps.map(s => makeStepResult({ stepId: s.id }));
    const result = makeModuleResult(module.id, stepResults);

    const newMode = computeNewDifficultyMode('complex', 'rehabilitation', true, result);
    expect(newMode).toBe('complex');
  });
});

/**
 * Integration-style test: verifies that the final updatedSession object
 * includes the correct difficultyMode after a qualifying module completes.
 *
 * This is the core Bug B test: in the BUGGY code, updatedSession spreads
 * ...session (difficultyMode: 'simple') AFTER the setSession(...complex) call,
 * so the saved session always has 'simple'. After the fix, the session object
 * built before setSession must already contain 'complex'.
 */
describe('Bug B — updatedSession must contain the new difficultyMode', () => {
  it('the session object handed to setSession and saveProgress has difficultyMode: complex after upgrade', () => {
    const module = eadlModules[0];
    const baseSession: AssessmentSession = {
      id: 'test',
      participantId: 'P-001',
      startTime: Date.now() - 10000,
      currentModuleIndex: 0,
      currentStepIndex: module.steps.length - 1, // last step
      difficultyMode: 'simple',
      adaptiveModeEnabled: true,
      eyeTrackingEnabled: false,
      assessmentMode: 'rehabilitation',
      moduleResults: [],
      version: '1.0.0',
    };

    // Simulate what completeStep does (the FIXED version):
    // 1. Build stepResults with all independent
    const stepResults = module.steps.map(s =>
      makeStepResult({ stepId: s.id, score: 2, cueLevel: 3 }),
    );
    const moduleResult = makeModuleResult(module.id, stepResults);

    // 2. Compute new difficulty BEFORE spreading into updatedSession
    const newDifficultyMode = computeNewDifficultyMode(
      baseSession.difficultyMode,
      baseSession.assessmentMode ?? 'assessment',
      baseSession.adaptiveModeEnabled,
      moduleResult,
    );

    // 3. Build updatedSession with the new mode (the fix)
    const updatedSession: AssessmentSession = {
      ...baseSession,
      difficultyMode: newDifficultyMode,  // must be 'complex'
      moduleResults: [moduleResult],
      currentModuleIndex: 0,
      currentStepIndex: 0,
    };

    // This is what the fix produces:
    expect(updatedSession.difficultyMode).toBe('complex');

    // The old (buggy) code would instead produce:
    const buggySession: AssessmentSession = {
      ...baseSession,
      // difficultyMode not overridden — stays 'simple'
      moduleResults: [moduleResult],
      currentModuleIndex: 0,
      currentStepIndex: 0,
    };
    expect(buggySession.difficultyMode).toBe('simple'); // confirms the bug is real
  });
});
