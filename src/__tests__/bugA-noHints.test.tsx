/**
 * Bug A regression — Product rule: assessment and reassessment never show hints.
 *
 * The bug: deriveEffectiveShowHint (extracted from Assessment.tsx) returns
 * simpleMode (true) for non-rehab modes because showHints = simpleMode.
 * Since startAssessment always sets difficultyMode: 'simple', hints leak
 * into assessment and reassessment.
 *
 * Tests in "current code" FAIL — they assert the CORRECT behaviour but the
 * real function currently produces the wrong answer.
 * Tests in "component mirror" PASS — they confirm the bug is present.
 * After the fix, all tests in both sections pass.
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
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

// ── Component-level tests that confirm the bug is present in the CURRENT code ─
// These pass now (documenting the bug) and will FAIL after the fix is applied
// to the HintVisibility component below (which mirrors Assessment.tsx).

interface HintVisibilityProps {
  assessmentMode: 'assessment' | 'rehabilitation' | 'reassessment';
  difficultyMode: 'simple' | 'complex';
  rehabShowHint?: boolean;
  hasHint?: boolean;
}

/** Mirrors the CURRENT buggy logic from Assessment.tsx */
function HintVisibility({ assessmentMode, difficultyMode, rehabShowHint = false, hasHint = true }: HintVisibilityProps) {
  const simpleMode = difficultyMode === 'simple';
  const showHints = simpleMode;
  const isRehabMode = assessmentMode === 'rehabilitation';
  const effectiveShowHint = isRehabMode ? rehabShowHint : showHints; // buggy
  const displayHint = hasHint ? 'Open Messages and find the contact' : undefined;
  return (
    <div>
      {!isRehabMode && simpleMode && displayHint && (
        <div data-testid="inline-hint">{displayHint}</div>
      )}
      <div data-testid="effective-hint-flag" data-value={String(effectiveShowHint)} />
    </div>
  );
}

describe('Bug A — component mirror (confirms bug present; these tests FAIL after fix)', () => {
  it('assessment simple mode: effectiveShowHint is TRUE (the bug)', () => {
    render(<MemoryRouter><HintVisibility assessmentMode="assessment" difficultyMode="simple" /></MemoryRouter>);
    expect(screen.getByTestId('effective-hint-flag').dataset.value).toBe('true');
  });

  it('reassessment simple mode: effectiveShowHint is TRUE (the bug)', () => {
    render(<MemoryRouter><HintVisibility assessmentMode="reassessment" difficultyMode="simple" /></MemoryRouter>);
    expect(screen.getByTestId('effective-hint-flag').dataset.value).toBe('true');
  });

  it('assessment: inline hint IS rendered in sticky header (the bug)', () => {
    render(<MemoryRouter><HintVisibility assessmentMode="assessment" difficultyMode="simple" /></MemoryRouter>);
    expect(screen.queryByTestId('inline-hint')).not.toBeNull();
  });
});
