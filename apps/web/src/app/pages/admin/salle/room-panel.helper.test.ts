import { describe, expect, it } from 'vitest';
import { buildRoomMatch } from '../../../core/room/room-fixture.test-support';
import { buildPendingItems, buildResultItems, findComputedWinnerName } from './room-panel.helper';

const SETS = [
  { player1Points: 11, player2Points: 7 },
  { player1Points: 9, player2Points: 11 },
  { player1Points: 11, player2Points: 6 },
  { player1Points: 11, player2Points: 8 },
];

describe('buildPendingItems', () => {
  const review = buildRoomMatch({
    matchId: 'review',
    status: 'A_VALIDER',
    tableNumber: 4,
    sets: SETS,
    submittedAt: '2026-11-28T14:50:00.000Z',
  });

  it('shows the table, origin, players, sets, score and computed winner', () => {
    const [item] = buildPendingItems([review], new Set(), 'UTC');

    expect(item).toEqual({
      matchId: 'review',
      tableLabel: 'T04',
      origin: 'Poule B · Seniors M',
      players: 'Lucas Martin – Hugo Bernard',
      setsLabel: '11-7 · 9-11 · 11-6 · 11-8',
      scoreLabel: '3 – 1',
      winnerName: 'Lucas Martin',
      submittedAtLabel: '14:50',
      isNew: false,
    });
  });

  it('flags the new arrivals', () => {
    const items = buildPendingItems([review], new Set(['review']), 'UTC');

    expect(items[0]?.isNew).toBe(true);
  });

  it('copes with a missing table and submission time', () => {
    const [item] = buildPendingItems(
      [{ ...review, tableNumber: null, submittedAt: null }],
      new Set(),
    );

    expect(item).toMatchObject({ tableLabel: '', submittedAtLabel: null });
  });
});

describe('findComputedWinnerName', () => {
  it('names the player who won more sets', () => {
    const reversed = buildRoomMatch({
      sets: [
        { player1Points: 5, player2Points: 11 },
        { player1Points: 5, player2Points: 11 },
        { player1Points: 11, player2Points: 5 },
      ],
    });

    expect(findComputedWinnerName(reversed)).toBe('Hugo Bernard');
  });

  it('names nobody on a tie or without sets', () => {
    expect(findComputedWinnerName(buildRoomMatch({ sets: [] }))).toBeNull();
    expect(findComputedWinnerName(buildRoomMatch({ sets: [SETS[0]!, SETS[1]!] }))).toBeNull();
  });
});

describe('buildResultItems', () => {
  it('shows the score of a played match, which can be corrected', () => {
    const played = buildRoomMatch({
      matchId: 'played',
      status: 'TERMINE',
      sets: SETS,
      winnerId: 'p1',
    });

    expect(buildResultItems([played])).toEqual([
      {
        matchId: 'played',
        players: 'Lucas Martin – Hugo Bernard',
        origin: 'Poule B · Seniors M',
        scoreLabel: '3 – 1',
        winnerName: 'Lucas Martin',
        isForfeit: false,
        canCorrect: true,
      },
    ]);
  });

  it('labels a forfeit, which cannot be corrected', () => {
    const forfeit = buildRoomMatch({
      matchId: 'forfeit',
      status: 'TERMINE',
      forfeitedPlayerId: 'p1',
      winnerId: 'p2',
      poolName: null,
    });

    expect(buildResultItems([forfeit])[0]).toMatchObject({
      scoreLabel: 'Forfait',
      winnerName: 'Hugo Bernard',
      isForfeit: true,
      canCorrect: false,
      origin: 'Seniors M',
    });
  });
});
