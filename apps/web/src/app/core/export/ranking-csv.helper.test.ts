import type { BracketRanking } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import { buildRankingsCsv, escapeCsvCell } from './ranking-csv.helper';

function ranking(overrides: Partial<BracketRanking> = {}): BracketRanking {
  return {
    bracketId: '0190a1b2-c3d4-7e5f-8a6b-000000000001',
    bracketName: 'Seniors M',
    isComplete: true,
    sections: [
      {
        title: 'Tableau principal',
        isComplete: true,
        entries: [
          { playerId: 'p1', displayName: 'Léa Martin', placeFrom: 1, placeTo: 1 },
          { playerId: 'p2', displayName: 'Paul Durand', placeFrom: 3, placeTo: 4 },
        ],
      },
    ],
    ...overrides,
  };
}

describe('buildRankingsCsv', () => {
  it('writes a UTF-8 byte order mark, a header and one line per ranked player', () => {
    const csv = buildRankingsCsv([ranking()]);

    expect(csv.startsWith('\uFEFFTableau;Section;Place;Joueur\r\n')).toBe(true);
    expect(csv).toContain('Seniors M;Tableau principal;1;Léa Martin\r\n');
    expect(csv).toContain('Seniors M;Tableau principal;3e–4e;Paul Durand\r\n');
  });

  it('exports every bracket of the tournament', () => {
    const csv = buildRankingsCsv([ranking(), ranking({ bracketName: 'Dames' })]);

    expect(csv.match(/\r\n/g)).toHaveLength(5);
    expect(csv).toContain('Dames;Tableau principal;1;Léa Martin');
  });
});

describe('escapeCsvCell', () => {
  it('quotes cells with separators, quotes and line breaks', () => {
    expect(escapeCsvCell('a;b')).toBe('"a;b"');
    expect(escapeCsvCell('dit "oui"')).toBe('"dit ""oui"""');
    expect(escapeCsvCell('ligne 1\nligne 2')).toBe('"ligne 1\nligne 2"');
    expect(escapeCsvCell('simple')).toBe('simple');
  });

  it('neutralises spreadsheet formulas', () => {
    expect(escapeCsvCell('=SOMME(A1)')).toBe("'=SOMME(A1)");
    expect(escapeCsvCell('@cmd')).toBe("'@cmd");
  });
});
