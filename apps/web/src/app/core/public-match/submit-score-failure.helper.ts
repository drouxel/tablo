import { API_ERROR_CODES } from '@tablo/contracts';
import { type MatchScoreViolation, parseMatchScoreViolation } from '@tablo/domain';
import type { ApiFailure } from '../api/api-failure';
import { describeGenericFailure } from '../api/api-failure.helper';

export type SubmitScoreFailure =
  | { readonly kind: 'invalid-score'; readonly violations: readonly MatchScoreViolation[] }
  | { readonly kind: 'entry-disabled' }
  | { readonly kind: 'state-changed' }
  | { readonly kind: 'rate-limited' }
  | { readonly kind: 'not-found' }
  | { readonly kind: 'technical'; readonly failure: ApiFailure };

/** Classe l'échec d'un envoi de score selon les codes d'erreur publics du serveur. */
export function toSubmitScoreFailure(failure: ApiFailure): SubmitScoreFailure {
  if (failure.kind !== 'api') {
    return { kind: 'technical', failure };
  }
  switch (failure.code) {
    case API_ERROR_CODES.invalidMatchScore:
      return { kind: 'invalid-score', violations: parseViolations(failure.violations) };
    case API_ERROR_CODES.scoreEntryDisabled:
      return { kind: 'entry-disabled' };
    case API_ERROR_CODES.invalidMatchState:
      return { kind: 'state-changed' };
    case API_ERROR_CODES.tooManyRequests:
      return { kind: 'rate-limited' };
    case API_ERROR_CODES.matchNotFound:
      return { kind: 'not-found' };
    default:
      return { kind: 'technical', failure };
  }
}

function parseViolations(rawViolations: readonly string[]): MatchScoreViolation[] {
  return rawViolations
    .map((rawViolation) => parseMatchScoreViolation(rawViolation))
    .filter((violation): violation is MatchScoreViolation => violation !== null);
}

/** Retourne le message français affiché au-dessus du formulaire après un envoi refusé. */
export function describeSubmitScoreFailure(failure: SubmitScoreFailure): string {
  switch (failure.kind) {
    case 'invalid-score':
      return 'Le score est refusé. Corrigez les manches signalées.';
    case 'entry-disabled':
      return 'La saisie par QR code est désactivée. Donnez la feuille au juge-arbitre.';
    case 'state-changed':
      return "Ce match a changé entre-temps. L'écran est à jour.";
    case 'rate-limited':
      return 'Trop de tentatives. Patientez quelques secondes puis réessayez.';
    case 'not-found':
      return "Ce match n'existe plus.";
    case 'technical':
      return describeGenericFailure(failure.failure);
  }
}
