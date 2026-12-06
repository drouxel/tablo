import { API_ERROR_CODES } from '@tablo/contracts';
import type { ApiFailure } from '../../core/api/api-failure';
import { describeGenericFailure, isApiFailureWithCode } from '../../core/api/api-failure.helper';

export const PIN_REQUIRED_MESSAGE = 'Saisissez le code PIN du juge-arbitre.';
export const INVALID_PIN_MESSAGE = 'Code PIN incorrect. Vérifiez-le et réessayez.';
export const TOO_MANY_ATTEMPTS_MESSAGE =
  'Trop de tentatives. Patientez quelques minutes avant de réessayer.';

export interface LoginFailureOutcome {
  readonly pinErrorMessage: string | null;
  readonly formMessage: string | null;
}

/** Associe un échec de connexion au champ PIN (code refusé) ou à un message général. */
export function resolveLoginFailure(failure: ApiFailure): LoginFailureOutcome {
  if (isApiFailureWithCode(failure, API_ERROR_CODES.invalidPin)) {
    return { pinErrorMessage: INVALID_PIN_MESSAGE, formMessage: null };
  }
  if (isApiFailureWithCode(failure, API_ERROR_CODES.tooManyRequests)) {
    return { pinErrorMessage: null, formMessage: TOO_MANY_ATTEMPTS_MESSAGE };
  }
  return { pinErrorMessage: null, formMessage: describeGenericFailure(failure) };
}

export function isTournamentNotFoundFailure(failure: ApiFailure): boolean {
  return isApiFailureWithCode(failure, API_ERROR_CODES.tournamentNotFound);
}
