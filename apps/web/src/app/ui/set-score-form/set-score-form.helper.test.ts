import { describe, expect, it } from 'vitest';
import {
  countMaximumSets,
  createSetRows,
  describeScoreViolation,
  evaluateSetRows,
  mapServerViolations,
} from './set-score-form.helper';

const RULES = { setsToWin: 3, pointsPerSet: 11 };

function row(player1Points: string, player2Points: string) {
  return { player1Points, player2Points };
}

describe('createSetRows', () => {
  it('prefills the given sets', () => {
    expect(createSetRows([{ player1Points: 11, player2Points: 7 }], 3)).toEqual([row('11', '7')]);
  });

  it('starts with empty rows when there is no score', () => {
    expect(createSetRows([], 3)).toEqual([row('', ''), row('', ''), row('', '')]);
  });

  it('allows at most 2 x setsToWin - 1 sets', () => {
    expect(countMaximumSets(3)).toBe(5);
    expect(countMaximumSets(1)).toBe(1);
  });
});

describe('evaluateSetRows', () => {
  it('accepts a complete valid score and computes the winner', () => {
    const state = evaluateSetRows(
      [row('11', '7'), row('9', '11'), row('11', '6'), row('11', '8')],
      RULES,
    );

    expect(state.sets).toEqual([
      { player1Points: 11, player2Points: 7 },
      { player1Points: 9, player2Points: 11 },
      { player1Points: 11, player2Points: 6 },
      { player1Points: 11, player2Points: 8 },
    ]);
    expect(state.winnerSide).toBe(1);
    expect(state.setsWonLabel).toBe('3 – 1');
    expect(state.formMessage).toBeNull();
    expect(state.rowMessages).toEqual([null, null, null, null]);
  });

  it('ignores trailing empty rows', () => {
    const state = evaluateSetRows(
      [row('11', '7'), row('11', '7'), row('11', '7'), row('', ''), row('', '')],
      RULES,
    );

    expect(state.sets).toHaveLength(3);
    expect(state.incompleteRowNumbers).toEqual([]);
  });

  it('asks for at least one set when everything is empty', () => {
    const state = evaluateSetRows([row('', ''), row('', '')], RULES);

    expect(state.sets).toBeNull();
    expect(state.formMessage).toBe('Saisissez au moins une manche.');
  });

  it('says the match is not finished when the score is incomplete', () => {
    const state = evaluateSetRows([row('11', '7'), row('11', '5')], RULES);

    expect(state.sets).toBeNull();
    expect(state.formMessage).toBe("Le match n'est pas terminé : un joueur doit gagner 3 manches.");
  });

  it('reports a partially typed row and an empty row in the middle', () => {
    const state = evaluateSetRows([row('11', ''), row('', ''), row('11', '5')], RULES);

    expect(state.sets).toBeNull();
    expect(state.incompleteRowNumbers).toEqual([1, 2]);
    expect(state.formMessage).toBeNull();
  });

  it.each([
    ['11', '10', "Il faut 2 points d'écart pour gagner la manche."],
    ['9', '5', 'Le vainqueur de la manche doit atteindre 11 points.'],
  ])('flags the set %s-%s', (first, second, message) => {
    const state = evaluateSetRows([row(first, second), row('11', '5'), row('11', '5')], RULES);

    expect(state.rowMessages[0]).toBe(message);
    expect(state.sets).toBeNull();
  });

  it('flags non numeric, negative and decimal points', () => {
    const state = evaluateSetRows([row('a', '3'), row('-2', '11'), row('1.5', '11')], RULES);

    expect(state.rowMessages).toEqual([
      'Les points sont des nombres entiers positifs.',
      'Les points sont des nombres entiers positifs.',
      'Les points sont des nombres entiers positifs.',
    ]);
    expect(state.sets).toBeNull();
  });

  it('flags the sets played after the match is over', () => {
    const state = evaluateSetRows(
      [row('11', '5'), row('11', '5'), row('11', '5'), row('11', '5')],
      RULES,
    );

    expect(state.rowMessages[3]).toBe('Le match est déjà terminé : retirez cette manche.');
    expect(state.sets).toBeNull();
  });

  it('accepts extended sets beyond the points per set', () => {
    const state = evaluateSetRows([row('14', '12'), row('11', '5'), row('11', '5')], RULES);

    expect(state.sets).toHaveLength(3);
  });
});

describe('describeScoreViolation', () => {
  it('describes the whole-score violations', () => {
    expect(describeScoreViolation({ code: 'NO_SETS' }, RULES)).toBe(
      'Saisissez au moins une manche.',
    );
    expect(
      describeScoreViolation({ code: 'MATCH_NOT_FINISHED' }, { setsToWin: 2, pointsPerSet: 11 }),
    ).toBe("Le match n'est pas terminé : un joueur doit gagner 2 manches.");
    expect(
      describeScoreViolation(
        { code: 'INVALID_SET', setNumber: 1, setViolation: 'POINTS_MUST_BE_NON_NEGATIVE_INTEGERS' },
        RULES,
      ),
    ).toBe('Les points sont des nombres entiers positifs.');
  });
});

describe('mapServerViolations', () => {
  it('maps set violations to their row and the others to the form', () => {
    const messages = mapServerViolations(
      [
        'INVALID_SET:2:TWO_POINT_LEAD_REQUIRED',
        'SETS_AFTER_MATCH_END:4',
        'MATCH_NOT_FINISHED',
        'NO_SETS',
        'MATCH_NOT_FINISHED',
      ],
      RULES,
    );

    expect(messages.rowMessages.get(1)).toBe("Il faut 2 points d'écart pour gagner la manche.");
    expect(messages.rowMessages.get(3)).toBe('Le match est déjà terminé : retirez cette manche.');
    expect(messages.formMessages).toEqual([
      "Le match n'est pas terminé : un joueur doit gagner 3 manches.",
      'Saisissez au moins une manche.',
    ]);
  });

  it('keeps an unknown violation as a generic message', () => {
    const messages = mapServerViolations(['SOMETHING:WEIRD'], RULES);

    expect(messages.formMessages).toEqual(['Le serveur refuse ce score. Vérifiez les manches.']);
    expect(messages.rowMessages.size).toBe(0);
  });
});
