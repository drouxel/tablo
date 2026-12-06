import type { MultiBracketPolicy } from '../tournaments/tournament-configuration';

export interface RegistrableBracket {
  readonly id: string;
  readonly exclusiveGroup: string | null;
}

export type RegistrationConflict =
  | { readonly kind: 'MAX_BRACKETS_REACHED'; readonly maximumBracketsPerPlayer: number }
  | {
      readonly kind: 'EXCLUSIVE_GROUP_CONFLICT';
      readonly conflictingBracketIds: readonly string[];
    };

/**
 * Vérifie la politique multi-tableaux du tournoi pour l'inscription d'un joueur à un tableau.
 * Retourne le conflit à signaler au juge-arbitre (qui peut forcer l'inscription), ou `null`.
 */
export function findRegistrationConflict(
  policy: MultiBracketPolicy,
  currentBrackets: readonly RegistrableBracket[],
  bracketToJoin: RegistrableBracket,
): RegistrationConflict | null {
  if (policy.kind === 'MAX_N') {
    return currentBrackets.length >= policy.maximumBracketsPerPlayer
      ? { kind: 'MAX_BRACKETS_REACHED', maximumBracketsPerPlayer: policy.maximumBracketsPerPlayer }
      : null;
  }
  if (policy.kind === 'EXCLUSIVE_GROUPS') {
    return findExclusiveGroupConflict(currentBrackets, bracketToJoin);
  }
  return null;
}

function findExclusiveGroupConflict(
  currentBrackets: readonly RegistrableBracket[],
  bracketToJoin: RegistrableBracket,
): RegistrationConflict | null {
  if (bracketToJoin.exclusiveGroup === null) {
    return null;
  }
  const conflictingBracketIds = currentBrackets
    .filter((bracket) => bracket.exclusiveGroup === bracketToJoin.exclusiveGroup)
    .map((bracket) => bracket.id);
  return conflictingBracketIds.length > 0
    ? { kind: 'EXCLUSIVE_GROUP_CONFLICT', conflictingBracketIds }
    : null;
}
