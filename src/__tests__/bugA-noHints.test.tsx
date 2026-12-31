/**
 * Bug A regression — Product rule: assessment and reassessment never show hints.
 * Tests call the real exported deriveEffectiveShowHint from Assessment.tsx.
 */
import { describe, it, expect } from 'vitest';
import { deriveEffectiveShowHint } from '@/pages/Assessment';

// ── Tests against the ACTUAL exported function (fail before fix) ──────────────

describe('Bug A — deriveEffectiveShowHint (actual Assessment.tsx code)', () => {
  describe('assessment mode — should NEVER show hints (product rule 1)', () => {
    it('simple layout: effectiveShowHint must be false', () => {
      // FAILS before fix: currently returns true because showHints = simpleMode = true
      expect(deriveEffectiveShowHint('assessment', 'simple', false)).toBe(false);
    });

    it('complex layout: effectiveShowHint must be false', () => {
      expect(deriveEffectiveShowHint('assessment', 'complex', false)).toBe(false);
    });
  });

  describe('reassessment mode — should NEVER show hints (product rule 1)', () => {
    it('simple layout: effectiveShowHint must be false', () => {
      // FAILS before fix
      expect(deriveEffectiveShowHint('reassessment', 'simple', false)).toBe(false);
    });

    it('complex layout: effectiveShowHint must be false', () => {
      expect(deriveEffectiveShowHint('reassessment', 'complex', false)).toBe(false);
    });
  });

  describe('rehabilitation mode — hints controlled by cue state only', () => {
    it('no cues given: effectiveShowHint is false', () => {
      expect(deriveEffectiveShowHint('rehabilitation', 'simple', false)).toBe(false);
    });

    it('after cue given: effectiveShowHint is true', () => {
      expect(deriveEffectiveShowHint('rehabilitation', 'simple', true)).toBe(true);
    });

    it('complex layout after cue: effectiveShowHint is true', () => {
      expect(deriveEffectiveShowHint('rehabilitation', 'complex', true)).toBe(true);
    });
  });
});

