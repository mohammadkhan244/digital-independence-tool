import { describe, it, expect } from 'vitest';
import { AssessmentSession } from '@/types/assessment';
import { eadlModules } from '@/data/modules';

// Duplicated from Dashboard.tsx — same logic, tested in isolation
function buildSessionCSV(s: AssessmentSession): string {
  const rows = ['Module,Step,Score,AutomatedScore,Overridden,TimeToCompletion,Misclicks,Backtracks,Abandoned,Errors'];
  s.moduleResults.forEach(result => {
    const def = eadlModules.find(m => m.id === result.moduleId);
    result.stepResults.forEach(step => {
      rows.push([
        def?.name || result.moduleId,
        step.stepId,
        step.score,
        step.automatedScore,
        step.overridden,
        step.timeToCompletion,
        step.misclicks,
        step.backtracks,
        step.abandoned,
        step.errors.join(';'),
      ].join(','));
    });
  });
  return rows.join('\n');
}

function makeCompletedSession(): AssessmentSession {
  const module = eadlModules[0];
  return {
    id: 'csv-test',
    participantId: 'P-001',
    startTime: Date.now() - 10000,
    endTime: Date.now(),
    currentModuleIndex: 0,
    currentStepIndex: 0,
    difficultyMode: 'simple',
    adaptiveModeEnabled: true,
    eyeTrackingEnabled: false,
    assessmentMode: 'assessment',
    version: '1.0.0',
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
            timeToCompletion: 2500,
            misclicks: 2,
            backtracks: 0,
            abandoned: false,
            errors: ['navigation', 'targeting'],
            timestamp: Date.now(),
          },
        ],
        openEndedResponse: 'It was hard',
        totalTime: 3500,
        startTime: Date.now() - 3500,
        endTime: Date.now(),
        errorsByType: { navigation: 1, targeting: 1, sequencing: 0, attention: 0, abandonment: 0 },
        subtotalScore: 5,
        maxPossibleScore: 9,
        independentStepsPercentage: 50,
      },
    ],
  };
}

describe('buildSessionCSV', () => {
  it('has the correct header row', () => {
    const csv = buildSessionCSV(makeCompletedSession());
    const lines = csv.split('\n');
    expect(lines[0]).toBe('Module,Step,Score,AutomatedScore,Overridden,TimeToCompletion,Misclicks,Backtracks,Abandoned,Errors');
  });

  it('produces one data row per step', () => {
    const session = makeCompletedSession();
    const csv = buildSessionCSV(session);
    const lines = csv.split('\n');
    const totalSteps = session.moduleResults.reduce((s, m) => s + m.stepResults.length, 0);
    expect(lines.length).toBe(1 + totalSteps); // header + steps
  });

  it('uses module name from eadlModules, not the raw id', () => {
    const csv = buildSessionCSV(makeCompletedSession());
    expect(csv).toContain('Digital Communications');
    expect(csv).not.toContain('digital-comms,');
  });

  it('joins multiple errors with semicolon', () => {
    const csv = buildSessionCSV(makeCompletedSession());
    expect(csv).toContain('navigation;targeting');
  });

  it('outputs empty string for no errors', () => {
    const csv = buildSessionCSV(makeCompletedSession());
    const lines = csv.split('\n');
    // First step has no errors — last column should be empty
    const firstDataRow = lines[1];
    expect(firstDataRow.endsWith(',')).toBe(true);
  });

  it('handles session with no module results', () => {
    const empty: AssessmentSession = {
      id: 'empty',
      participantId: 'P-002',
      startTime: Date.now(),
      endTime: Date.now(),
      currentModuleIndex: 0,
      currentStepIndex: 0,
      difficultyMode: 'simple',
      adaptiveModeEnabled: true,
      eyeTrackingEnabled: false,
      assessmentMode: 'assessment',
      version: '1.0.0',
      moduleResults: [],
    };
    const csv = buildSessionCSV(empty);
    expect(csv.split('\n').length).toBe(1); // header only
  });
});
