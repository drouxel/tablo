import type { Player, UpdatePlayerRequest } from '@tablo/contracts';
import {
  DEFAULT_PLAYER_RATING,
  MAX_PLAYER_NAME_LENGTH,
  type PlayerViolation,
  findPlayerViolations,
  normalizePersonName,
} from '@tablo/domain';

export const PLAYER_FIELD_ORDER = ['firstName', 'lastName', 'rating'] as const;

export type PlayerFieldName = (typeof PLAYER_FIELD_ORDER)[number];

export type PlayerFieldErrors = Partial<Record<PlayerFieldName, PlayerViolation>>;

export interface PlayerFormValues {
  readonly firstName: string;
  readonly lastName: string;
  readonly rating: string;
}

export interface PlayerViolationMapping {
  readonly fieldErrors: PlayerFieldErrors;
  readonly hasUnmappedViolation: boolean;
}

const KNOWN_VIOLATIONS: readonly string[] = [
  'FIRST_NAME_REQUIRED',
  'LAST_NAME_REQUIRED',
  'NAME_TOO_LONG',
  'RATING_INVALID',
];

/** Valeurs initiales du formulaire : vide pour un ajout, celles du joueur pour une modification. */
export function buildInitialPlayerFormValues(player: Player | null): PlayerFormValues {
  return {
    firstName: player?.firstName ?? '',
    lastName: player?.lastName ?? '',
    rating: String(player?.rating ?? DEFAULT_PLAYER_RATING),
  };
}

/** Construit la requête d'API depuis la saisie ; un niveau vide vaut le niveau par défaut. */
export function buildPlayerRequest(values: PlayerFormValues): UpdatePlayerRequest {
  return {
    firstName: normalizePersonName(values.firstName),
    lastName: normalizePersonName(values.lastName),
    rating: parseRating(values.rating),
  };
}

/** Valide la saisie avec les règles du domaine ; une erreur par champ, vide si tout est valide. */
export function validatePlayerForm(values: PlayerFormValues): PlayerFieldErrors {
  return mapPlayerViolations(findPlayerViolations(buildPlayerRequest(values)), values).fieldErrors;
}

/** Projette des codes de violation, du client ou du serveur, sur les champs du formulaire. */
export function mapPlayerViolations(
  violations: readonly string[],
  values: PlayerFormValues,
): PlayerViolationMapping {
  const fieldErrors: PlayerFieldErrors = {};
  let hasUnmappedViolation = false;
  for (const violation of violations) {
    if (isPlayerViolation(violation)) {
      fieldErrors[resolveField(violation, values)] ??= violation;
    } else {
      hasUnmappedViolation = true;
    }
  }
  return { fieldErrors, hasUnmappedViolation };
}

function resolveField(violation: PlayerViolation, values: PlayerFormValues): PlayerFieldName {
  switch (violation) {
    case 'FIRST_NAME_REQUIRED':
      return 'firstName';
    case 'LAST_NAME_REQUIRED':
      return 'lastName';
    case 'RATING_INVALID':
      return 'rating';
    case 'NAME_TOO_LONG':
      return normalizePersonName(values.firstName).length > MAX_PLAYER_NAME_LENGTH
        ? 'firstName'
        : 'lastName';
  }
}

function isPlayerViolation(code: string): code is PlayerViolation {
  return KNOWN_VIOLATIONS.includes(code);
}

function parseRating(inputValue: string): number {
  return inputValue.trim() === '' ? DEFAULT_PLAYER_RATING : Number(inputValue);
}
