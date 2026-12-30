import { describe, it, expect } from 'vitest';
import { computeRehabCueResult } from '@/components/assessment/TherapistPanel';

describe('computeRehabCueResult', () => {
  it('0 cues → level 3 Independent', () => {
    const r = computeRehabCueResult(0);
    expect(r.level).toBe(3);
    expect(r.label).toBe('Independent');
  });

  it('1 cue → level 2', () => {
    const r = computeRehabCueResult(1);
    expect(r.level).toBe(2);
  });

  it('2 cues → level 2', () => {
    const r = computeRehabCueResult(2);
    expect(r.level).toBe(2);
  });

  it('3 cues → level 1 Demonstration', () => {
    const r = computeRehabCueResult(3);
    expect(r.level).toBe(1);
  });

  it('4 cues → level 1', () => {
    const r = computeRehabCueResult(4);
    expect(r.level).toBe(1);
  });

  // Product rule: unable = 0, handled separately via onMarkUnable — not in this function
  it('5+ cues → still level 1 (not 0 — unable is explicit)', () => {
    expect(computeRehabCueResult(5).level).toBe(1);
  });
});
