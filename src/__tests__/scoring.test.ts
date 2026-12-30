import { describe, it, expect } from 'vitest';
import { computeAnalytics } from '@/hooks/useAssessment';
import { AssessmentSession } from '@/types/assessment';
import { eadlModules } from '@/data/modules';

function makeSession(overrides: Partial<AssessmentSession> = {}): AssessmentSession {
  return {
    id: 'test-session-1',
    participantId: 'P-001',
    startTime: Date.now() - 10000,
    endTime: Date.now(),
    currentModuleIndex: 0,
    currentStepIndex: 0,
    difficultyMode: 'simple',
    adaptiveModeEnabled: true,
    eyeTrackingEnabled: false,
    assessmentMode: 'assessment',
    moduleResults: [],
    version: '1.0.0',
    ...overrides,
  };
}

describe('computeAnalytics', () => {
  it('returns null for null session', () => {
    expect(computeAnalytics(null)).toBeNull();
  });

  it('returns zero totals for session with no module results', () => {
    const result = computeAnalytics(makeSession());
    expect(result).not.toBeNull();
    expect(result!.compositeScore).toBe(0);
    expect(result!.maxPossibleScore).toBe(0);
    expect(result!.totalMisclicks).toBe(0);
  });

  it('computes compositeScore as sum of cueLevel values', () => {
    const module = eadlModules[0];
    const session = makeSession({
      moduleResults: [
        {
          moduleId: module.id,
          difficultyMode: 'simple',
          stepResults: [
            {
              stepId: module.steps[0].id,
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
            },
            {
              stepId: module.steps[1].id,
              score: 1,
              automatedScore: 1,
              overridden: false,
              cueLevel: 2,
              cueLabel: 'Verbal/Visual Cue',
              timeToFirstInteraction: null,
              timeToCompletion: 2000,
              misclicks: 1,
              backtracks: 0,
              abandoned: false,
              errors: ['targeting'],
              timestamp: Date.now(),
            },
          ],
          openEndedResponse: '',
          totalTime: 3000,
          startTime: Date.now() - 3000,
          endTime: Date.now(),
          errorsByType: { navigation: 0, targeting: 1, sequencing: 0, attention: 0, abandonment: 0 },
          subtotalScore: 5,
          maxPossibleScore: 9,
          independentStepsPercentage: 50,
        },
      ],
    });

    const result = computeAnalytics(session);
    expect(result!.compositeScore).toBe(5); // 3 + 2
    expect(result!.maxPossibleScore).toBe(6); // 2 scored steps × 3
    expect(result!.totalMisclicks).toBe(1);
  });

  it('excludes N/A steps from maxPossibleScore', () => {
    const module = eadlModules[0];
    const session = makeSession({
      moduleResults: [
        {
          moduleId: module.id,
          difficultyMode: 'simple',
          stepResults: [
            {
              stepId: module.steps[0].id,
              score: 'N/A',
              automatedScore: 'N/A',
              overridden: false,
              timeToFirstInteraction: null,
              timeToCompletion: null,
              misclicks: 0,
              backtracks: 0,
              abandoned: false,
              errors: [],
              timestamp: Date.now(),
            },
            {
              stepId: module.steps[1].id,
              score: 2,
              automatedScore: 2,
              overridden: false,
              cueLevel: 3,
              cueLabel: 'Independent',
              timeToFirstInteraction: null,
              timeToCompletion: 1500,
              misclicks: 0,
              backtracks: 0,
              abandoned: false,
              errors: [],
              timestamp: Date.now(),
            },
          ],
          openEndedResponse: '',
          totalTime: 2000,
          startTime: Date.now() - 2000,
          endTime: Date.now(),
          errorsByType: { navigation: 0, targeting: 0, sequencing: 0, attention: 0, abandonment: 0 },
          subtotalScore: 3,
          maxPossibleScore: 3,
          independentStepsPercentage: 100,
        },
      ],
    });

    const result = computeAnalytics(session);
    expect(result!.maxPossibleScore).toBe(3); // only 1 scored step
    expect(result!.compositeScore).toBe(3);
  });

  it('scorePercentage is correct', () => {
    const module = eadlModules[0];
    const session = makeSession({
      moduleResults: [
        {
          moduleId: module.id,
          difficultyMode: 'simple',
          stepResults: [
            {
              stepId: module.steps[0].id,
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
            },
          ],
          openEndedResponse: '',
          totalTime: 1000,
          startTime: Date.now() - 1000,
          endTime: Date.now(),
          errorsByType: { navigation: 0, targeting: 0, sequencing: 0, attention: 0, abandonment: 0 },
          subtotalScore: 3,
          maxPossibleScore: 3,
          independentStepsPercentage: 100,
        },
      ],
    });

    const result = computeAnalytics(session);
    expect(result!.scorePercentage).toBeCloseTo(100, 1);
  });

  it('accumulates error profile across modules', () => {
    const module = eadlModules[0];
    const session = makeSession({
      moduleResults: [
        {
          moduleId: module.id,
          difficultyMode: 'simple',
          stepResults: [
            {
              stepId: module.steps[0].id,
              score: 1,
              automatedScore: 1,
              overridden: false,
              cueLevel: 2,
              cueLabel: 'Verbal/Visual Cue',
              timeToFirstInteraction: null,
              timeToCompletion: 2000,
              misclicks: 2,
              backtracks: 1,
              abandoned: false,
              errors: ['navigation', 'targeting'],
              timestamp: Date.now(),
            },
          ],
          openEndedResponse: '',
          totalTime: 2000,
          startTime: Date.now() - 2000,
          endTime: Date.now(),
          errorsByType: { navigation: 1, targeting: 1, sequencing: 0, attention: 0, abandonment: 0 },
          subtotalScore: 2,
          maxPossibleScore: 3,
          independentStepsPercentage: 0,
        },
      ],
    });

    const result = computeAnalytics(session);
    expect(result!.errorProfile.navigation).toBe(1);
    expect(result!.errorProfile.targeting).toBe(1);
    expect(result!.totalBacktracks).toBe(1);
  });

  it('moduleScores percentage is correct', () => {
    const module = eadlModules[0];
    const session = makeSession({
      moduleResults: [
        {
          moduleId: module.id,
          difficultyMode: 'simple',
          stepResults: [],
          openEndedResponse: '',
          totalTime: 0,
          startTime: Date.now(),
          endTime: Date.now(),
          errorsByType: { navigation: 0, targeting: 0, sequencing: 0, attention: 0, abandonment: 0 },
          subtotalScore: 6,
          maxPossibleScore: 9,
          independentStepsPercentage: 67,
        },
      ],
    });

    const result = computeAnalytics(session);
    expect(result!.moduleScores[0].percentage).toBeCloseTo(66.67, 1);
  });
});
