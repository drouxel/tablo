import type { TargetPoolSize } from '../pools/pool-sizing';

export type BracketFormat = 'POULES_PUIS_TABLEAU' | 'TABLEAU_DIRECT' | 'POULE_UNIQUE';

export type BracketStatus = 'BROUILLON' | 'ACTIF';

export interface PoolPhaseSettings {
  readonly poolSize: TargetPoolSize;
  readonly qualifiersPerPool: number;
  readonly hasConsolation: boolean;
  readonly hasMainFullRanking: boolean;
  readonly hasConsolationFullRanking: boolean;
}

export interface BracketConfiguration {
  readonly name: string;
  readonly format: BracketFormat;
  readonly setsToWin: number;
  readonly pointsPerSet: number;
  readonly exclusiveGroup: string | null;
  readonly poolPhase: PoolPhaseSettings | null;
}

export type BracketConfigurationViolation =
  | 'NAME_REQUIRED'
  | 'NAME_TOO_LONG'
  | 'SETS_TO_WIN_INVALID'
  | 'POINTS_PER_SET_INVALID'
  | 'EXCLUSIVE_GROUP_INVALID'
  | 'POOL_SETTINGS_REQUIRED'
  | 'POOL_SETTINGS_NOT_ALLOWED'
  | 'POOL_SIZE_INVALID'
  | 'QUALIFIERS_PER_POOL_INVALID'
  | 'CONSOLATION_FULL_RANKING_REQUIRES_CONSOLATION';

export const SETS_TO_WIN_OPTIONS: readonly number[] = [1, 2, 3, 4];
export const POINTS_PER_SET_OPTIONS: readonly number[] = [11, 15, 21];
export const DEFAULT_SETS_TO_WIN = 3;
export const DEFAULT_POINTS_PER_SET = 11;
export const MAX_BRACKET_NAME_LENGTH = 80;
export const MAX_EXCLUSIVE_GROUP_LENGTH = 40;

/** Retourne chaque règle violée par la configuration sportive d'un tableau. */
export function findBracketConfigurationViolations(
  configuration: BracketConfiguration,
): BracketConfigurationViolation[] {
  return [
    ...findNameViolations(configuration.name),
    ...(SETS_TO_WIN_OPTIONS.includes(configuration.setsToWin)
      ? []
      : (['SETS_TO_WIN_INVALID'] as const)),
    ...(POINTS_PER_SET_OPTIONS.includes(configuration.pointsPerSet)
      ? []
      : (['POINTS_PER_SET_INVALID'] as const)),
    ...(isExclusiveGroupValid(configuration.exclusiveGroup)
      ? []
      : (['EXCLUSIVE_GROUP_INVALID'] as const)),
    ...findPoolPhaseViolations(configuration),
  ];
}

/** Nom d'un tableau normalisé pour comparer l'unicité sans tenir compte de la casse ni des accents. */
export function buildBracketNameKey(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

function findNameViolations(name: string): BracketConfigurationViolation[] {
  const trimmedName = name.trim();
  if (trimmedName.length === 0) {
    return ['NAME_REQUIRED'];
  }
  return trimmedName.length > MAX_BRACKET_NAME_LENGTH ? ['NAME_TOO_LONG'] : [];
}

function isExclusiveGroupValid(exclusiveGroup: string | null): boolean {
  if (exclusiveGroup === null) {
    return true;
  }
  const trimmedGroup = exclusiveGroup.trim();
  return trimmedGroup.length > 0 && trimmedGroup.length <= MAX_EXCLUSIVE_GROUP_LENGTH;
}

function findPoolPhaseViolations(
  configuration: BracketConfiguration,
): BracketConfigurationViolation[] {
  const { format, poolPhase } = configuration;
  if (format !== 'POULES_PUIS_TABLEAU') {
    return poolPhase === null ? [] : ['POOL_SETTINGS_NOT_ALLOWED'];
  }
  if (poolPhase === null) {
    return ['POOL_SETTINGS_REQUIRED'];
  }
  return [
    ...((poolPhase.poolSize as number) === 3 || (poolPhase.poolSize as number) === 4
      ? []
      : (['POOL_SIZE_INVALID'] as const)),
    ...(isQualifierCountValid(poolPhase) ? [] : (['QUALIFIERS_PER_POOL_INVALID'] as const)),
    ...(poolPhase.hasConsolationFullRanking && !poolPhase.hasConsolation
      ? (['CONSOLATION_FULL_RANKING_REQUIRES_CONSOLATION'] as const)
      : []),
  ];
}

function isQualifierCountValid(poolPhase: PoolPhaseSettings): boolean {
  return (
    Number.isInteger(poolPhase.qualifiersPerPool) &&
    poolPhase.qualifiersPerPool >= 1 &&
    poolPhase.qualifiersPerPool < poolPhase.poolSize
  );
}
