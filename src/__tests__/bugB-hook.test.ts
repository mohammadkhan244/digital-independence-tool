/**
 * Bug B hook-level regression — tests the ACTUAL useAssessment hook.
 *
 * After completing a rehab module with ≥80% independent steps and ≤2 errors,
 * the session returned from completeStep and saved to localStorage must have
 * difficultyMode: 'complex'.
 *
 * With the BUGGY code (setSession(prev=>complex) then setSession(updatedSession)
 * where updatedSession spreads ...session), session.difficultyMode stays 'simple'.
 *
 * This test FAILS before the fix and PASSES after.
 */
import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAssessment } from '@/hooks/useAssessment';
import { loadSavedProgress } from '@/hooks/useAssessmentPersistence';
import { eadlModules } from '@/data/modules';

describe('Bug B — useAssessment hook: difficulty upgrade persists in returned session', () => {
  it('session.difficultyMode is complex after completing a qualifying rehab module', async () => {
    const { result } = renderHook(() => useAssessment());

    // Start a rehabilitation session
    act(() => {
      result.current.startAssessment(true, false, 0, 'rehabilitation');
    });

    expect(result.current.session?.difficultyMode).toBe('simple');
    expect(result.current.session?.assessmentMode).toBe('rehabilitation');

    const module = eadlModules[0]; // digital-comms, 3 steps

    // Complete all steps as Independent (cueLevel 3, score 2) with 0 errors
    // Steps 0 and 1 are not the last step — just advance
    for (let i = 0; i < module.steps.length - 1; i++) {
      act(() => {
        result.current.completeStep(2, undefined, 3, 'Independent');
      });
    }

    // Complete last step — this triggers the module-end adaptive difficulty logic
    let returnedSession: ReturnType<typeof result.current.completeStep>;
    act(() => {
      returnedSession = result.current.completeStep(2, undefined, 3, 'Independent');
    });

    // The session STATE after the last step of the FIRST module should be 'complex'
    // (we're moving to the second module, not finishing the whole assessment)
    expect(result.current.session?.difficultyMode).toBe('complex');

    // The session object RETURNED from completeStep must also have 'complex'
    // (this is what gets passed to saveProgress — the fix ensures it's correct)
    // @ts-ignore — returnedSession is assigned in act()
    expect(returnedSession?.difficultyMode).toBe('complex');

    // localStorage (saveProgress) must have stored 'complex' too
    const saved = loadSavedProgress();
    expect(saved?.difficultyMode).toBe('complex');
  });

  it('session.difficultyMode stays simple in assessment mode regardless of performance', async () => {
    const { result } = renderHook(() => useAssessment());

    act(() => {
      result.current.startAssessment(true, false, 0, 'assessment');
    });

    const module = eadlModules[0];
    for (let i = 0; i < module.steps.length - 1; i++) {
      act(() => {
        result.current.completeStep(2, undefined, 3, 'Independent');
      });
    }
    act(() => {
      result.current.completeStep(2, undefined, 3, 'Independent');
    });

    // Assessment mode: difficulty must NEVER change
    expect(result.current.session?.difficultyMode).toBe('simple');
  });

  it('stays simple in reassessment mode regardless of performance', async () => {
    const { result } = renderHook(() => useAssessment());

    act(() => {
      result.current.startAssessment(true, false, 0, 'reassessment');
    });

    const module = eadlModules[0];
    for (let i = 0; i < module.steps.length - 1; i++) {
      act(() => {
        result.current.completeStep(2, undefined, 3, 'Independent');
      });
    }
    act(() => {
      result.current.completeStep(2, undefined, 3, 'Independent');
    });

    expect(result.current.session?.difficultyMode).toBe('simple');
  });

  it('manual override via setDifficultyMode is preserved after subsequent completeStep', async () => {
    const { result } = renderHook(() => useAssessment());

    act(() => {
      result.current.startAssessment(true, false, 0, 'rehabilitation');
    });

    // Therapist manually sets complex
    act(() => {
      result.current.setDifficultyMode('complex');
    });

    expect(result.current.session?.difficultyMode).toBe('complex');

    // Complete one step — the manual override must not be overwritten
    act(() => {
      result.current.completeStep(1, undefined, 2, 'Verbal/Visual Cue');
    });

    expect(result.current.session?.difficultyMode).toBe('complex');
  });
});
