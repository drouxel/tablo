import type { LiveView } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import {
  buildFakeLiveBracket,
  buildFakeLivePool,
  buildFakeLiveTable,
} from './fake-live-api.test-support';
import {
  buildCarouselSteps,
  countPoolPages,
  findNextCarouselStep,
  hasViewContent,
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

describe('buildCarouselSteps', () => {
  it('skips the views without content', () => {
    const steps = buildCarouselSteps(buildView({ brackets: [buildFakeLiveBracket()] }));

    expect(steps.map((step) => step.view)).toEqual(['tables', 'brackets']);
  });

  it('adds one step per page of pools', () => {
    const steps = buildCarouselSteps(buildView({ pools: buildPools(9) }));

    expect(steps).toEqual([
      { view: 'tables', poolPageIndex: 0 },
      { view: 'pools', poolPageIndex: 0 },
      { view: 'pools', poolPageIndex: 1 },
      { view: 'pools', poolPageIndex: 2 },
    ]);
  });

  it('falls back to the tables when nothing has content', () => {
    expect(buildCarouselSteps(buildView({ tables: [] }))).toEqual([
      { view: 'tables', poolPageIndex: 0 },
    ]);
    expect(buildCarouselSteps(null)).toEqual([{ view: 'tables', poolPageIndex: 0 }]);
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
    expect(findNextCarouselStep(steps, { view: 'tables', poolPageIndex: 0 })).toEqual({
      view: 'pools',
      poolPageIndex: 0,
    });
    expect(findNextCarouselStep(steps, { view: 'pools', poolPageIndex: 1 })).toEqual({
      view: 'tables',
      poolPageIndex: 0,
    });
  });

  it('keeps the current view when its page disappeared', () => {
    expect(resolveCarouselStep(steps, { view: 'pools', poolPageIndex: 7 })).toEqual({
      view: 'pools',
      poolPageIndex: 0,
    });
  });

  it('moves to the first step when the whole view disappeared', () => {
    expect(resolveCarouselStep(steps, { view: 'brackets', poolPageIndex: 0 })).toEqual({
      view: 'tables',
      poolPageIndex: 0,
    });
  });
});
