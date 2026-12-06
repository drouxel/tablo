import {
  API_ERROR_CODES,
  type AffectedMatch,
  correctionBlockedResponseSchema,
  correctionNeedsConfirmationResponseSchema,
} from '@tablo/contracts';
import type { ApiFailure } from '../api/api-failure';

export type CorrectionCascade =
  | { readonly kind: 'blocked'; readonly matches: readonly AffectedMatch[] }
  | { readonly kind: 'needs-confirmation'; readonly matches: readonly AffectedMatch[] };

/** Extrait de l'échec d'une correction la liste des matchs aval bloquants ou à effacer. */
export function extractCorrectionCascade(failure: ApiFailure): CorrectionCascade | null {
  if (failure.kind !== 'api') {
    return null;
  }
  if (failure.code === API_ERROR_CODES.correctionBlocked) {
    const parsed = correctionBlockedResponseSchema.safeParse(failure.body);
    return { kind: 'blocked', matches: parsed.success ? parsed.data.blockingMatches : [] };
  }
  if (failure.code === API_ERROR_CODES.correctionNeedsConfirmation) {
    const parsed = correctionNeedsConfirmationResponseSchema.safeParse(failure.body);
    return {
      kind: 'needs-confirmation',
      matches: parsed.success ? parsed.data.invalidatedMatches : [],
    };
  }
  return null;
}
