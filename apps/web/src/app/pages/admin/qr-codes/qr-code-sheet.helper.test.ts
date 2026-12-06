import { describe, expect, it } from 'vitest';
import { LABELS_PER_PAGE, buildQrLabels, paginateLabels } from './qr-code-sheet.helper';

const TOURNAMENT_ID = '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b';

describe('buildQrLabels', () => {
  it('builds one label per table with the exact access URL', () => {
    const labels = buildQrLabels({
      tournamentId: TOURNAMENT_ID,
      tableCount: 12,
      publicBaseUrl: 'http://192.168.1.50:3000',
    });

    expect(labels).toHaveLength(12);
    expect(labels.map((label) => label.tableNumber)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    expect(labels[3]?.accessUrl).toBe(
      'http://192.168.1.50:3000/t/0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b/table/4',
    );
  });

  it('ignores a trailing slash of the base URL', () => {
    const [firstLabel] = buildQrLabels({
      tournamentId: TOURNAMENT_ID,
      tableCount: 1,
      publicBaseUrl: 'https://tablo.example.org/',
    });

    expect(firstLabel?.accessUrl).toBe(`https://tablo.example.org/t/${TOURNAMENT_ID}/table/1`);
  });
});

describe('paginateLabels', () => {
  const numbers = (count: number) => Array.from({ length: count }, (_unused, index) => index + 1);

  it('prints six labels per page', () => {
    expect(LABELS_PER_PAGE).toBe(6);
  });

  it('fills pages of six and keeps the remainder on the last page', () => {
    const pages = paginateLabels(numbers(14));

    expect(pages.map((page) => page.length)).toEqual([6, 6, 2]);
    expect(pages[2]).toEqual([13, 14]);
  });

  it('does not add an empty page after an exact multiple', () => {
    expect(paginateLabels(numbers(12))).toHaveLength(2);
    expect(paginateLabels(numbers(6))).toHaveLength(1);
  });

  it('returns no page without label', () => {
    expect(paginateLabels([])).toEqual([]);
  });
});
