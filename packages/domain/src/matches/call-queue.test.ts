import { describe, expect, it } from 'vitest';
import {
  buildCallQueue,
  computeLastFinishedAt,
  findBusyPlayers,
  sortCallQueue,
  type QueueSourceMatch,
} from './call-queue';

const match = (overrides: Partial<QueueSourceMatch> & { id: string }): QueueSourceMatch => ({
  bracketId: 'A',
  poolId: 'pool',
  position: 1,
  status: 'PRET',
  player1Id: 'p1',
  player2Id: 'p2',
  tableNumber: null,
  ...overrides,
});

const at = (time: string) => new Date(`2026-11-28T${time}:00.000Z`);

describe('findBusyPlayers', () => {
  const matches = [
    match({
      id: 'live',
      status: 'EN_COURS',
      tableNumber: 3,
      player1Id: 'lucas',
      player2Id: 'paul',
    }),
    match({
      id: 'review',
      status: 'A_VALIDER',
      tableNumber: 5,
      player1Id: 'hugo',
      player2Id: 'adam',
    }),
    match({ id: 'done', status: 'TERMINE', player1Id: 'remi', player2Id: 'sam' }),
  ];

  it('reports players on a table or awaiting validation with their table', () => {
    expect(findBusyPlayers(matches, ['lucas', 'adam', 'remi', 'unknown'])).toEqual([
      { playerId: 'lucas', tableNumber: 3 },
      { playerId: 'adam', tableNumber: 5 },
    ]);
  });

  it('reports a player once', () => {
    const doubled = [
      ...matches,
      match({
        id: 'other',
        status: 'EN_COURS',
        tableNumber: 9,
        player1Id: 'lucas',
        player2Id: 'x',
      }),
    ];

    expect(findBusyPlayers(doubled, ['lucas'])).toEqual([{ playerId: 'lucas', tableNumber: 3 }]);
  });
});

describe('computeLastFinishedAt', () => {
  it('keeps the latest end time of played matches only', () => {
    const lastFinishedAt = computeLastFinishedAt([
      {
        status: 'TERMINE',
        player1Id: 'a',
        player2Id: 'b',
        forfeitedPlayerId: null,
        finishedAt: at('09:00'),
      },
      {
        status: 'TERMINE',
        player1Id: 'a',
        player2Id: 'c',
        forfeitedPlayerId: null,
        finishedAt: at('10:00'),
      },
      {
        status: 'TERMINE',
        player1Id: 'a',
        player2Id: 'd',
        forfeitedPlayerId: null,
        finishedAt: at('09:30'),
      },
      {
        status: 'TERMINE',
        player1Id: 'e',
        player2Id: 'f',
        forfeitedPlayerId: 'e',
        finishedAt: at('11:00'),
      },
      { status: 'PRET', player1Id: 'g', player2Id: 'h', forfeitedPlayerId: null, finishedAt: null },
      {
        status: 'TERMINE',
        player1Id: 'i',
        player2Id: null,
        forfeitedPlayerId: null,
        finishedAt: null,
      },
    ]);

    expect(lastFinishedAt.get('a')).toEqual(at('10:00'));
    expect(lastFinishedAt.get('b')).toEqual(at('09:00'));
    expect(lastFinishedAt.has('e')).toBe(false);
    expect(lastFinishedAt.has('g')).toBe(false);
  });
});

describe('buildCallQueue', () => {
  it('lists ready matches with busy players and rest times', () => {
    const queue = buildCallQueue(
      [
        match({
          id: 'live',
          status: 'EN_COURS',
          tableNumber: 3,
          player1Id: 'lucas',
          player2Id: 'x',
        }),
        match({ id: 'blocked', player1Id: 'lucas', player2Id: 'paul' }),
        match({ id: 'free', position: 2, player1Id: 'hugo', player2Id: 'adam' }),
        match({ id: 'waiting', status: 'EN_ATTENTE', player1Id: 'hugo', player2Id: null }),
      ],
      new Map([['paul', at('10:00')]]),
    );

    expect(queue.map((entry) => entry.matchId)).toEqual(['blocked', 'free']);
    expect(queue[0]).toMatchObject({
      busyPlayers: [{ playerId: 'lucas', tableNumber: 3 }],
      player1LastFinishedAt: null,
      player2LastFinishedAt: at('10:00'),
    });
    expect(queue[1]?.busyPlayers).toEqual([]);
  });
});

describe('sortCallQueue', () => {
  const queue = buildCallQueue(
    [
      match({ id: 'recent', player1Id: 'a', player2Id: 'b' }),
      match({ id: 'fresh', player1Id: 'c', player2Id: 'd' }),
      match({ id: 'rested', player1Id: 'e', player2Id: 'f' }),
    ],
    new Map([
      ['a', at('11:50')],
      ['b', at('09:00')],
      ['e', at('10:00')],
      ['f', at('10:10')],
    ]),
  );
  const now = at('12:00');

  it('keeps the received order in bracket order mode', () => {
    expect(sortCallQueue(queue, 'BRACKET_ORDER', now).map((entry) => entry.matchId)).toEqual([
      'recent',
      'fresh',
      'rested',
    ]);
  });

  it('puts first the matches whose players rested the longest, never played counting as rested', () => {
    expect(sortCallQueue(queue, 'LONGEST_REST', now).map((entry) => entry.matchId)).toEqual([
      'fresh',
      'rested',
      'recent',
    ]);
  });

  it('does not modify the received list', () => {
    const copy = sortCallQueue(queue, 'LONGEST_REST', now);

    expect(copy).not.toBe(queue);
    expect(queue.map((entry) => entry.matchId)).toEqual(['recent', 'fresh', 'rested']);
  });
});
