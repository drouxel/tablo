import { describe, expect, it } from 'vitest';
import { bracketTreeSchema } from './bracket-tree';
import {
  bracketRankingSchema,
  buildAdminBracketRankingPath,
  buildAdminFinalPhasePath,
  buildAdminPoolTieOrderPath,
  buildAdminRankingsPath,
  finalPhaseSchema,
  setPoolTieOrderRequestSchema,
} from './final-phase';

const TOURNAMENT_ID = '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b';
const BRACKET_ID = '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0c';
const POOL_ID = '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0d';
const PLAYER_ID = '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0e';

describe('final phase paths', () => {
  it('nests the final phase, the tie order and the rankings under the admin area', () => {
    const bracketPath = `/api/t/${TOURNAMENT_ID}/admin/brackets/${BRACKET_ID}`;

    expect(buildAdminFinalPhasePath(TOURNAMENT_ID, BRACKET_ID)).toBe(`${bracketPath}/final-phase`);
    expect(buildAdminPoolTieOrderPath(TOURNAMENT_ID, BRACKET_ID, POOL_ID)).toBe(
      `${bracketPath}/pools/${POOL_ID}/tie-order`,
    );
    expect(buildAdminBracketRankingPath(TOURNAMENT_ID, BRACKET_ID)).toBe(`${bracketPath}/ranking`);
    expect(buildAdminRankingsPath(TOURNAMENT_ID)).toBe(`/api/t/${TOURNAMENT_ID}/admin/rankings`);
  });
});

describe('final phase schemas', () => {
  it('accepts a tree whose later matches are still waiting for their players', () => {
    const tree = {
      tree: 'MAIN',
      hasFullRanking: false,
      entrantCount: 2,
      isComplete: false,
      nodes: [
        {
          key: 'MAIN/R2/1',
          groupKey: 'MAIN',
          groupTitle: null,
          roundName: 'Finale',
          matchLabel: 'Finale',
          roundOrder: 0,
          position: 1,
          slot1Label: null,
          slot2Label: 'Vainqueur Demi-finale 2',
          winnerPlaces: { from: 1, to: 1 },
          loserPlaces: { from: 2, to: 2 },
          match: {
            matchId: BRACKET_ID,
            status: 'EN_ATTENTE',
            tableNumber: null,
            player1: { id: PLAYER_ID, displayName: 'Alice Durand' },
            player2: null,
            sets: null,
            winnerId: null,
            forfeitedPlayerId: null,
          },
        },
      ],
    };

    expect(bracketTreeSchema.safeParse(tree).success).toBe(true);
    expect(bracketTreeSchema.safeParse({ ...tree, tree: 'OTHER' }).success).toBe(false);
  });

  it('accepts a final phase without tree and rejects an unknown blocker', () => {
    const view = { isGenerated: false, canGenerate: false, blockers: [], pools: [], trees: [] };

    expect(finalPhaseSchema.safeParse(view).success).toBe(true);
    expect(finalPhaseSchema.safeParse({ ...view, blockers: ['OTHER'] }).success).toBe(false);
  });

  it('accepts shared places in a ranking and a tie order of player identifiers', () => {
    const ranking = {
      bracketId: BRACKET_ID,
      bracketName: 'Seniors M',
      isComplete: true,
      sections: [
        {
          title: 'Tableau principal',
          isComplete: true,
          entries: [{ playerId: PLAYER_ID, displayName: 'Alice Durand', placeFrom: 3, placeTo: 4 }],
        },
      ],
    };

    expect(bracketRankingSchema.safeParse(ranking).success).toBe(true);
    expect(setPoolTieOrderRequestSchema.safeParse({ playerIds: [PLAYER_ID] }).success).toBe(true);
    expect(setPoolTieOrderRequestSchema.safeParse({ playerIds: ['not-a-uuid'] }).success).toBe(
      false,
    );
  });
});
