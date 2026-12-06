import { describe, expect, it } from 'vitest';
import { buildRoomMatch } from '../../../core/room/room-fixture.test-support';
import {
  canCorrectResult,
  describeActionSuccess,
  describeMatchDialogHeading,
  listMatchActions,
} from './match-dialog.helper';

const LIVE = buildRoomMatch({ status: 'EN_COURS', tableNumber: 4 });
const REVIEW = buildRoomMatch({ status: 'A_VALIDER', tableNumber: 4, sets: [] });
const FINISHED = buildRoomMatch({
  status: 'TERMINE',
  tableNumber: null,
  sets: [{ player1Points: 11, player2Points: 5 }],
  winnerId: 'p1',
});
const FORFEIT = buildRoomMatch({
  status: 'TERMINE',
  tableNumber: null,
  forfeitedPlayerId: 'p1',
  winnerId: 'p2',
});

describe('listMatchActions', () => {
  it('offers the live match actions, the sheet only when it is available', () => {
    expect(listMatchActions(LIVE, true)).toEqual([
      'enter-score',
      'move',
      'unassign',
      'forfeit',
      'print-sheet',
    ]);
    expect(listMatchActions(LIVE, false)).not.toContain('print-sheet');
  });

  it('offers to validate, correct and reject a submitted score', () => {
    expect(listMatchActions(REVIEW, true)).toEqual([
      'validate',
      'correct-and-validate',
      'reject',
      'forfeit',
    ]);
  });

  it('offers to correct a played match only', () => {
    expect(listMatchActions(FINISHED, true)).toEqual(['correct-result']);
    expect(listMatchActions(FORFEIT, true)).toEqual([]);
    expect(canCorrectResult(FINISHED)).toBe(true);
    expect(canCorrectResult(FORFEIT)).toBe(false);
    expect(canCorrectResult(LIVE)).toBe(false);
  });

  it('offers nothing for a match that is not on a table', () => {
    expect(listMatchActions(buildRoomMatch({ status: 'PRET' }), true)).toEqual([]);
  });
});

describe('describeMatchDialogHeading', () => {
  it('names the table and the bracket of a match on a table', () => {
    expect(describeMatchDialogHeading(LIVE, 'view')).toBe('T04 · Seniors M');
  });

  it('names the pool and the bracket of a finished match', () => {
    expect(describeMatchDialogHeading(FINISHED, 'view')).toBe('Poule B · Seniors M');
  });

  it.each([
    ['enter-score', 'Saisir le score'],
    ['correct-and-validate', 'Corriger et valider'],
    ['correct-result', 'Corriger le score'],
    ['move', 'Déplacer le match'],
    ['forfeit', 'Déclarer un forfait'],
    ['reject', 'Rejeter le score'],
  ] as const)('titles the %s step', (mode, heading) => {
    expect(describeMatchDialogHeading(LIVE, mode)).toBe(heading);
  });
});

describe('describeActionSuccess', () => {
  it.each([
    ['unassign', '', 'Appel annulé. Le match repasse dans la file.'],
    ['move', 'T05', 'Match déplacé vers T05.'],
    ['reject', '', 'Score rejeté. Le match repasse en cours sur T04.'],
    ['validate', '', 'Match validé. T04 est libre.'],
    ['enter-score', '', 'Match validé. T04 est libre.'],
    ['correct-and-validate', '', 'Match validé. T04 est libre.'],
    ['correct-result', '', 'Score corrigé.'],
    ['forfeit', 'Lucas Martin', 'Forfait déclaré pour Lucas Martin.'],
    ['print-sheet', '', ''],
  ] as const)('confirms %s', (action, detail, message) => {
    expect(describeActionSuccess(action, LIVE, detail)).toBe(message);
  });

  it('writes no table when the match has none', () => {
    expect(describeActionSuccess('validate', FINISHED)).toBe('Match validé.  est libre.');
  });
});
