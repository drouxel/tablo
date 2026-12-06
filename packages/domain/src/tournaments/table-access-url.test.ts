import { describe, expect, it } from 'vitest';
import {
  buildMatchAccessUrl,
  buildTableAccessUrl,
  normalizePublicBaseUrl,
} from './table-access-url';

const TOURNAMENT_ID = '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b';

describe('normalizePublicBaseUrl', () => {
  it.each([
    ['http://192.168.1.50:3000', 'http://192.168.1.50:3000'],
    ['http://192.168.1.50:3000/', 'http://192.168.1.50:3000'],
    ['  https://tournoi.monclub.fr//  ', 'https://tournoi.monclub.fr'],
    ['https://monclub.fr/tablo/', 'https://monclub.fr/tablo'],
  ])('normalizes "%s"', (value, expectedUrl) => {
    expect(normalizePublicBaseUrl(value)).toBe(expectedUrl);
  });

  it.each(['', 'ftp://monclub.fr', '192.168.1.50:3000', 'http://', 'http://a b', 'http://a?x=1'])(
    'rejects "%s"',
    (value) => {
      expect(normalizePublicBaseUrl(value)).toBeNull();
    },
  );
});

describe('buildTableAccessUrl', () => {
  it('appends the tournament and table path to the base url', () => {
    expect(
      buildTableAccessUrl({
        publicBaseUrl: 'http://192.168.1.50:3000',
        tournamentId: TOURNAMENT_ID,
        tableNumber: 4,
      }),
    ).toBe(`http://192.168.1.50:3000/t/${TOURNAMENT_ID}/table/4`);
  });

  it('does not duplicate the slash of a base url that ends with one', () => {
    expect(
      buildTableAccessUrl({
        publicBaseUrl: 'https://tournoi.monclub.fr/',
        tournamentId: TOURNAMENT_ID,
        tableNumber: 12,
      }),
    ).toBe(`https://tournoi.monclub.fr/t/${TOURNAMENT_ID}/table/12`);
  });
});

describe('buildMatchAccessUrl', () => {
  it('appends the tournament and match path to the base url', () => {
    expect(
      buildMatchAccessUrl({
        publicBaseUrl: 'http://192.168.1.50:3000/',
        tournamentId: TOURNAMENT_ID,
        matchId: 'match-42',
      }),
    ).toBe(`http://192.168.1.50:3000/t/${TOURNAMENT_ID}/match/match-42`);
  });
});
