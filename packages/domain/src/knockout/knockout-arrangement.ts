import { computeKnockoutSizing } from './knockout-sizing';
import type { KnockoutEntrant } from './knockout-types';

const MAX_SEARCH_STEPS = 20000;

interface SearchState {
  best: readonly KnockoutEntrant[];
  bestConflictCount: number;
  remainingSteps: number;
}

/**
 * Réarrange les joueurs de barrage (indices E..N-1) pour éviter les barrages entre joueurs d'une
 * même poule ; les exemptés et les têtes de série fortes de chaque barrage restent en place. Ne
 * lève jamais d'erreur : sans solution, le nombre de conflits est minimisé.
 */
export function arrangeKnockoutEntrants(entrants: readonly KnockoutEntrant[]): KnockoutEntrant[] {
  const { barrageCount, exemptCount } = computeKnockoutSizing(entrants.length);
  const arranged = [...entrants];
  if (barrageCount === 0) {
    return arranged;
  }
  const strongSides = entrants.slice(exemptCount, exemptCount + barrageCount);
  const weakSides = entrants.slice(exemptCount + barrageCount).reverse();
  const bestWeakSides = findBestWeakSides(strongSides, weakSides);
  bestWeakSides.forEach((entrant, index) => {
    arranged[entrants.length - 1 - index] = entrant;
  });
  return arranged;
}

function isConflict(strong: KnockoutEntrant, weak: KnockoutEntrant): boolean {
  return strong.poolId !== null && strong.poolId === weak.poolId;
}

function findBestWeakSides(
  strongSides: readonly KnockoutEntrant[],
  weakSides: readonly KnockoutEntrant[],
): readonly KnockoutEntrant[] {
  const state: SearchState = {
    best: weakSides,
    bestConflictCount: strongSides.filter((strong, index) =>
      isConflict(strong, weakSides[index] as KnockoutEntrant),
    ).length,
    remainingSteps: MAX_SEARCH_STEPS,
  };
  searchAssignments(state, strongSides, weakSides, [], 0);
  return state.best;
}

function searchAssignments(
  state: SearchState,
  strongSides: readonly KnockoutEntrant[],
  weakSides: readonly KnockoutEntrant[],
  chosen: readonly number[],
  conflictCount: number,
): void {
  if (chosen.length === strongSides.length) {
    state.best = chosen.map((index) => weakSides[index] as KnockoutEntrant);
    state.bestConflictCount = conflictCount;
    return;
  }
  const strong = strongSides[chosen.length] as KnockoutEntrant;
  for (let index = 0; index < weakSides.length; index += 1) {
    if (state.bestConflictCount === 0 || state.remainingSteps <= 0) {
      return;
    }
    state.remainingSteps -= 1;
    const nextCount =
      conflictCount + (isConflict(strong, weakSides[index] as KnockoutEntrant) ? 1 : 0);
    if (!chosen.includes(index) && nextCount < state.bestConflictCount) {
      searchAssignments(state, strongSides, weakSides, [...chosen, index], nextCount);
    }
  }
}
