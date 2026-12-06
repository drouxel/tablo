import { describe, expect, it } from 'vitest';
import { InvalidPoolMatchResultError } from './pool-match-result';
import { rankPool, resolveTiedGroup } from './pool-ranking';
import { computePlayerStatistics } from './pool-statistics';
import { forfeited, played, straightSetsWin } from './test-support/pool-match-builders';

const orderOf = (ranking: ReturnType<typeof rankPool>) =>
  ranking.standings.map((standing) => standing.playerId);

describe('rankPool scoring', () => {
  const threePlayers = ['a', 'b', 'c'];

  it('gives 2 points per win and 1 per loss and accumulates sets and points', () => {
    const ranking = rankPool({
      playerIds: threePlayers,
      matches: [
        straightSetsWin('a', 'b'),
        played('a', 'c', [11, 5], [11, 5], [5, 11], [11, 5]),
        straightSetsWin('b', 'c'),
      ],
    });

    expect(ranking.isPoolComplete).toBe(true);
    expect(
      ranking.standings.map((standing) => [standing.playerId, standing.rank, standing.matchPoints]),
    ).toEqual([
      ['a', 1, 4],
      ['b', 2, 3],
      ['c', 3, 2],
    ]);
    expect(ranking.standings[0]).toMatchObject({
      wins: 2,
      losses: 0,
      matchesPlayed: 2,
      setsWon: 6,
      setsLost: 1,
      pointsScored: 71,
      pointsConceded: 41,
      isTieUnresolved: false,
    });
  });

  it('credits the win to the second player when he takes more sets', () => {
    const ranking = rankPool({
      playerIds: ['a', 'b'],
      matches: [played('a', 'b', [5, 11], [8, 11], [11, 9], [6, 11])],
    });

    expect(orderOf(ranking)).toEqual(['b', 'a']);
    expect(ranking.standings[0]).toMatchObject({ setsWon: 3, setsLost: 1 });
  });

  it('gives 0 points to a forfeiting player and counts no set or point for a forfeit', () => {
    const ranking = rankPool({
      playerIds: threePlayers,
      matches: [forfeited('a', 'c', 'c'), straightSetsWin('a', 'b'), straightSetsWin('b', 'c')],
    });

    const [first, second, third] = ranking.standings;
    expect([first?.playerId, first?.matchPoints, first?.setsWon]).toEqual(['a', 4, 3]);
    expect([second?.playerId, second?.matchPoints]).toEqual(['b', 3]);
    expect(third).toMatchObject({
      playerId: 'c',
      matchPoints: 1,
      forfeits: 1,
      losses: 2,
      matchesPlayed: 2,
      setsWon: 0,
      setsLost: 3,
    });
  });

  it('credits a forfeit win to player 2 when player 1 forfeits', () => {
    const ranking = rankPool({
      playerIds: ['a', 'b'],
      matches: [forfeited('a', 'b', 'a')],
    });

    expect(orderOf(ranking)).toEqual(['b', 'a']);
    expect(ranking.standings.map((standing) => standing.matchPoints)).toEqual([2, 0]);
  });

  it('flags an incomplete pool and ranks unplayed players together provisionally', () => {
    const ranking = rankPool({
      playerIds: ['a', 'b', 'c', 'd'],
      matches: [straightSetsWin('a', 'b')],
    });

    expect(ranking.isPoolComplete).toBe(false);
    expect(ranking.standings.map((standing) => [standing.playerId, standing.rank])).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 3],
      ['d', 3],
    ]);
    expect(ranking.unresolvedTies).toEqual([['c', 'd']]);
  });

  it('ignores matches played by players outside the pool', () => {
    const ranking = rankPool({
      playerIds: ['a', 'b'],
      matches: [straightSetsWin('a', 'b'), straightSetsWin('a', 'stranger')],
    });

    expect(ranking.standings[0]).toMatchObject({ playerId: 'a', matchPoints: 2, matchesPlayed: 1 });
    expect(ranking.isPoolComplete).toBe(true);
  });

  it('ignores a match whose first player is outside the pool', () => {
    const ranking = rankPool({
      playerIds: ['a', 'b'],
      matches: [straightSetsWin('stranger', 'a'), straightSetsWin('a', 'b')],
    });

    expect(ranking.standings[0]).toMatchObject({ playerId: 'a', matchPoints: 2, matchesPlayed: 1 });
  });

  it('rejects a played match without a winner and a forfeit by a non participant', () => {
    expect(() =>
      rankPool({ playerIds: ['a', 'b'], matches: [played('a', 'b', [11, 5], [5, 11])] }),
    ).toThrow(InvalidPoolMatchResultError);
    expect(() => rankPool({ playerIds: ['a', 'b'], matches: [forfeited('a', 'b', 'c')] })).toThrow(
      InvalidPoolMatchResultError,
    );
  });
});

describe('rankPool tie-breaking', () => {
  const fourPlayers = ['alice', 'bob', 'chloe', 'david'];

  it('puts the head-to-head winner first for a two-player tie, whatever the other results', () => {
    const ranking = rankPool({
      playerIds: fourPlayers,
      matches: [
        played('alice', 'bob', [11, 9], [11, 9], [9, 11], [9, 11], [11, 9]),
        played('alice', 'chloe', [11, 9], [11, 9], [9, 11], [9, 11], [11, 9]),
        straightSetsWin('david', 'alice'),
        straightSetsWin('bob', 'chloe'),
        straightSetsWin('bob', 'david'),
        straightSetsWin('chloe', 'david'),
      ],
    });

    expect(ranking.standings.map((standing) => [standing.playerId, standing.matchPoints])).toEqual([
      ['alice', 5],
      ['bob', 5],
      ['chloe', 4],
      ['david', 4],
    ]);
    expect(ranking.standings.map((standing) => standing.rank)).toEqual([1, 2, 3, 4]);
    expect(ranking.unresolvedTies).toEqual([]);
  });

  it('breaks a three-player tie on the set ratio of the matches between them', () => {
    const ranking = rankPool({
      playerIds: fourPlayers,
      matches: [
        straightSetsWin('alice', 'bob'),
        played('chloe', 'alice', [11, 5], [5, 11], [11, 5], [11, 5]),
        straightSetsWin('bob', 'chloe'),
        straightSetsWin('alice', 'david'),
        straightSetsWin('bob', 'david'),
        straightSetsWin('chloe', 'david'),
      ],
    });

    expect(ranking.standings.map((standing) => [standing.playerId, standing.matchPoints])).toEqual([
      ['alice', 5],
      ['bob', 5],
      ['chloe', 5],
      ['david', 3],
    ]);
    expect(orderOf(ranking)).toEqual(['alice', 'bob', 'chloe', 'david']);
    expect(ranking.unresolvedTies).toEqual([]);
  });

  it('falls back on the general goal-average when the matches between tied players tell nothing', () => {
    const ranking = rankPool({
      playerIds: fourPlayers,
      matches: [
        straightSetsWin('alice', 'bob'),
        straightSetsWin('bob', 'chloe'),
        straightSetsWin('chloe', 'alice'),
        straightSetsWin('alice', 'david', 2),
        straightSetsWin('bob', 'david', 5),
        straightSetsWin('chloe', 'david', 8),
      ],
    });

    expect(orderOf(ranking)).toEqual(['alice', 'bob', 'chloe', 'david']);
    expect(ranking.unresolvedTies).toEqual([]);
  });

  describe('with a perfect tie', () => {
    const perfectTieMatches = [
      straightSetsWin('alice', 'bob'),
      straightSetsWin('bob', 'chloe'),
      straightSetsWin('chloe', 'alice'),
      straightSetsWin('alice', 'david'),
      straightSetsWin('bob', 'david'),
      straightSetsWin('chloe', 'david'),
    ];

    it('flags the tied players to the referee and shares their rank', () => {
      const ranking = rankPool({ playerIds: fourPlayers, matches: perfectTieMatches });

      expect(ranking.unresolvedTies).toEqual([['alice', 'bob', 'chloe']]);
      expect(
        ranking.standings.map((standing) => [
          standing.playerId,
          standing.rank,
          standing.isTieUnresolved,
        ]),
      ).toEqual([
        ['alice', 1, true],
        ['bob', 1, true],
        ['chloe', 1, true],
        ['david', 4, false],
      ]);
    });

    it('applies the referee order and gives each player a distinct rank', () => {
      const ranking = rankPool({
        playerIds: fourPlayers,
        matches: perfectTieMatches,
        manualTieOrder: ['chloe', 'alice', 'bob'],
      });

      expect(orderOf(ranking)).toEqual(['chloe', 'alice', 'bob', 'david']);
      expect(ranking.standings.map((standing) => standing.rank)).toEqual([1, 2, 3, 4]);
      expect(ranking.unresolvedTies).toEqual([]);
    });

    it('keeps the tie flagged while the referee order does not cover every tied player', () => {
      const ranking = rankPool({
        playerIds: fourPlayers,
        matches: perfectTieMatches,
        manualTieOrder: ['chloe', 'alice'],
      });

      expect(ranking.unresolvedTies).toEqual([['alice', 'bob', 'chloe']]);
    });
  });
});

describe('resolveTiedGroup', () => {
  it('relaunches the procedure on each smaller class left by the particular goal-average', () => {
    const matches = [
      straightSetsWin('a', 'b'),
      straightSetsWin('a', 'c'),
      straightSetsWin('d', 'a'),
      straightSetsWin('b', 'c'),
      straightSetsWin('b', 'd'),
      straightSetsWin('c', 'd'),
    ];
    const group = ['a', 'b', 'c', 'd'];

    const classes = resolveTiedGroup(group, matches, computePlayerStatistics(group, matches));

    expect(classes).toEqual([['a'], ['b'], ['c'], ['d']]);
  });

  it('returns a single player as its own class', () => {
    expect(resolveTiedGroup(['a'], [], computePlayerStatistics(['a'], []))).toEqual([['a']]);
  });
});
