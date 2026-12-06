import type { Player } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import type { SheetMatchSource } from '../../../core/room/match-sheet.helper';
import { buildMatchSheetViews, describeMissingMatches } from './match-sheet-view.helper';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const SOURCE: SheetMatchSource = {
  matchId: 'm1',
  bracketId: 'b1',
  bracketName: 'Seniors M',
  poolName: 'B',
  tableNumber: 4,
  setsToWin: 3,
  player1: { id: 'p1', displayName: 'Lucas Martin' },
  player2: { id: 'p2', displayName: 'Marie Le Gall' },
};
const PLAYERS = new Map<string, Player>([
  [
    'p1',
    {
      id: 'p1',
      firstName: 'Lucas',
      lastName: 'Martin',
      rating: 0,
      globalStatus: 'PRESENT',
      bracketIds: [],
    },
  ],
]);
const CONTEXT = {
  tournamentId: TOURNAMENT_ID,
  tournamentName: 'Open de Printemps',
  scoreEntryMode: 'HYBRID' as const,
  publicBaseUrl: 'http://192.168.1.50:3000/',
};

describe('buildMatchSheetViews', () => {
  it('builds a complete sheet with surname in capitals and the individual QR code', () => {
    const [sheet] = buildMatchSheetViews(CONTEXT, [SOURCE], PLAYERS);

    expect(sheet).toMatchObject({
      matchId: 'm1',
      tournamentName: 'Open de Printemps',
      bracketLabel: 'Seniors M · Poule B',
      tableNumber: 4,
      player1Name: 'Lucas MARTIN',
      player2Name: 'Marie LE GALL',
      setNumbers: [1, 2, 3, 4, 5],
      accessUrl: `http://192.168.1.50:3000/t/${TOURNAMENT_ID}/match/m1`,
    });
    expect(sheet?.qr?.pathData).toMatch(/^M/);
  });

  it.each(['PAPER_SHEET', 'QR_CODE'] as const)('has no QR code in %s mode', (scoreEntryMode) => {
    const [sheet] = buildMatchSheetViews({ ...CONTEXT, scoreEntryMode }, [SOURCE], PLAYERS);

    expect(sheet?.qr).toBeNull();
    expect(sheet?.accessUrl).toBeNull();
  });

  it('keeps a match without table and builds no row for unknown rules', () => {
    const [sheet] = buildMatchSheetViews(
      CONTEXT,
      [{ ...SOURCE, tableNumber: null, setsToWin: null }],
      PLAYERS,
    );

    expect(sheet?.tableNumber).toBeNull();
    expect(sheet?.setNumbers).toEqual([]);
  });
});

describe('describeMissingMatches', () => {
  it('says nothing when every match was found', () => {
    expect(describeMissingMatches(0)).toBeNull();
  });

  it('counts the missing matches', () => {
    expect(describeMissingMatches(1)).toBe(
      "1 match demandé est introuvable : il n'est plus à appeler ni sur une table.",
    );
    expect(describeMissingMatches(3)).toBe(
      '3 matchs demandés sont introuvables : ils ne sont plus à appeler ni sur une table.',
    );
  });
});
