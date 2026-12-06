import {
  API_ERROR_CODES,
  type ImportRejectedResponse,
  type RegistrationConflict,
  importRejectedResponseSchema,
  registrationConflictResponseSchema,
} from '@tablo/contracts';
import type { ApiFailure } from '../api/api-failure';
import { describeGenericFailure } from '../api/api-failure.helper';

const PLAYER_FAILURE_MESSAGES: Readonly<Record<string, string>> = {
  [API_ERROR_CODES.playerNotFound]: "Ce joueur n'existe plus. Actualisez la liste.",
  [API_ERROR_CODES.bracketNotFound]: "Ce tableau n'existe plus. Actualisez la page.",
  [API_ERROR_CODES.playerInStartedBracket]:
    'Ce joueur est inscrit à un tableau démarré. Il ne peut pas être supprimé.',
  [API_ERROR_CODES.bracketNotEditable]:
    'Ce tableau est démarré : ses inscriptions ne peuvent plus changer.',
  [API_ERROR_CODES.alreadyRegistered]: 'Ce joueur est déjà inscrit à ce tableau.',
  [API_ERROR_CODES.notRegistered]: "Ce joueur n'est pas inscrit à ce tableau.",
  [API_ERROR_CODES.playerImportRejected]: "Le fichier a été refusé. Corrigez-le avant d'importer.",
};

/** Retourne le message français d'un échec d'action sur un joueur ou une inscription. */
export function describePlayerActionFailure(failure: ApiFailure): string {
  if (failure.kind === 'api') {
    return PLAYER_FAILURE_MESSAGES[failure.code] ?? describeGenericFailure(failure);
  }
  return describeGenericFailure(failure);
}

/** Lit le conflit de politique multi-tableaux d'un refus d'inscription ; `null` pour tout autre échec. */
export function readRegistrationConflict(failure: ApiFailure): RegistrationConflict | null {
  if (failure.kind !== 'api' || failure.code !== API_ERROR_CODES.registrationPolicyConflict) {
    return null;
  }
  const parsedBody = registrationConflictResponseSchema.safeParse(failure.body);
  return parsedBody.success ? parsedBody.data.conflict : null;
}

/** Lit le détail d'un import refusé ligne par ligne ; `null` pour tout autre échec. */
export function readImportRejection(failure: ApiFailure): ImportRejectedResponse | null {
  if (failure.kind !== 'api' || failure.code !== API_ERROR_CODES.playerImportRejected) {
    return null;
  }
  const parsedBody = importRejectedResponseSchema.safeParse(failure.body);
  return parsedBody.success ? parsedBody.data : null;
}
