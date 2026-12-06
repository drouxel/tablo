import { compareRatios } from './ratio';
import {
  pointRatioOf,
  requireStatistics,
  setRatioOf,
  type PlayerPoolStatistics,
} from './pool-statistics';

export interface TieBreakContext {
  readonly subGroupStatistics: ReadonlyMap<string, PlayerPoolStatistics>;
  readonly poolStatistics: ReadonlyMap<string, PlayerPoolStatistics>;
}

/** Critère de départage : `compare` retourne un nombre positif quand le premier joueur est classé devant. */
export interface TieBreaker {
  readonly name: string;
  compare(firstPlayerId: string, secondPlayerId: string, context: TieBreakContext): number;
}

export const subGroupPointsTieBreaker: TieBreaker = {
  name: 'SubGroupPoints',
  compare: (first, second, context) =>
    requireStatistics(context.subGroupStatistics, first).matchPoints -
    requireStatistics(context.subGroupStatistics, second).matchPoints,
};

export const subGroupSetRatioTieBreaker: TieBreaker = {
  name: 'SubGroupSetRatio',
  compare: (first, second, context) =>
    compareRatios(
      setRatioOf(requireStatistics(context.subGroupStatistics, first)),
      setRatioOf(requireStatistics(context.subGroupStatistics, second)),
    ),
};

export const subGroupPointRatioTieBreaker: TieBreaker = {
  name: 'SubGroupPointRatio',
  compare: (first, second, context) =>
    compareRatios(
      pointRatioOf(requireStatistics(context.subGroupStatistics, first)),
      pointRatioOf(requireStatistics(context.subGroupStatistics, second)),
    ),
};

export const globalSetRatioTieBreaker: TieBreaker = {
  name: 'GlobalSetRatio',
  compare: (first, second, context) =>
    compareRatios(
      setRatioOf(requireStatistics(context.poolStatistics, first)),
      setRatioOf(requireStatistics(context.poolStatistics, second)),
    ),
};

export const globalPointRatioTieBreaker: TieBreaker = {
  name: 'GlobalPointRatio',
  compare: (first, second, context) =>
    compareRatios(
      pointRatioOf(requireStatistics(context.poolStatistics, first)),
      pointRatioOf(requireStatistics(context.poolStatistics, second)),
    ),
};

/** Goal-average particulier : matchs disputés entre les joueurs à égalité uniquement. */
export const SUB_GROUP_TIE_BREAKERS: readonly TieBreaker[] = [
  subGroupPointsTieBreaker,
  subGroupSetRatioTieBreaker,
  subGroupPointRatioTieBreaker,
];

/** Goal-average général : tous les matchs de la poule. */
export const GLOBAL_TIE_BREAKERS: readonly TieBreaker[] = [
  globalSetRatioTieBreaker,
  globalPointRatioTieBreaker,
];

/** Applique les critères dans l'ordre et retourne le résultat du premier qui départage, sinon zéro. */
export function compareByTieBreakers(
  tieBreakers: readonly TieBreaker[],
  firstPlayerId: string,
  secondPlayerId: string,
  context: TieBreakContext,
): number {
  for (const tieBreaker of tieBreakers) {
    const comparison = tieBreaker.compare(firstPlayerId, secondPlayerId, context);
    if (comparison !== 0) {
      return comparison;
    }
  }
  return 0;
}
