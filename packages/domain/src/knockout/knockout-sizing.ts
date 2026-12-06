import type { KnockoutSizing } from './knockout-types';

export class InvalidKnockoutEntrantCountError extends Error {
  constructor(entrantCount: number) {
    super(`Invalid knockout entrant count: ${entrantCount}`);
  }
}

export function largestPowerOfTwoAtMost(value: number): number {
  let power = 1;
  while (power * 2 <= value) {
    power *= 2;
  }
  return power;
}

export function isPowerOfTwo(value: number): boolean {
  return largestPowerOfTwoAtMost(value) === value;
}

/** Ordre de placement standard (1-based) d'un tableau dont la taille est une puissance de 2. */
export function standardSeedOrder(bracketSize: number): number[] {
  let order = [1, 2];
  for (let size = 4; size <= bracketSize; size *= 2) {
    order = order.flatMap((seed) => [seed, size + 1 - seed]);
  }
  return order;
}

/**
 * Dimensionne un arbre à élimination directe : taille du tableau après barrages, nombre de
 * barrages et d'exemptés. Lève `InvalidKnockoutEntrantCountError` sous 1 engagé.
 */
export function computeKnockoutSizing(entrantCount: number): KnockoutSizing {
  if (!Number.isInteger(entrantCount) || entrantCount < 1) {
    throw new InvalidKnockoutEntrantCountError(entrantCount);
  }
  const bracketSize = largestPowerOfTwoAtMost(entrantCount);
  const barrageCount = entrantCount - bracketSize;
  return {
    entrantCount,
    bracketSize,
    barrageCount,
    exemptCount: bracketSize - barrageCount,
  };
}
