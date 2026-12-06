import type { BracketDetail, Player } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import {
  buildCorrectionTarget,
  buildPoolViews,
  formatPoolTitle,
  listMoveTargets,
} from './pool-view.helper';

function buildPlayer(id: string, firstName: string, lastName: string, rating: number): Player {
  return { id, firstName, lastName, rating, globalStatus: 'PRESENT', bracketIds: [] };
}

const PLAYERS = new Map(
  [
    buildPlayer('p1', 'Thomas', 'Fourier', 1500),
    buildPlayer('p2', 'Nathan', 'Roux', 1200),
    buildPlayer('p3', 'Léa', 'Fontaine', 900),
  ].map((player) => [player.id, player]),
);

function buildMatch(
  id: string,
  poolId: string | null,
  position: number,
  player1Id: string | null,
  player2Id: string | null,
) {
  return {
    id,
    poolId,
    position,
    player1Id,
    player2Id,
    status: 'PRET' as const,
    winnerId: null,
    forfeitedPlayerId: null,
    tableNumber: null,
    sets: null,
  };
}

const DETAIL = {
  bracket: {} as BracketDetail['bracket'],
  pools: [
    { id: 'poolA', name: 'A', playerIds: ['p1', 'p2', 'p3'] },
    { id: 'poolB', name: 'B', playerIds: ['p9'] },
  ],
  matches: [
    buildMatch('m2', 'poolA', 2, 'p1', 'p3'),
    buildMatch('m1', 'poolA', 1, 'p1', 'p2'),
    buildMatch('m3', 'poolB', 1, null, 'p9'),
    buildMatch('m4', null, 1, 'p1', 'p2'),
  ],
} satisfies BracketDetail;

describe('buildPoolViews', () => {
  const views = buildPoolViews(DETAIL, PLAYERS);

  it('names the pools and their players', () => {
    expect(views.map(({ title }) => title)).toEqual(['Poule A', 'Poule B']);
    expect(views[0]?.players).toEqual([
      { id: 'p1', name: 'Thomas Fourier', rating: 1500 },
      { id: 'p2', name: 'Nathan Roux', rating: 1200 },
      { id: 'p3', name: 'Léa Fontaine', rating: 900 },
    ]);
  });

  it('lists the matches of each pool in schedule order with abbreviated names', () => {
    expect(views[0]?.matches).toEqual([
      expect.objectContaining({ id: 'm1', position: 1, label: 'T. Fourier – N. Roux' }),
      expect.objectContaining({ id: 'm2', position: 2, label: 'T. Fourier – L. Fontaine' }),
    ]);
  });

  it('shows an unknown player and an undefined opponent', () => {
    expect(views[1]?.players[0]).toEqual({ id: 'p9', name: 'Joueur inconnu', rating: 0 });
    expect(views[1]?.matches[0]?.label).toBe('À définir – Joueur inconnu');
  });
});

describe('listMoveTargets', () => {
  it('offers every pool but the current one', () => {
    const views = buildPoolViews(DETAIL, PLAYERS);

    expect(listMoveTargets(views, 'poolA')).toEqual([{ id: 'poolB', title: 'Poule B' }]);
  });
});

describe('formatPoolTitle', () => {
  it('prefixes the pool name', () => {
    expect(formatPoolTitle('AB')).toBe('Poule AB');
  });
});

describe('match status in pool views', () => {
  const finishedMatch = {
    ...buildMatch('mf', 'poolA', 3, 'p2', 'p3'),
    status: 'TERMINE' as const,
    sets: [
      { player1Points: 11, player2Points: 5 },
      { player1Points: 11, player2Points: 7 },
      { player1Points: 11, player2Points: 9 },
    ],
    winnerId: 'p2',
  };
  const liveMatch = {
    ...buildMatch('ml', 'poolA', 4, 'p1', 'p3'),
    status: 'EN_COURS' as const,
    tableNumber: 3,
  };
  const forfeitMatch = {
    ...buildMatch('mx', 'poolA', 5, 'p1', 'p2'),
    status: 'TERMINE' as const,
    forfeitedPlayerId: 'p1',
    winnerId: 'p2',
  };
  const detail: BracketDetail = {
    ...DETAIL,
    bracket: { setsToWin: 3, pointsPerSet: 11 } as BracketDetail['bracket'],
    matches: [...DETAIL.matches, finishedMatch, liveMatch, forfeitMatch],
  };
  const matches = buildPoolViews(detail, PLAYERS)[0]?.matches ?? [];
  const find = (id: string) => matches.find((match) => match.id === id);

  it('shows the status of every match with its icon, label and tone', () => {
    expect(find('m1')?.status).toMatchObject({ label: 'À appeler', tone: 'info' });
    expect(find('ml')?.status).toMatchObject({ label: 'En cours', tone: 'live' });
    expect(find('mf')?.status).toMatchObject({ label: 'Terminé', tone: 'success' });
  });

  it('shows the table of a match on a table only', () => {
    expect(find('ml')?.tableLabel).toBe('T03');
    expect(find('m1')?.tableLabel).toBeNull();
    expect(find('mf')?.tableLabel).toBeNull();
  });

  it('shows the score of a finished match or the forfeit', () => {
    expect(find('mf')?.scoreLabel).toBe('3 – 0');
    expect(find('mx')?.scoreLabel).toBe('Forfait');
    expect(find('ml')?.scoreLabel).toBeNull();
  });

  it('allows to correct a played match only', () => {
    expect(find('mf')?.canCorrect).toBe(true);
    expect(find('mx')?.canCorrect).toBe(false);
    expect(find('ml')?.canCorrect).toBe(false);
  });

  it('shows no score for a finished match without sets', () => {
    const withoutSets = { ...finishedMatch, sets: null };

    const views = buildPoolViews({ ...detail, matches: [withoutSets] }, PLAYERS);

    expect(views[0]?.matches[0]?.scoreLabel).toBeNull();
  });

  it('builds the correction target of a played match with the bracket rules', () => {
    expect(buildCorrectionTarget(detail, 'mf', PLAYERS)).toEqual({
      matchId: 'mf',
      player1Name: 'Nathan Roux',
      player2Name: 'Léa Fontaine',
      rules: { setsToWin: 3, pointsPerSet: 11 },
      sets: finishedMatch.sets,
    });
  });

  it('builds no correction target for a forfeit, a live match or an unknown match', () => {
    expect(buildCorrectionTarget(detail, 'mx', PLAYERS)).toBeNull();
    expect(buildCorrectionTarget(detail, 'ml', PLAYERS)).toBeNull();
    expect(buildCorrectionTarget(detail, 'unknown', PLAYERS)).toBeNull();
  });

  it('names unknown players in the correction target', () => {
    const unknownPlayersMatch = { ...finishedMatch, id: 'mu', player1Id: null, player2Id: 'p9' };

    const target = buildCorrectionTarget(
      { ...detail, matches: [unknownPlayersMatch] },
      'mu',
      PLAYERS,
    );

    expect(target).toMatchObject({ player1Name: 'Joueur inconnu', player2Name: 'Joueur inconnu' });
  });
});
