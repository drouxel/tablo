import type { LiveView } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import { buildFakeBracketTree } from '../../ui/bracket-tree/fake-bracket-tree.test-support';
import {
  buildFakeLiveBracket,
  buildFakeLivePool,
  buildFakeLiveTable,
} from './fake-live-api.test-support';
import {
  buildCarouselSteps,
  countBracketPages,
  countPoolPages,
  findNextCarouselStep,
  hasViewContent,
  paginateBrackets,
  paginatePools,
  parseCarouselIntervalSeconds,
  resolveCarouselStep,
} from './live-carousel.helper';

function buildView(overrides: Partial<LiveView> = {}): LiveView {
  return {
    generatedAt: '2026-11-28T14:41:00.000Z',
    tables: [buildFakeLiveTable(1)],
    pools: [],
    brackets: [],
    ...overrides,
  };
}

function buildPools(count: number) {
  return Array.from({ length: count }, (_unused, index) =>
    buildFakeLivePool({ poolId: `pool-${index}`, name: `Poule ${index + 1}` }),
  );
}

describe('parseCarouselIntervalSeconds', () => {
  it.each([
    ['30', 30],
    ['5', 5],
    ['120', 120],
    ['2', 5],
    ['0', 5],
    ['-10', 5],
    ['600', 120],
    ['12.4', 12],
    [' 20 ', 20],
  ])('reads %s as %s seconds', (rawInterval, expectedSeconds) => {
    expect(parseCarouselIntervalSeconds(rawInterval)).toBe(expectedSeconds);
  });

  it.each([[undefined], [null], [''], ['abc'], ['Infinity'], ['1e999']])(
    'falls back to 15 seconds for %s',
    (rawInterval) => {
      expect(parseCarouselIntervalSeconds(rawInterval)).toBe(15);
    },
  );
});

describe('pool pagination', () => {
  it('counts four pools per page', () => {
    expect([0, 1, 4, 5, 8, 9].map(countPoolPages)).toEqual([0, 1, 1, 2, 2, 3]);
  });

  it('slices the pools of a page', () => {
    const pools = buildPools(6);

    expect(paginatePools(pools, 0).map((pool) => pool.name)).toEqual([
      'Poule 1',
      'Poule 2',
      'Poule 3',
      'Poule 4',
    ]);
    expect(paginatePools(pools, 1).map((pool) => pool.name)).toEqual(['Poule 5', 'Poule 6']);
  });
});

describe('bracket pagination', () => {
  const withTree = (id: string) =>
    buildFakeLiveBracket({ id, name: id, trees: [buildFakeBracketTree(4)] });
  const brackets = [withTree('A'), buildFakeLiveBracket({ id: 'B', name: 'B' }), withTree('C')];

  it('has one page per bracket with a tree', () => {
    expect(countBracketPages(brackets)).toBe(2);
    expect(paginateBrackets(brackets, 0).map((bracket) => bracket.name)).toEqual(['A']);
    expect(paginateBrackets(brackets, 1).map((bracket) => bracket.name)).toEqual(['C']);
  });

  it('has a single page with every bracket when none has a tree', () => {
    const progressOnly = [buildFakeLiveBracket(), buildFakeLiveBracket({ id: 'B' })];

    expect(countBracketPages(progressOnly)).toBe(1);
    expect(paginateBrackets(progressOnly, 0)).toEqual(progressOnly);
    expect(countBracketPages([])).toBe(0);
  });

  it('adds one carousel step per bracket with a tree', () => {
    const steps = buildCarouselSteps(buildView({ brackets }));

    expect(steps).toEqual([
      { view: 'tables', pageIndex: 0 },
      { view: 'brackets', pageIndex: 0 },
      { view: 'brackets', pageIndex: 1 },
    ]);
  });
});

describe('buildCarouselSteps', () => {
  it('skips the views without content', () => {
    const steps = buildCarouselSteps(buildView({ brackets: [buildFakeLiveBracket()] }));

    expect(steps.map((step) => step.view)).toEqual(['tables', 'brackets']);
  });

  it('adds one step per page of pools', () => {
    const steps = buildCarouselSteps(buildView({ pools: buildPools(9) }));

    expect(steps).toEqual([
      { view: 'tables', pageIndex: 0 },
      { view: 'pools', pageIndex: 0 },
      { view: 'pools', pageIndex: 1 },
      { view: 'pools', pageIndex: 2 },
    ]);
  });

  it('falls back to the tables when nothing has content', () => {
    expect(buildCarouselSteps(buildView({ tables: [] }))).toEqual([
      { view: 'tables', pageIndex: 0 },
    ]);
    expect(buildCarouselSteps(null)).toEqual([{ view: 'tables', pageIndex: 0 }]);
  });
});

describe('hasViewContent', () => {
  it('tells which views can be shown', () => {
    const view = buildView({ pools: buildPools(1) });

    expect(hasViewContent(view, 'tables')).toBe(true);
    expect(hasViewContent(view, 'pools')).toBe(true);
    expect(hasViewContent(view, 'brackets')).toBe(false);
    expect(hasViewContent(null, 'tables')).toBe(false);
  });
});

describe('carousel navigation', () => {
  const steps = buildCarouselSteps(buildView({ pools: buildPools(5) }));

  it('goes to the next step and wraps around', () => {
    expect(findNextCarouselStep(steps, { view: 'tables', pageIndex: 0 })).toEqual({
      view: 'pools',
      pageIndex: 0,
    });
    expect(findNextCarouselStep(steps, { view: 'pools', pageIndex: 1 })).toEqual({
      view: 'tables',
      pageIndex: 0,
    });
  });

  it('keeps the current view when its page disappeared', () => {
    expect(resolveCarouselStep(steps, { view: 'pools', pageIndex: 7 })).toEqual({
      view: 'pools',
      pageIndex: 0,
    });
  });

  it('moves to the first step when the whole view disappeared', () => {
    expect(resolveCarouselStep(steps, { view: 'brackets', pageIndex: 0 })).toEqual({
      view: 'tables',
      pageIndex: 0,
    });
  });
});
