import { describe, it, expect, beforeEach } from 'vitest';
import {
  saveProgress,
  loadSavedProgress,
  clearProgress,
  hasSavedProgress,
  saveResults,
  loadResults,
  loadAllSessions,
  mergeApiSessionsToLocal,
} from '@/hooks/useAssessmentPersistence';
import { AssessmentSession } from '@/types/assessment';

function makeSession(overrides: Partial<AssessmentSession> = {}): AssessmentSession {
  return {
    id: `s-${Math.random().toString(36).slice(2)}`,
    participantId: 'P-001',
    startTime: Date.now() - 5000,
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

describe('saveProgress / loadSavedProgress', () => {
  it('round-trips an in-progress session', () => {
    const s = makeSession();
    saveProgress(s);
    expect(loadSavedProgress()).toMatchObject({ id: s.id });
  });

  it('returns null when nothing saved', () => {
    expect(loadSavedProgress()).toBeNull();
  });

  it('returns null and removes key for a completed session', () => {
    const s = makeSession({ endTime: Date.now() });
    saveProgress(s);
    expect(loadSavedProgress()).toBeNull();
    expect(localStorage.getItem('eadl_assessment_progress')).toBeNull();
  });

  it('returns null and removes key when older than 7 days', () => {
    const s = makeSession();
    const staleData = {
      session: s,
      savedAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString(),
    };
    localStorage.setItem('eadl_assessment_progress', JSON.stringify(staleData));
    expect(loadSavedProgress()).toBeNull();
    expect(localStorage.getItem('eadl_assessment_progress')).toBeNull();
  });

  it('clearProgress removes the key', () => {
    saveProgress(makeSession());
    clearProgress();
    expect(loadSavedProgress()).toBeNull();
  });

  it('hasSavedProgress reflects storage state', () => {
    expect(hasSavedProgress()).toBe(false);
    saveProgress(makeSession());
    expect(hasSavedProgress()).toBe(true);
  });
});

describe('saveResults / loadResults / loadAllSessions', () => {
  it('round-trips a completed session', () => {
    const s = makeSession({ endTime: Date.now() });
    saveResults(s);
    expect(loadResults()).toMatchObject({ id: s.id });
  });

  it('upserts into loadAllSessions on save', () => {
    const s = makeSession({ endTime: Date.now() });
    saveResults(s);
    const all = loadAllSessions();
    expect(all.some(x => x.id === s.id)).toBe(true);
  });

  it('loadAllSessions returns [] when empty', () => {
    expect(loadAllSessions()).toEqual([]);
  });

  it('saveResults updates existing entry in all sessions', () => {
    const s = makeSession({ endTime: Date.now() });
    saveResults(s);
    const updated = { ...s, version: '2.0.0' };
    saveResults(updated);
    const all = loadAllSessions();
    const found = all.find(x => x.id === s.id);
    expect(found?.version).toBe('2.0.0');
    // Should not duplicate
    expect(all.filter(x => x.id === s.id).length).toBe(1);
  });
});

describe('mergeApiSessionsToLocal', () => {
  it('adds new sessions from API', () => {
    const s = makeSession({ endTime: Date.now() });
    mergeApiSessionsToLocal([s]);
    expect(loadAllSessions().some(x => x.id === s.id)).toBe(true);
  });

  it('updates existing session with API version', () => {
    const s = makeSession({ endTime: Date.now() });
    saveResults(s);
    const updated = { ...s, version: 'api-updated' };
    mergeApiSessionsToLocal([updated]);
    const found = loadAllSessions().find(x => x.id === s.id);
    expect(found?.version).toBe('api-updated');
  });

  it('ignores sessions without endTime', () => {
    const s = makeSession(); // no endTime
    mergeApiSessionsToLocal([s]);
    expect(loadAllSessions().some(x => x.id === s.id)).toBe(false);
  });

  it('no-ops when given empty array', () => {
    mergeApiSessionsToLocal([]);
    expect(loadAllSessions()).toEqual([]);
  });
});
