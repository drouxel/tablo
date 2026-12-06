import { describe, expect, it } from 'vitest';
import { extractCorrectionCascade } from './correction-cascade.helper';

const MATCHES = [
  {
    matchId: '0190a1b2-c3d4-7e5f-8a6b-000000000010',
    label: 'Quart de finale 1',
    playersLabel: 'A – B',
  },
];

describe('extractCorrectionCascade', () => {
  it('lists the blocking matches', () => {
    const failure = {
      kind: 'api',
      code: 'CORRECTION_BLOCKED',
      violations: [],
      body: { error: 'CORRECTION_BLOCKED', blockingMatches: MATCHES },
    } as const;

    expect(extractCorrectionCascade(failure)).toEqual({ kind: 'blocked', matches: MATCHES });
  });

  it('lists the results that a confirmation would erase', () => {
    const failure = {
      kind: 'api',
      code: 'CORRECTION_NEEDS_CONFIRMATION',
      violations: [],
      body: { error: 'CORRECTION_NEEDS_CONFIRMATION', invalidatedMatches: MATCHES },
    } as const;

    expect(extractCorrectionCascade(failure)).toEqual({
      kind: 'needs-confirmation',
      matches: MATCHES,
    });
  });

  it('ignores other failures and unreadable bodies', () => {
    expect(extractCorrectionCascade({ kind: 'network' })).toBeNull();
    expect(
      extractCorrectionCascade({ kind: 'api', code: 'INVALID_MATCH_STATE', violations: [] }),
    ).toBeNull();
    expect(
      extractCorrectionCascade({ kind: 'api', code: 'CORRECTION_BLOCKED', violations: [] }),
    ).toEqual({ kind: 'blocked', matches: [] });
  });
});
