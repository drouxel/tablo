import { describe, expect, it } from 'vitest';
import {
  buildFakeTreeMatch,
  buildFakeTreeNode,
  buildFakePlayer,
} from '../../../ui/bracket-tree/fake-bracket-tree.test-support';
import { buildTreeCorrectionTarget } from './tree-correction.helper';

const RULES = { setsToWin: 3, pointsPerSet: 11 };
const SETS = [{ player1Points: 11, player2Points: 5 }];

function node(overrides = {}) {
  return buildFakeTreeNode({
    match: buildFakeTreeMatch({
      status: 'TERMINE',
      player1: buildFakePlayer(1),
      player2: buildFakePlayer(2),
      sets: SETS,
      ...overrides,
    }),
  });
}

describe('buildTreeCorrectionTarget', () => {
  it('prepares the correction of a played match', () => {
    expect(buildTreeCorrectionTarget(node(), RULES)).toMatchObject({
      player1Name: 'Joueur 1',
      player2Name: 'Joueur 2',
      rules: RULES,
      sets: SETS,
    });
  });

  it.each([
    ['a match in progress', { status: 'EN_COURS' }],
    ['a forfeit', { forfeitedPlayerId: 'p' }],
    ['a match without score', { sets: null }],
    ['a match without opponent', { player2: null }],
  ] as const)('refuses %s', (_label, overrides) => {
    expect(buildTreeCorrectionTarget(node(overrides), RULES)).toBeNull();
  });
});
