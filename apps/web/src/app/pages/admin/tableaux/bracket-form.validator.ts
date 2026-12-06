import type { Bracket, BracketConfigurationRequest } from '@tablo/contracts';
import {
  type BracketConfiguration,
  type BracketConfigurationViolation,
  type BracketFormat,
  DEFAULT_POINTS_PER_SET,
  DEFAULT_SETS_TO_WIN,
  findBracketConfigurationViolations,
} from '@tablo/domain';

export const BRACKET_FIELD_ORDER = [
  'name',
  'format',
  'setsToWin',
  'pointsPerSet',
  'exclusiveGroup',
  'poolSize',
  'qualifiersPerPool',
  'hasConsolationFullRanking',
] as const;

export type BracketFieldName = (typeof BRACKET_FIELD_ORDER)[number];

export type BracketErrorCode = BracketConfigurationViolation | 'NAME_ALREADY_USED';

export type BracketFieldErrors = Partial<Record<BracketFieldName, BracketErrorCode>>;

export interface BracketFormValues {
  readonly name: string;
  readonly format: BracketFormat;
  readonly setsToWin: string;
  readonly pointsPerSet: string;
  readonly exclusiveGroup: string;
  readonly poolSize: string;
  readonly qualifiersPerPool: string;
  readonly hasConsolation: boolean;
  readonly hasMainFullRanking: boolean;
  readonly hasConsolationFullRanking: boolean;
}

export interface BracketViolationMapping {
  readonly fieldErrors: BracketFieldErrors;
  readonly hasUnmappedViolation: boolean;
}

const DEFAULT_POOL_SIZE = 4;
const DEFAULT_QUALIFIERS_PER_POOL = 2;

const FIELD_BY_VIOLATION: Readonly<Record<BracketErrorCode, BracketFieldName>> = {
  NAME_REQUIRED: 'name',
  NAME_TOO_LONG: 'name',
  NAME_ALREADY_USED: 'name',
  SETS_TO_WIN_INVALID: 'setsToWin',
  POINTS_PER_SET_INVALID: 'pointsPerSet',
  EXCLUSIVE_GROUP_INVALID: 'exclusiveGroup',
  POOL_SETTINGS_REQUIRED: 'format',
  POOL_SETTINGS_NOT_ALLOWED: 'format',
  POOL_SIZE_INVALID: 'poolSize',
  QUALIFIERS_PER_POOL_INVALID: 'qualifiersPerPool',
  CONSOLATION_FULL_RANKING_REQUIRES_CONSOLATION: 'hasConsolationFullRanking',
};

/** Valeurs initiales d'un nouveau tableau : 3 manches gagnantes de 11 points, poules de 4. */
export function buildInitialBracketFormValues(): BracketFormValues {
  return {
    name: '',
    format: 'POULES_PUIS_TABLEAU',
    setsToWin: String(DEFAULT_SETS_TO_WIN),
    pointsPerSet: String(DEFAULT_POINTS_PER_SET),
    exclusiveGroup: '',
    poolSize: String(DEFAULT_POOL_SIZE),
    qualifiersPerPool: String(DEFAULT_QUALIFIERS_PER_POOL),
    hasConsolation: false,
    hasMainFullRanking: false,
    hasConsolationFullRanking: false,
  };
}

/** Valeurs du formulaire de modification : celles du tableau, complétées des réglages de poules par défaut. */
export function buildBracketFormValues(bracket: Bracket): BracketFormValues {
  const initialValues = buildInitialBracketFormValues();
  const poolPhase = bracket.poolPhase;
  return {
    ...initialValues,
    name: bracket.name,
    format: bracket.format,
    setsToWin: String(bracket.setsToWin),
    pointsPerSet: String(bracket.pointsPerSet),
    exclusiveGroup: bracket.exclusiveGroup ?? '',
    ...(poolPhase === null
      ? {}
      : {
          poolSize: String(poolPhase.poolSize),
          qualifiersPerPool: String(poolPhase.qualifiersPerPool),
          hasConsolation: poolPhase.hasConsolation,
          hasMainFullRanking: poolPhase.hasMainFullRanking,
          hasConsolationFullRanking: poolPhase.hasConsolationFullRanking,
        }),
  };
}

/** Liste les nombres de qualifiés possibles pour une taille de poule : de 1 à taille - 1. */
export function listQualifierOptions(poolSize: string): readonly number[] {
  const size = Number(poolSize);
  return Number.isInteger(size) && size > 1
    ? Array.from({ length: size - 1 }, (_unused, index) => index + 1)
    : [];
}

/** Ramène le nombre de qualifiés sous la taille de poule choisie. */
export function clampQualifiersPerPool(qualifiersPerPool: string, poolSize: string): string {
  const options = listQualifierOptions(poolSize);
  const highestOption = options.at(-1);
  return highestOption !== undefined && Number(qualifiersPerPool) > highestOption
    ? String(highestOption)
    : qualifiersPerPool;
}

/** Construit la requête d'API ; sans groupe saisi ou hors politique de groupes exclusifs, le groupe est `null`. */
export function buildBracketRequest(
  values: BracketFormValues,
  isExclusiveGroupEnabled: boolean,
): BracketConfigurationRequest {
  const exclusiveGroup = values.exclusiveGroup.trim();
  const poolPhase =
    values.format === 'POULES_PUIS_TABLEAU'
      ? {
          poolSize: parseNumber(values.poolSize),
          qualifiersPerPool: parseNumber(values.qualifiersPerPool),
          hasConsolation: values.hasConsolation,
          hasMainFullRanking: values.hasMainFullRanking,
          hasConsolationFullRanking: values.hasConsolation && values.hasConsolationFullRanking,
        }
      : null;
  return {
    name: values.name.trim(),
    format: values.format,
    setsToWin: parseNumber(values.setsToWin),
    pointsPerSet: parseNumber(values.pointsPerSet),
    exclusiveGroup: isExclusiveGroupEnabled && exclusiveGroup.length > 0 ? exclusiveGroup : null,
    poolPhase,
  };
}

/** Valide la saisie avec les règles du domaine ; une erreur par champ, vide si tout est valide. */
export function validateBracketForm(
  values: BracketFormValues,
  isExclusiveGroupEnabled: boolean,
): BracketFieldErrors {
  const request = buildBracketRequest(values, isExclusiveGroupEnabled);
  const violations = findBracketConfigurationViolations(request as BracketConfiguration);
  return mapBracketViolations(violations).fieldErrors;
}

/** Projette des codes de violation, du client ou du serveur, sur les champs du formulaire. */
export function mapBracketViolations(violations: readonly string[]): BracketViolationMapping {
  const fieldErrors: BracketFieldErrors = {};
  let hasUnmappedViolation = false;
  for (const violation of violations) {
    if (isBracketErrorCode(violation)) {
      fieldErrors[FIELD_BY_VIOLATION[violation]] ??= violation;
    } else {
      hasUnmappedViolation = true;
    }
  }
  return { fieldErrors, hasUnmappedViolation };
}

function isBracketErrorCode(code: string): code is BracketErrorCode {
  return Object.hasOwn(FIELD_BY_VIOLATION, code);
}

function parseNumber(inputValue: string): number {
  return inputValue.trim() === '' ? Number.NaN : Number(inputValue);
}
