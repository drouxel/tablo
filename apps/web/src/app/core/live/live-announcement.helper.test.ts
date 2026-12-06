import { describe, expect, it } from 'vitest';
import type { LiveView } from '@tablo/contracts';
import { buildFakeLiveMatch, buildFakeLiveTable } from './fake-live-api.test-support';
import { describeNewCalls } from './live-announcement.helper';

function buildView(tables: LiveView['tables']): LiveView {
  return { generatedAt: '2026-11-28T14:41:00.000Z', tables, pools: [], brackets: [] };
}

const BOB_VS_DAVID = buildFakeLiveMatch({
  matchId: 'bob-david',
  tableNumber: 6,
  player1: { id: 'bob', displayName: 'Bob' },
  player2: { id: 'david', displayName: 'David' },
});

describe('describeNewCalls', () => {
  it('announces nothing on the first snapshot', () => {
    expect(describeNewCalls(null, buildView([buildFakeLiveTable(6, BOB_VS_DAVID)]))).toBe('');
  });

  it('announces a match that appeared on a table', () => {
    const previous = buildView([buildFakeLiveTable(6)]);
    const next = buildView([buildFakeLiveTable(6, BOB_VS_DAVID)]);

    expect(describeNewCalls(previous, next)).toBe('Table 6 : Bob contre David');
  });

  it('does not repeat a match already on a table', () => {
    const view = buildView([buildFakeLiveTable(6, BOB_VS_DAVID)]);

    expect(describeNewCalls(view, view)).toBe('');
  });

  it('announces several new matches and skips the ones waiting for validation', () => {
    const other = buildFakeLiveMatch({
      matchId: 'other',
      player1: { id: 'a', displayName: 'Alice' },
      player2: { id: 'c', displayName: 'Carole' },
    });
    const validating = buildFakeLiveMatch({ matchId: 'validating', status: 'A_VALIDER' });
    const next = buildView([
      buildFakeLiveTable(1, other),
      buildFakeLiveTable(6, BOB_VS_DAVID),
      buildFakeLiveTable(7, validating),
    ]);

    expect(describeNewCalls(buildView([]), next)).toBe(
      'Table 1 : Alice contre Carole. Table 6 : Bob contre David',
    );
  });
});
