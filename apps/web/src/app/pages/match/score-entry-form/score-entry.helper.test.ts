import { describe, expect, it } from 'vitest';
import {
  type SetDraft,
  buildScoreEntryView,
  describeSendHint,
  describeSetViolation,
  removeLastSetDraft,
  sanitizePointsText,
  updateSetDraft,
} from './score-entry.helper';

const RULES = { setsToWin: 3, pointsPerSet: 11 };

function drafts(...scores: readonly string[]): SetDraft[] {
  return scores.map((score) => {
    const [player1Text = '', player2Text = ''] = score.split('-');
    return { player1Text, player2Text };
  });
}

function messages(setDrafts: readonly SetDraft[]): (string | null)[] {
  return buildScoreEntryView(setDrafts, RULES).rows.map((row) => row.errorMessage);
}

describe('buildScoreEntryView', () => {
  it('starts with a single empty set and nothing to send', () => {
    const view = buildScoreEntryView([], RULES);

    expect(view.rows).toEqual([
      { setNumber: 1, player1Text: '', player2Text: '', errorMessage: null },
    ]);
    expect(view.setsWon).toEqual({ player1: 0, player2: 0 });
    expect(view.canSend).toBe(false);
  });

  it('flags the third set 11-10 and keeps sending disabled', () => {
    const view = buildScoreEntryView(drafts('11-8', '9-11', '11-10'), RULES);

    expect(view.rows).toHaveLength(3);
    expect(view.rows.map((row) => row.errorMessage)).toEqual([
      null,
      null,
      "2 points d'écart requis",
    ]);
    expect(view.setsWon).toEqual({ player1: 1, player2: 1 });
    expect(view.canSend).toBe(false);
  });

  it('allows sending 11-8, 9-11, 12-10, 11-6 and stops adding sets', () => {
    const view = buildScoreEntryView(drafts('11-8', '9-11', '12-10', '11-6'), RULES);

    expect(view.rows).toHaveLength(4);
    expect(view.rows.every((row) => row.errorMessage === null)).toBe(true);
    expect(view.setsWon).toEqual({ player1: 3, player2: 1 });
    expect(view.sets).toHaveLength(4);
    expect(view.canSend).toBe(true);
  });

  it('shows the next set only once the previous ones are valid and the match is open', () => {
    expect(buildScoreEntryView(drafts('11-8'), RULES).rows).toHaveLength(2);
    expect(buildScoreEntryView(drafts('11-8', '9-11'), RULES).rows).toHaveLength(3);
    expect(buildScoreEntryView(drafts('11-8', '11-9', '11-7'), RULES).rows).toHaveLength(3);
    expect(buildScoreEntryView(drafts('11-8', '5'), RULES).rows).toHaveLength(2);
    expect(buildScoreEntryView(drafts('11-10'), RULES).rows).toHaveLength(1);
  });

  it('keeps an unfinished valid score unsendable', () => {
    const view = buildScoreEntryView(drafts('11-8', '9-11'), RULES);

    expect(view.canSend).toBe(false);
    expect(view.rows[2]).toMatchObject({ player1Text: '', player2Text: '' });
  });

  it('does not judge a set while one of its scores is missing', () => {
    const view = buildScoreEntryView(drafts('11-8', '9-'), RULES);

    expect(view.rows.map((row) => row.errorMessage)).toEqual([null, null]);
    expect(view.sets).toHaveLength(1);
    expect(view.canSend).toBe(false);
  });

  it('explains a winner below the points per set', () => {
    expect(messages(drafts('9-7'))).toEqual(['Le vainqueur doit atteindre 11 points']);
  });

  it('refuses a set entered after the match is decided', () => {
    const setDrafts = drafts('11-5', '11-6', '11-7', '11-8');

    const view = buildScoreEntryView(setDrafts, RULES);

    expect(view.rows).toHaveLength(4);
    expect(view.rows[3]?.errorMessage).toBe('Le match est déjà décidé. Effacez cette manche.');
    expect(view.setsWon).toEqual({ player1: 3, player2: 0 });
    expect(view.canSend).toBe(false);
  });

  it('applies the points per set of the bracket', () => {
    const view = buildScoreEntryView(drafts('21-19'), { setsToWin: 1, pointsPerSet: 21 });

    expect(view.canSend).toBe(true);
    expect(view.rows).toHaveLength(1);
  });

  it('shows the violations returned by the server on their sets', () => {
    const view = buildScoreEntryView(drafts('11-8', '9-11', '12-10', '11-6'), RULES, [
      { code: 'INVALID_SET', setNumber: 2, setViolation: 'TWO_POINT_LEAD_REQUIRED' },
      { code: 'MATCH_NOT_FINISHED' },
    ]);

    expect(view.rows.map((row) => row.errorMessage)).toEqual([
      null,
      "2 points d'écart requis",
      null,
      null,
    ]);
    expect(view.canSend).toBe(true);
  });
});

describe('updateSetDraft', () => {
  it('creates the missing sets and keeps digits only', () => {
    expect(updateSetDraft([], 0, 'player1', ' 1a1 ')).toEqual(drafts('11-'));
  });

  it('updates one side of one set', () => {
    expect(updateSetDraft(drafts('11-8'), 0, 'player2', '9')).toEqual(drafts('11-9'));
  });

  it('drops trailing sets left empty', () => {
    expect(updateSetDraft(drafts('11-8', '9-'), 1, 'player1', '')).toEqual(drafts('11-8'));
    expect(updateSetDraft(drafts('1-'), 0, 'player1', '')).toEqual([]);
  });
});

describe('removeLastSetDraft', () => {
  it('removes the last set only', () => {
    expect(removeLastSetDraft(drafts('11-8', '9-11'))).toEqual(drafts('11-8'));
    expect(removeLastSetDraft([])).toEqual([]);
  });
});

describe('sanitizePointsText', () => {
  it.each([
    ['12', '12'],
    ['-3', '3'],
    ['1.5', '15'],
    ['abc', ''],
    ['12345', '123'],
  ])('turns %s into %s', (rawText, expected) => {
    expect(sanitizePointsText(rawText)).toBe(expected);
  });
});

describe('describeSetViolation', () => {
  it('describes the non natural numbers', () => {
    expect(
      describeSetViolation(
        { code: 'INVALID_SET', setNumber: 1, setViolation: 'POINTS_MUST_BE_NON_NEGATIVE_INTEGERS' },
        RULES,
      ),
    ).toBe('Saisissez des nombres entiers positifs');
  });

  it('has no per-set message for the match-level violations', () => {
    expect(describeSetViolation({ code: 'NO_SETS' }, RULES)).toBeNull();
    expect(describeSetViolation({ code: 'MATCH_NOT_FINISHED' }, RULES)).toBeNull();
  });
});

describe('describeSendHint', () => {
  it('names the number of sets to win while the score is incomplete', () => {
    expect(describeSendHint(buildScoreEntryView(drafts('11-8'), RULES), RULES)).toBe(
      "Saisissez les manches jusqu'à ce qu'un joueur en gagne 3.",
    );
  });

  it('asks to fix the flagged set', () => {
    expect(describeSendHint(buildScoreEntryView(drafts('11-10'), RULES), RULES)).toBe(
      'Corrigez la manche signalée pour envoyer le score.',
    );
  });
});
