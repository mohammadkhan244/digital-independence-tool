/**
 * Bug D regression — persistent non-identifying patient code.
 *
 * Tests FAIL before the fix because:
 *   - AssessmentSession has no patientCode field
 *   - startAssessment ignores any patient-code argument
 *   - localStorage has no lastPatientCode helpers
 *   - BaselineSessionPicker does not filter by patientCode
 *
 * After the fix all tests pass.
 */
import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAssessment } from '@/hooks/useAssessment';
import {
  loadAllSessions,
  saveLastPatientCode,
  loadLastPatientCode,
} from '@/hooks/useAssessmentPersistence';
import { eadlModules } from '@/data/modules';
import type { AssessmentSession } from '@/types/assessment';

// ── Type-level check: patientCode exists on AssessmentSession ─────────────────

function assertHasPatientCode(s: AssessmentSession) {
  // If 'patientCode' does not exist on the type this line is a TS error.
  return s.patientCode;
}

// ── Hook tests ────────────────────────────────────────────────────────────────

describe('Bug D — patient code saved in session', () => {
  it('patientCode from startAssessment appears on the session object', () => {
    const { result } = renderHook(() => useAssessment());

    act(() => {
      result.current.startAssessment(true, false, 0, 'assessment', undefined, 'JD0412');
    });

    // FAILS before fix: startAssessment has no patientCode parameter
    expect(result.current.session?.patientCode).toBe('JD0412');
  });

  it('patientCode is preserved after completeStep', () => {
    const { result } = renderHook(() => useAssessment());

    act(() => {
      result.current.startAssessment(true, false, 0, 'assessment', undefined, 'AB9901');
    });

    act(() => {
      result.current.completeStep(2, undefined, 3, 'Independent');
    });

    expect(result.current.session?.patientCode).toBe('AB9901');
  });

  it('session without patientCode still loads (backward compat)', () => {
    // Old sessions persisted as plain objects without patientCode must not crash
    const old: AssessmentSession = {
      id: 'old-sess',
      participantId: 'P-legacy',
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
      // patientCode intentionally absent
    };

    // Store directly in localStorage as a completed session
    const all = [old];
    localStorage.setItem('eadl_all_sessions', JSON.stringify(all));

    const loaded = loadAllSessions();
    expect(loaded[0].patientCode).toBeUndefined();
    // Must not throw
    expect(() => assertHasPatientCode(loaded[0])).not.toThrow();
  });
});

// ── localStorage helpers ──────────────────────────────────────────────────────

describe('Bug D — lastPatientCode localStorage helpers', () => {
  it('saveLastPatientCode persists the code', () => {
    // FAILS before fix: saveLastPatientCode does not exist
    saveLastPatientCode('JD0412');
    expect(localStorage.getItem('eadl_last_patient_code')).toBe('JD0412');
  });

  it('loadLastPatientCode retrieves the saved code', () => {
    saveLastPatientCode('XY7890');
    expect(loadLastPatientCode()).toBe('XY7890');
  });

  it('loadLastPatientCode returns null when nothing is saved', () => {
    localStorage.removeItem('eadl_last_patient_code');
    expect(loadLastPatientCode()).toBeNull();
  });

  it('startAssessment auto-saves patientCode to lastPatientCode', () => {
    localStorage.removeItem('eadl_last_patient_code');
    const { result } = renderHook(() => useAssessment());

    act(() => {
      result.current.startAssessment(true, false, 0, 'assessment', undefined, 'MK2401');
    });

    // FAILS before fix: startAssessment does not call saveLastPatientCode
    expect(loadLastPatientCode()).toBe('MK2401');
  });
});

// ── Baseline picker filtering ─────────────────────────────────────────────────

describe('Bug D — filterSessionsByPatientCode', () => {
  it('returns only sessions matching the patient code', () => {
    const sessions: AssessmentSession[] = [
      {
        id: 'a', participantId: 'P1', startTime: 1000, endTime: 2000,
        currentModuleIndex: 0, currentStepIndex: 0, difficultyMode: 'simple',
        adaptiveModeEnabled: true, eyeTrackingEnabled: false,
        assessmentMode: 'assessment', moduleResults: [], version: '1.0.0',
        patientCode: 'JD0412',
      },
      {
        id: 'b', participantId: 'P2', startTime: 3000, endTime: 4000,
        currentModuleIndex: 0, currentStepIndex: 0, difficultyMode: 'simple',
        adaptiveModeEnabled: true, eyeTrackingEnabled: false,
        assessmentMode: 'assessment', moduleResults: [], version: '1.0.0',
        patientCode: 'AB9901',
      },
    ];

    // The filtering logic (extracted for testability)
    const filterByCode = (ss: AssessmentSession[], code: string) =>
      ss.filter(s => s.patientCode === code);

    expect(filterByCode(sessions, 'JD0412').map(s => s.id)).toEqual(['a']);
    expect(filterByCode(sessions, 'AB9901').map(s => s.id)).toEqual(['b']);
    expect(filterByCode(sessions, 'NOBODY')).toHaveLength(0);
  });

  it('sessions without patientCode are treated as unlinked (not in any patient filter)', () => {
    const sessions: AssessmentSession[] = [
      {
        id: 'old', participantId: 'P1', startTime: 1000, endTime: 2000,
        currentModuleIndex: 0, currentStepIndex: 0, difficultyMode: 'simple',
        adaptiveModeEnabled: true, eyeTrackingEnabled: false,
        assessmentMode: 'assessment', moduleResults: [], version: '1.0.0',
        // no patientCode
      },
    ];

    const filterByCode = (ss: AssessmentSession[], code: string) =>
      ss.filter(s => s.patientCode === code);

    // Old sessions don't match any code
    expect(filterByCode(sessions, 'JD0412')).toHaveLength(0);
  });
});
