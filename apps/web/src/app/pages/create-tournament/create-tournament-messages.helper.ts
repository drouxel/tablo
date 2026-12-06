import { API_ERROR_CODES } from '@tablo/contracts';
import {
  MAX_TABLE_COUNT,
  MAX_TOURNAMENT_NAME_LENGTH,
  MIN_TABLE_COUNT,
  PIN_MAX_LENGTH,
  PIN_MIN_LENGTH,
} from '@tablo/domain';
import type { ApiFailure } from '../../core/api/api-failure';
import { describeGenericFailure } from '../../core/api/api-failure.helper';
import {
  type CreateTournamentErrorCode,
  type CreateTournamentFieldErrors,
  type CreateTournamentFieldName,
  mapViolationsToFieldErrors,
} from './create-tournament-form.validator';

export const INVALID_FORM_MESSAGE =
  'Certaines informations sont invalides. Vérifiez le formulaire.';

export const CREATE_TOURNAMENT_ERROR_MESSAGES: Readonly<Record<CreateTournamentErrorCode, string>> =
  {
    NAME_REQUIRED: 'Saisissez le nom du tournoi.',
    NAME_TOO_LONG: `Le nom ne doit pas dépasser ${MAX_TOURNAMENT_NAME_LENGTH} caractères.`,
    DATE_INVALID: 'Saisissez une date valide.',
    TABLE_COUNT_OUT_OF_RANGE: `Saisissez un nombre de tables entre ${MIN_TABLE_COUNT} et ${MAX_TABLE_COUNT}.`,
    MAXIMUM_BRACKETS_PER_PLAYER_INVALID: 'Saisissez un nombre de tableaux supérieur ou égal à 1.',
    PIN_TOO_SHORT: `Le code PIN doit contenir au moins ${PIN_MIN_LENGTH} caractères.`,
    PIN_TOO_LONG: `Le code PIN ne doit pas dépasser ${PIN_MAX_LENGTH} caractères.`,
    PIN_CONFIRMATION_MISMATCH: 'Les deux codes PIN sont différents.',
    CREATION_KEY_REQUIRED: "Saisissez la clé de création de l'instance.",
    CREATION_KEY_INVALID: 'Cette clé de création est incorrecte.',
  };

export const CREATE_TOURNAMENT_FIELD_HINTS: Readonly<
  Partial<Record<CreateTournamentFieldName, string>>
> = {
  tableCount: `Entre ${MIN_TABLE_COUNT} et ${MAX_TABLE_COUNT} tables.`,
  creationKey: 'Cette instance exige une clé pour créer un tournoi.',
  pin: `Au moins ${PIN_MIN_LENGTH} caractères. Il protège l'espace juge-arbitre.`,
};

export interface CreationFailureOutcome {
  readonly fieldErrors: CreateTournamentFieldErrors;
  readonly formMessage: string | null;
}

/** Traduit un échec de création en erreurs de champs et en message général. */
export function resolveCreationFailure(failure: ApiFailure): CreationFailureOutcome {
  if (failure.kind === 'api' && failure.code === API_ERROR_CODES.creationKeyInvalid) {
    return { fieldErrors: { creationKey: 'CREATION_KEY_INVALID' }, formMessage: null };
  }
  if (failure.kind === 'api' && failure.code === API_ERROR_CODES.invalidTournamentConfiguration) {
    const { fieldErrors, hasUnmappedViolation } = mapViolationsToFieldErrors(failure.violations);
    const isExplained = !hasUnmappedViolation && Object.keys(fieldErrors).length > 0;
    return { fieldErrors, formMessage: isExplained ? null : INVALID_FORM_MESSAGE };
  }
  return { fieldErrors: {}, formMessage: describeGenericFailure(failure) };
}
