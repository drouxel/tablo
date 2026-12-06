import { describe, expect, it } from 'vitest';
import {
  describeFinalPhaseBlocker,
  describeFinalPhaseFailure,
  formatSetDifference,
  formatWinLoss,
  mergeTieOrder,
  moveItem,
} from './final-phase-labels.helper';

describe('describeFinalPhaseBlocker', () => {
  it('names each blocker in French', () => {
    expect(describeFinalPhaseBlocker('POOLS_NOT_FINISHED')).toBe('Poules non terminées');
    expect(describeFinalPhaseBlocker('UNRESOLVED_TIES')).toBe('Égalités à trancher');
    expect(describeFinalPhaseBlocker('NOT_ENOUGH_PLAYERS')).toBe('Pas assez de joueurs');
  });
});

describe('describeFinalPhaseFailure', () => {
  it('lists the blockers of a refused generation', () => {
    const failure = {
      kind: 'api',
      code: 'FINAL_PHASE_NOT_READY',
      violations: [],
      body: { error: 'FINAL_PHASE_NOT_READY', blockers: ['POOLS_NOT_FINISHED'] },
    } as const;

    expect(describeFinalPhaseFailure(failure)).toContain('poules non terminées');
  });

  it('explains the refusal of a reset', () => {
    const failure = { kind: 'api', code: 'FINAL_PHASE_RESET_REFUSED', violations: [] } as const;

    expect(describeFinalPhaseFailure(failure)).toContain('des matchs ont déjà commencé');
  });

  it('falls back to a generic message', () => {
    expect(describeFinalPhaseFailure({ kind: 'network' })).toContain('joindre le serveur');
    expect(describeFinalPhaseFailure({ kind: 'api', code: 'X', violations: [] })).toContain(
      'erreur inattendue',
    );
  });
});

describe('standings formatting', () => {
  it('signs the set difference', () => {
    expect(formatSetDifference({ setsWon: 6, setsLost: 2 })).toBe('+4');
    expect(formatSetDifference({ setsWon: 2, setsLost: 5 })).toBe('−3');
    expect(formatSetDifference({ setsWon: 3, setsLost: 3 })).toBe('0');
  });

  it('shows wins and losses', () => {
    expect(formatWinLoss({ wins: 3, losses: 1 })).toBe('3–1');
  });
});

describe('tie order helpers', () => {
  it('moves an item and ignores impossible moves', () => {
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });

  it('keeps the order already chosen for other groups of the pool', () => {
    expect(mergeTieOrder(['x', 'y', 'a'], ['b', 'a'])).toEqual(['x', 'y', 'b', 'a']);
    expect(mergeTieOrder([], ['b', 'a'])).toEqual(['b', 'a']);
  });
});
