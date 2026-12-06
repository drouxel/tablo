import { describe, expect, it } from 'vitest';
import { planForfeitCascade, type CascadeMatch } from './forfeit-cascade';

const match = (
  id: string,
  status: CascadeMatch['status'],
  player1Id: string | null,
  player2Id: string | null,
): CascadeMatch => ({ id, status, player1Id, player2Id, tableNumber: null });

describe('planForfeitCascade', () => {
  it('awards every unfinished match of the forfeiting player to his opponent', () => {
    const awards = planForfeitCascade(
      [
        match('ready', 'PRET', 'lucas', 'paul'),
        match('live', 'EN_COURS', 'hugo', 'lucas'),
        match('review', 'A_VALIDER', 'lucas', 'nathan'),
      ],
      'lucas',
    );

    expect(awards).toEqual([
      { matchId: 'ready', forfeitedPlayerId: 'lucas' },
      { matchId: 'live', forfeitedPlayerId: 'lucas' },
      { matchId: 'review', forfeitedPlayerId: 'lucas' },
    ]);
  });

  it('leaves finished matches and other players matches untouched', () => {
    const awards = planForfeitCascade(
      [match('done', 'TERMINE', 'lucas', 'paul'), match('other', 'PRET', 'hugo', 'paul')],
      'lucas',
    );

    expect(awards).toEqual([]);
  });

  it('does not award a waiting match whose opponent is still unknown', () => {
    expect(planForfeitCascade([match('tree', 'EN_ATTENTE', 'lucas', null)], 'lucas')).toEqual([]);
    expect(planForfeitCascade([match('tree', 'PRET', 'lucas', null)], 'lucas')).toEqual([]);
  });
});
