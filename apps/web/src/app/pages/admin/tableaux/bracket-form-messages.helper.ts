import { API_ERROR_CODES } from '@tablo/contracts';
import { MAX_BRACKET_NAME_LENGTH, MAX_EXCLUSIVE_GROUP_LENGTH } from '@tablo/domain';
import type { ApiFailure } from '../../../core/api/api-failure';
import { describeBracketFailure } from '../../../core/brackets/bracket-labels.helper';
import {
  type BracketErrorCode,
  type BracketFieldErrors,
  type BracketFieldName,
  mapBracketViolations,
} from './bracket-form.validator';

export const INVALID_BRACKET_FORM_MESSAGE =
  'Certaines informations sont invalides. Vérifiez le formulaire.';

export const BRACKET_ERROR_MESSAGES: Readonly<Record<BracketErrorCode, string>> = {
  NAME_REQUIRED: 'Saisissez le nom du tableau.',
  NAME_TOO_LONG: `Le nom ne doit pas dépasser ${MAX_BRACKET_NAME_LENGTH} caractères.`,
  NAME_ALREADY_USED: 'Un tableau porte déjà ce nom.',
  SETS_TO_WIN_INVALID: 'Choisissez entre 1 et 4 manches gagnantes.',
  POINTS_PER_SET_INVALID: 'Choisissez 11, 15 ou 21 points par manche.',
  EXCLUSIVE_GROUP_INVALID: `Le groupe ne doit pas dépasser ${MAX_EXCLUSIVE_GROUP_LENGTH} caractères.`,
  POOL_SETTINGS_REQUIRED: 'Renseignez les réglages des poules.',
  POOL_SETTINGS_NOT_ALLOWED: "Ce format n'a pas de réglages de poules.",
  POOL_SIZE_INVALID: 'Choisissez des poules de 3 ou 4 joueurs.',
  QUALIFIERS_PER_POOL_INVALID:
    'Choisissez au moins 1 qualifié, et moins de qualifiés que de joueurs par poule.',
  CONSOLATION_FULL_RANKING_REQUIRES_CONSOLATION:
    'Le tableau intégral de la consolante exige une consolante.',
};

export const BRACKET_FIELD_HINTS: Readonly<Partial<Record<BracketFieldName, string>>> = {
  exclusiveGroup:
    'Un joueur ne peut pas être inscrit à deux tableaux du même groupe. Laissez vide pour aucun groupe.',
  qualifiersPerPool: 'Nombre de joueurs de chaque poule qui passent au tableau final.',
};

export interface BracketSaveFailureOutcome {
  readonly fieldErrors: BracketFieldErrors;
  readonly formMessage: string | null;
}

/** Traduit un échec d'enregistrement d'un tableau en erreurs de champs et en message général. */
export function resolveBracketSaveFailure(failure: ApiFailure): BracketSaveFailureOutcome {
  if (failure.kind === 'api' && failure.code === API_ERROR_CODES.bracketNameAlreadyUsed) {
    return { fieldErrors: { name: 'NAME_ALREADY_USED' }, formMessage: null };
  }
  if (failure.kind === 'api' && failure.code === API_ERROR_CODES.invalidBracketConfiguration) {
    const { fieldErrors, hasUnmappedViolation } = mapBracketViolations(failure.violations);
    const isExplained = !hasUnmappedViolation && Object.keys(fieldErrors).length > 0;
    return { fieldErrors, formMessage: isExplained ? null : INVALID_BRACKET_FORM_MESSAGE };
  }
  return { fieldErrors: {}, formMessage: describeBracketFailure(failure) };
}
