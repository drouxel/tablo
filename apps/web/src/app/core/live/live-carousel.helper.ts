import type { LivePool, LiveView } from '@tablo/contracts';

export type LiveViewKind = 'tables' | 'pools' | 'brackets';

export interface LiveCarouselStep {
  readonly view: LiveViewKind;
  readonly poolPageIndex: number;
}

export const LIVE_VIEW_KINDS: readonly LiveViewKind[] = ['tables', 'pools', 'brackets'];
export const DEFAULT_CAROUSEL_INTERVAL_SECONDS = 15;
export const MINIMUM_CAROUSEL_INTERVAL_SECONDS = 5;
export const MAXIMUM_CAROUSEL_INTERVAL_SECONDS = 120;
export const LIVE_POOLS_PER_PAGE = 4;
export const WIDE_SCREEN_MINIMUM_WIDTH_PIXELS = 1024;

export const FIRST_CAROUSEL_STEP: LiveCarouselStep = { view: 'tables', poolPageIndex: 0 };

/** Lit le paramètre `?intervalle=N` : valeur bornée à 5–120 s, défaut 15 s si elle est invalide. */
export function parseCarouselIntervalSeconds(rawInterval: string | null | undefined): number {
  const trimmedInterval = rawInterval?.trim() ?? '';
  const seconds = trimmedInterval === '' ? Number.NaN : Number(trimmedInterval);
  if (!Number.isFinite(seconds)) {
    return DEFAULT_CAROUSEL_INTERVAL_SECONDS;
  }
  return Math.min(
    MAXIMUM_CAROUSEL_INTERVAL_SECONDS,
    Math.max(MINIMUM_CAROUSEL_INTERVAL_SECONDS, Math.round(seconds)),
  );
}

export function countPoolPages(poolCount: number): number {
  return Math.ceil(poolCount / LIVE_POOLS_PER_PAGE);
}

export function paginatePools(pools: readonly LivePool[], pageIndex: number): readonly LivePool[] {
  const start = pageIndex * LIVE_POOLS_PER_PAGE;
  return pools.slice(start, start + LIVE_POOLS_PER_PAGE);
}

function countViewPages(view: LiveView, viewKind: LiveViewKind): number {
  if (viewKind === 'tables') {
    return view.tables.length > 0 ? 1 : 0;
  }
  return viewKind === 'pools'
    ? countPoolPages(view.pools.length)
    : Math.min(1, view.brackets.length);
}

/** Vrai quand la vue a quelque chose à montrer. */
export function hasViewContent(view: LiveView | null, viewKind: LiveViewKind): boolean {
  return view !== null && countViewPages(view, viewKind) > 0;
}

/** Pages successives du carrousel : les vues vides sont sautées, les poules sont paginées. */
export function buildCarouselSteps(view: LiveView | null): readonly LiveCarouselStep[] {
  if (view === null) {
    return [FIRST_CAROUSEL_STEP];
  }
  const steps = LIVE_VIEW_KINDS.flatMap((viewKind) =>
    Array.from({ length: countViewPages(view, viewKind) }, (_unused, poolPageIndex) => ({
      view: viewKind,
      poolPageIndex,
    })),
  );
  return steps.length === 0 ? [FIRST_CAROUSEL_STEP] : steps;
}

export function isSameCarouselStep(first: LiveCarouselStep, second: LiveCarouselStep): boolean {
  return first.view === second.view && first.poolPageIndex === second.poolPageIndex;
}

export function isSameCarouselStepList(
  first: readonly LiveCarouselStep[],
  second: readonly LiveCarouselStep[],
): boolean {
  return (
    first.length === second.length &&
    first.every((step, index) => isSameCarouselStep(step, second[index] as LiveCarouselStep))
  );
}

/** Ramène l'étape courante dans la liste : même vue si possible, sinon la première étape. */
export function resolveCarouselStep(
  steps: readonly LiveCarouselStep[],
  current: LiveCarouselStep,
): LiveCarouselStep {
  return (
    steps.find((step) => isSameCarouselStep(step, current)) ??
    steps.find((step) => step.view === current.view) ??
    steps[0] ??
    FIRST_CAROUSEL_STEP
  );
}

export function findNextCarouselStep(
  steps: readonly LiveCarouselStep[],
  current: LiveCarouselStep,
): LiveCarouselStep {
  const currentIndex = steps.findIndex((step) => isSameCarouselStep(step, current));
  return steps[(currentIndex + 1) % steps.length] ?? FIRST_CAROUSEL_STEP;
}
