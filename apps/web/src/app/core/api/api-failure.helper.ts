import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorResponseSchema } from '@tablo/contracts';
import type { ApiFailure } from './api-failure';

export const NETWORK_FAILURE_MESSAGE = 'Impossible de joindre le serveur. Réessayez.';
export const UNEXPECTED_FAILURE_MESSAGE = 'Une erreur inattendue est survenue. Réessayez.';

const NETWORK_ERROR_STATUS = 0;

/** Convertit une erreur HTTP en échec décrit par le contrat d'erreur de l'API. */
export function toApiFailure(error: unknown): ApiFailure {
  if (!(error instanceof HttpErrorResponse)) {
    return { kind: 'unexpected' };
  }
  if (error.status === NETWORK_ERROR_STATUS) {
    return { kind: 'network' };
  }
  const parsedBody = apiErrorResponseSchema.safeParse(error.error);
  if (!parsedBody.success) {
    return { kind: 'unexpected' };
  }
  return {
    kind: 'api',
    code: parsedBody.data.error,
    violations: parsedBody.data.violations ?? [],
    body: error.error,
  };
}

/** Retourne le message français d'un échec qui n'a pas de traitement propre à l'écran. */
export function describeGenericFailure(failure: ApiFailure): string {
  return failure.kind === 'network' ? NETWORK_FAILURE_MESSAGE : UNEXPECTED_FAILURE_MESSAGE;
}

export function isApiFailureWithCode(failure: ApiFailure, code: string): boolean {
  return failure.kind === 'api' && failure.code === code;
}
