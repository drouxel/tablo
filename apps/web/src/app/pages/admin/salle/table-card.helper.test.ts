import type { RoomMatch, RoomTable } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import { buildTableCards } from './table-card.helper';

const NOW = new Date('2026-11-28T14:53:00.000Z');

function buildMatch(overrides: Partial<RoomMatch> = {}): RoomMatch {
  return {
    matchId: '0190a1b2-c3d4-7e5f-8a6b-000000000010',
    bracketId: '0190a1b2-c3d4-7e5f-8a6b-000000000011',
    bracketName: 'Seniors M',
    poolName: 'B',
    position: 1,
    status: 'EN_COURS',
    tableNumber: 1,
    setsToWin: 3,
    pointsPerSet: 11,
    player1: { id: '0190a1b2-c3d4-7e5f-8a6b-000000000001', displayName: 'Lucas Martin' },
    player2: { id: '0190a1b2-c3d4-7e5f-8a6b-000000000002', displayName: 'Hugo Bernard' },
    sets: null,
    startedAt: '2026-11-28T14:41:00.000Z',
    submittedAt: null,
    finishedAt: null,
    winnerId: null,
    forfeitedPlayerId: null,
    ...overrides,
  };
}

describe('buildTableCards', () => {
  it('describes a free table', () => {
    const tables: RoomTable[] = [{ number: 3, status: 'LIBRE', match: null }];

    expect(buildTableCards(tables, NOW)).toEqual([
      expect.objectContaining({
        tableNumber: 3,
        label: 'T03',
        tone: 'free',
        statusLabel: 'LIBRE',
        matchId: null,
        ariaLabel: 'Table 3, libre',
      }),
    ]);
  });

  it('describes a live match with its call time and elapsed time', () => {
    const tables: RoomTable[] = [{ number: 1, status: 'OCCUPEE', match: buildMatch() }];

    const [card] = buildTableCards(tables, NOW, 'UTC');

    expect(card).toMatchObject({
      label: 'T01',
      tone: 'live',
      statusLabel: 'EN COURS',
      player1Name: 'L. Martin',
      player2Name: 'H. Bernard',
      calledAtLabel: 'appelé à 14:41',
      elapsedLabel: '12 min',
      setsLabel: null,
      scoreLabel: null,
    });
    expect(card?.ariaLabel).toContain('Table 1, en cours, Lucas Martin contre Hugo Bernard');
  });

  it('describes a match to validate with the submitted sets', () => {
    const match = buildMatch({
      status: 'A_VALIDER',
      submittedAt: '2026-11-28T14:50:00.000Z',
      sets: [
        { player1Points: 11, player2Points: 7 },
        { player1Points: 9, player2Points: 11 },
        { player1Points: 11, player2Points: 6 },
        { player1Points: 11, player2Points: 8 },
      ],
    });

    const [card] = buildTableCards([{ number: 2, status: 'OCCUPEE', match }], NOW, 'UTC');

    expect(card).toMatchObject({
      tone: 'review',
      statusLabel: 'À VALIDER',
      setsLabel: '11-7 · 9-11 · 11-6 · 11-8',
      scoreLabel: '3 – 1',
      elapsedLabel: '3 min',
    });
    expect(card?.ariaLabel).toContain('score à valider');
  });

  it('omits the call time and elapsed time when the match carries no instant', () => {
    const match = buildMatch({ startedAt: null });

    const [card] = buildTableCards([{ number: 1, status: 'OCCUPEE', match }], NOW);

    expect(card?.calledAtLabel).toBeNull();
    expect(card?.elapsedLabel).toBeNull();
  });
});
