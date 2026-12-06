import { describe, expect, it } from 'vitest';
import {
  buildFakeBracketTree,
  buildFakePlayer,
  buildFakeRankingGroup,
  buildFakeTreeMatch,
  buildFakeTreeNode,
} from './fake-bracket-tree.test-support';
import {
  buildMatchCard,
  countSetsWon,
  countTallestColumn,
  describePlaceRange,
  describeStake,
  describeTreeMatchState,
  groupRankingGroups,
  groupTreeColumns,
} from './bracket-tree.helper';

describe('groupTreeColumns', () => {
  it('puts the barrage first and sorts the rounds', () => {
    const tree = buildFakeBracketTree(11);
    const reversedTree = { ...tree, nodes: [...tree.nodes].reverse() };

    const columns = groupTreeColumns(reversedTree);

    expect(columns.map((column) => [column.title, column.nodes.length])).toEqual([
      ['Barrage', 3],
      ['Quarts de finale', 4],
      ['Demi-finales', 2],
      ['Finale', 1],
    ]);
    expect(columns[0]?.nodes.map((node) => node.position)).toEqual([1, 2, 3]);
  });

  it('flags the columns whose matches feed the next one two by two', () => {
    const columns = groupTreeColumns(buildFakeBracketTree(11));

    expect(columns.map((column) => column.isPairedWithNextColumn)).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it('keeps the ranking groups out of the main chain', () => {
    const tree = buildFakeBracketTree(8);
    const withGroups = {
      ...tree,
      nodes: [
        ...tree.nodes,
        ...buildFakeRankingGroup('MAIN', 'P3', 'Match pour la 3e place', 1, 3),
      ],
    };

    expect(groupTreeColumns(withGroups)).toHaveLength(3);
    expect(countTallestColumn(groupTreeColumns(withGroups))).toBe(4);
  });
});

describe('groupRankingGroups', () => {
  it('groups the nodes outside the chain by group key, titled by the group', () => {
    const tree = buildFakeBracketTree(8);
    const withGroups = {
      ...tree,
      nodes: [
        ...tree.nodes,
        ...buildFakeRankingGroup('MAIN', 'L8', 'Places 5 à 8', 2, 5),
        ...buildFakeRankingGroup('MAIN', 'P3', 'Match pour la 3e place', 1, 3),
      ],
    };

    const groups = groupRankingGroups(withGroups);

    expect(groups.map((group) => [group.groupKey, group.title, group.nodes.length])).toEqual([
      ['MAIN/L8', 'Places 5 à 8', 2],
      ['MAIN/P3', 'Match pour la 3e place', 1],
    ]);
    expect(groupRankingGroups(tree)).toEqual([]);
  });
});

describe('places', () => {
  it.each([
    [{ from: 1, to: 1 }, '1re place'],
    [{ from: 3, to: 3 }, '3e place'],
    [{ from: 3, to: 4 }, '3e–4e places'],
    [{ from: 5, to: 8 }, '5e–8e places'],
  ])('describes %j as %s', (range, expected) => {
    expect(describePlaceRange(range)).toBe(expected);
  });

  it('describes the stake of the winner only', () => {
    const decidingThirdPlace = buildFakeTreeNode({
      winnerPlaces: { from: 3, to: 3 },
      loserPlaces: { from: 4, to: 4 },
    });
    const sharedPlaces = buildFakeTreeNode({ winnerPlaces: { from: 5, to: 6 } });
    const loserOnly = buildFakeTreeNode({ loserPlaces: { from: 5, to: 8 } });

    expect(describeStake(decidingThirdPlace)).toBe('pour la 3e place');
    expect(describeStake(sharedPlaces)).toBe('pour les 5e–6e places');
    expect(describeStake(loserOnly)).toBeNull();
  });
});

describe('match card', () => {
  const alice = buildFakePlayer(1);
  const bob = buildFakePlayer(2);

  it('counts the sets won by each player', () => {
    const match = buildFakeTreeMatch({
      sets: [
        { player1Points: 11, player2Points: 5 },
        { player1Points: 8, player2Points: 11 },
        { player1Points: 11, player2Points: 9 },
      ],
    });

    expect(countSetsWon(match)).toEqual({ player1: 2, player2: 1 });
  });

  it.each([
    [{ status: 'EN_ATTENTE' as const }, 'En attente'],
    [{ status: 'PRET' as const }, 'À jouer'],
    [{ status: 'PRET' as const, tableNumber: 6 }, 'Table 6'],
    [{ status: 'EN_COURS' as const, tableNumber: 6 }, 'En cours · Table 6'],
    [{ status: 'EN_COURS' as const }, 'En cours'],
    [{ status: 'A_VALIDER' as const }, 'Score en validation'],
    [{ status: 'TERMINE' as const }, 'Terminé'],
    [{ status: 'TERMINE' as const, forfeitedPlayerId: bob.id }, 'Forfait'],
  ])('describes the state of %j as %s', (overrides, expected) => {
    expect(describeTreeMatchState(buildFakeTreeMatch(overrides))).toBe(expected);
  });

  it('shows the replacement label while a player is unknown', () => {
    const card = buildMatchCard(
      buildFakeTreeNode({
        slot1Label: 'Vainqueur Barrage 1',
        slot2Label: null,
        match: buildFakeTreeMatch({ player2: bob }),
      }),
    );

    expect(card.rows[0]).toMatchObject({ name: 'Vainqueur Barrage 1', isUnknown: true });
    expect(card.rows[1]).toMatchObject({ name: 'Joueur 2', isUnknown: false });
  });

  it('marks the winner and the forfeited player, and summarizes the match', () => {
    const card = buildMatchCard(
      buildFakeTreeNode({
        roundName: 'Quarts de finale',
        matchLabel: 'Quart de finale 2',
        match: buildFakeTreeMatch({
          status: 'TERMINE',
          player1: alice,
          player2: bob,
          sets: [
            { player1Points: 11, player2Points: 5 },
            { player1Points: 11, player2Points: 9 },
          ],
          winnerId: alice.id,
          forfeitedPlayerId: bob.id,
        }),
      }),
    );

    expect(card.rows.map((row) => [row.isWinner, row.isForfeited])).toEqual([
      [true, false],
      [false, true],
    ]);
    expect(card.scoreLabel).toBe('2 – 0');
    expect(card.ariaLabel).toBe(
      'Quarts de finale, Quart de finale 2 : Joueur 1 contre Joueur 2, Forfait, score 2 – 0, vainqueur Joueur 1',
    );
  });

  it('has no score before any set is played', () => {
    expect(buildMatchCard(buildFakeTreeNode()).scoreLabel).toBeNull();
  });
});
