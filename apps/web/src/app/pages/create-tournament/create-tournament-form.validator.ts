import type { CreateTournamentRequest } from '@tablo/contracts';
import {
  type MultiBracketPolicy,
  type PinViolation,
  type ScoreEntryMode,
  type TournamentConfigurationViolation,
  findPinViolation,
  findTournamentConfigurationViolations,
} from '@tablo/domain';
import type { MultiBracketPolicyKind } from '../../core/tournament/tournament-labels.helper';

export const CREATE_TOURNAMENT_FIELD_ORDER = [
  'name',
  'date',
  'tableCount',
  'maximumBracketsPerPlayer',
  'pin',
  'pinConfirmation',
  'creationKey',
] as const;

export type CreateTournamentFieldName = (typeof CREATE_TOURNAMENT_FIELD_ORDER)[number];

export type CreateTournamentErrorCode =
  | TournamentConfigurationViolation
  | PinViolation
  | 'PIN_CONFIRMATION_MISMATCH'
  | 'CREATION_KEY_REQUIRED'
  | 'CREATION_KEY_INVALID';

export type CreateTournamentFieldErrors = Partial<
  Record<CreateTournamentFieldName, CreateTournamentErrorCode>
>;

export interface CreateTournamentFormValues {
  readonly name: string;
  readonly date: string;
  readonly tableCount: string;
  readonly policyKind: MultiBracketPolicyKind;
  readonly maximumBracketsPerPlayer: string;
  readonly scoreEntryMode: ScoreEntryMode;
  readonly pin: string;
  readonly pinConfirmation: string;
  readonly creationKey: string;
}

export interface ViolationMapping {
  readonly fieldErrors: CreateTournamentFieldErrors;
  readonly hasUnmappedViolation: boolean;
}

const DEFAULT_TABLE_COUNT = 12;
const DEFAULT_MAXIMUM_BRACKETS_PER_PLAYER = 2;

const FIELD_BY_VIOLATION_CODE: Readonly<
  Record<TournamentConfigurationViolation | PinViolation, CreateTournamentFieldName>
> = {
  NAME_REQUIRED: 'name',
  NAME_TOO_LONG: 'name',
  DATE_INVALID: 'date',
  TABLE_COUNT_OUT_OF_RANGE: 'tableCount',
  MAXIMUM_BRACKETS_PER_PLAYER_INVALID: 'maximumBracketsPerPlayer',
  PIN_TOO_SHORT: 'pin',
  PIN_TOO_LONG: 'pin',
};

export function buildInitialFormValues(todayIsoDate: string): CreateTournamentFormValues {
  return {
    name: '',
    date: todayIsoDate,
    tableCount: String(DEFAULT_TABLE_COUNT),
    policyKind: 'UNLIMITED',
    maximumBracketsPerPlayer: String(DEFAULT_MAXIMUM_BRACKETS_PER_PLAYER),
    scoreEntryMode: 'QR_CODE',
    pin: '',
    pinConfirmation: '',
    creationKey: '',
  };
}

/** Valide le formulaire avec les règles du domaine ; une erreur par champ, vide si tout est valide. */
export function validateCreateTournamentForm(
  values: CreateTournamentFormValues,
  isCreationKeyRequired: boolean,
): CreateTournamentFieldErrors {
  const request = buildCreateTournamentRequest(values);
  const pinViolation = findPinViolation(values.pin);
  const violations = [
    ...findTournamentConfigurationViolations(request),
    ...(pinViolation === null ? [] : [pinViolation]),
  ];
  const fieldErrors = mapViolationsToFieldErrors(violations).fieldErrors;
  return {
    ...fieldErrors,
    ...findPinConfirmationError(values, pinViolation),
    ...findCreationKeyError(values, isCreationKeyRequired),
  };
}

/** Projette des codes de violation, du client ou du serveur, sur les champs du formulaire. */
export function mapViolationsToFieldErrors(violations: readonly string[]): ViolationMapping {
  const fieldErrors: CreateTournamentFieldErrors = {};
  let hasUnmappedViolation = false;
  for (const violation of violations) {
    if (!isKnownViolationCode(violation)) {
      hasUnmappedViolation = true;
      continue;
    }
    fieldErrors[FIELD_BY_VIOLATION_CODE[violation]] ??= violation;
  }
  return { fieldErrors, hasUnmappedViolation };
}

/** Construit la requête d'API depuis les valeurs saisies ; un nombre illisible devient `NaN`. */
export function buildCreateTournamentRequest(
  values: CreateTournamentFormValues,
): CreateTournamentRequest {
  return {
    name: values.name,
    date: values.date,
    tableCount: parseCount(values.tableCount),
    multiBracketPolicy: buildMultiBracketPolicy(values),
    scoreEntryMode: values.scoreEntryMode,
    pin: values.pin,
  };
}

function buildMultiBracketPolicy(values: CreateTournamentFormValues): MultiBracketPolicy {
  return values.policyKind === 'MAX_N'
    ? { kind: 'MAX_N', maximumBracketsPerPlayer: parseCount(values.maximumBracketsPerPlayer) }
    : { kind: values.policyKind };
}

function parseCount(inputValue: string): number {
  return inputValue.trim() === '' ? Number.NaN : Number(inputValue);
}

function isKnownViolationCode(
  code: string,
): code is TournamentConfigurationViolation | PinViolation {
  return Object.hasOwn(FIELD_BY_VIOLATION_CODE, code);
}

function findPinConfirmationError(
  values: CreateTournamentFormValues,
  pinViolation: PinViolation | null,
): CreateTournamentFieldErrors {
  const isMismatch = pinViolation === null && values.pin !== values.pinConfirmation;
  return isMismatch ? { pinConfirmation: 'PIN_CONFIRMATION_MISMATCH' } : {};
}

function findCreationKeyError(
  values: CreateTournamentFormValues,
  isCreationKeyRequired: boolean,
): CreateTournamentFieldErrors {
  const isMissing = isCreationKeyRequired && values.creationKey.trim() === '';
  return isMissing ? { creationKey: 'CREATION_KEY_REQUIRED' } : {};
}
