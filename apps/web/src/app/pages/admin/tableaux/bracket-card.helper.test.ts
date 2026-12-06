import type { Bracket } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import { buildBracketCards } from './bracket-card.helper';

const BRACKET: Bracket = {
  id: 'b1',
  name: 'Seniors M',
  format: 'POULES_PUIS_TABLEAU',
  setsToWin: 3,
  pointsPerSet: 11,
  exclusiveGroup: 'Messieurs',
  poolPhase: {
    poolSize: 4,
    qualifiersPerPool: 2,
    hasConsolation: false,
    hasMainFullRanking: false,
    hasConsolationFullRanking: false,
  },
  status: 'BROUILLON',
  registeredPlayerCount: 12,
};

describe('buildBracketCards', () => {
  it('describes a bracket with pools in French', () => {
    const [card] = buildBracketCards([BRACKET]);

    expect(card).toMatchObject({
      id: 'b1',
      name: 'Seniors M',
      formatLabel: 'Poules puis tableau',
      registeredLabel: '12 inscrits',
      rulesLabel: '3 manches gagnantes · 11 points',
      poolLabel: 'Poules de 4 · 2 qualifiés par poule',
      exclusiveGroup: 'Messieurs',
    });
    expect(card?.status.label).toBe('Brouillon');
    expect(card?.status.tone).toBe('neutral');
  });

  it('has no pool label for a bracket without pool phase', () => {
    const [card] = buildBracketCards([
      {
        ...BRACKET,
        format: 'TABLEAU_DIRECT',
        poolPhase: null,
        status: 'ACTIF',
        exclusiveGroup: null,
      },
    ]);

    expect(card?.poolLabel).toBeNull();
    expect(card?.status.label).toBe('Actif');
    expect(card?.exclusiveGroup).toBeNull();
  });
});
