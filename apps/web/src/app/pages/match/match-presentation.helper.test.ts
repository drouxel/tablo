import { describe, expect, it } from 'vitest';
import { buildFakePublicMatch } from '../../core/public-match/fake-public-match-api.test-support';
import {
  MATCH_STATUS_PRESENTATIONS,
  describeMatchAnnouncement,
  describeMatchContext,
  describeMatchFormat,
  formatMatchTableLabel,
  formatSetsScore,
} from './match-presentation.helper';

describe('describeMatchFormat', () => {
  it('names the sets to win and the points per set', () => {
    expect(describeMatchFormat({ setsToWin: 3, pointsPerSet: 11 })).toBe(
      '3 manches gagnantes · 11 points',
    );
  });

  it('uses the singular for one set', () => {
    expect(describeMatchFormat({ setsToWin: 1, pointsPerSet: 21 })).toBe(
      '1 manche gagnante · 21 points',
    );
  });
});

describe('describeMatchContext', () => {
  it('joins the bracket and the phase', () => {
    expect(describeMatchContext({ bracketName: 'Tableau A', phaseLabel: 'Poule B' }, true)).toBe(
      'Tableau A · Poule B',
    );
  });

  it('keeps the bracket alone without a phase', () => {
    expect(describeMatchContext({ bracketName: 'Tableau A', phaseLabel: null }, true)).toBe(
      'Tableau A',
    );
  });

  it('keeps the phase only when the bracket is already the title', () => {
    expect(describeMatchContext({ bracketName: 'Tableau A', phaseLabel: 'Poule B' }, false)).toBe(
      'Poule B',
    );
    expect(describeMatchContext({ bracketName: 'Tableau A', phaseLabel: null }, false)).toBeNull();
  });
});

describe('formatSetsScore and formatMatchTableLabel', () => {
  it('uses the en dash between the sets and the T07 table label', () => {
    expect(formatSetsScore(3, 1)).toBe('3 – 1');
    expect(formatMatchTableLabel({ tableNumber: 7 })).toBe('T07');
    expect(formatMatchTableLabel({ tableNumber: null })).toBeNull();
  });
});

describe('MATCH_STATUS_PRESENTATIONS', () => {
  it('gives every status a label and a tone', () => {
    expect(Object.values(MATCH_STATUS_PRESENTATIONS).map((entry) => entry.label)).toEqual([
      'En attente',
      'À appeler',
      'En cours',
      'À valider',
      'Terminé',
    ]);
    expect(MATCH_STATUS_PRESENTATIONS.EN_COURS.tone).toBe('live');
  });
});

describe('describeMatchAnnouncement', () => {
  it('announces a free table, with or without a table', () => {
    expect(describeMatchAnnouncement(null, 7)).toBe("Table 7 libre, en attente d'un match.");
    expect(describeMatchAnnouncement(null, null)).toBe('');
  });

  it.each([
    [{ status: 'EN_COURS' }, 'Match en cours sur la table 2. Saisissez le score.'],
    [
      { status: 'EN_COURS', isScoreEntryEnabled: false },
      'Match en cours sur la table 2. Le juge-arbitre saisit le score.',
    ],
    [{ status: 'EN_COURS', tableNumber: null }, 'Match en cours. Saisissez le score.'],
    [{ status: 'A_VALIDER' }, 'Score transmis, en attente de validation.'],
    [{ status: 'TERMINE' }, 'Match terminé.'],
    [{ status: 'PRET' }, "Ce match n'est pas encore appelé sur une table."],
  ] as const)('announces %o', (overrides, announcement) => {
    expect(describeMatchAnnouncement(buildFakePublicMatch(overrides), null)).toBe(announcement);
  });
});
