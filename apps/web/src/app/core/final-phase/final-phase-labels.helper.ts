import {
  API_ERROR_CODES,
  type FinalPhaseBlocker,
  type LiveStanding,
  finalPhaseNotReadyResponseSchema,
} from '@tablo/contracts';
import type { ApiFailure } from '../api/api-failure';
import { describeGenericFailure } from '../api/api-failure.helper';

const BLOCKER_LABELS: Readonly<Record<FinalPhaseBlocker, string>> = {
  POOLS_NOT_FINISHED: 'Poules non terminées',
  UNRESOLVED_TIES: 'Égalités à trancher',
  NOT_ENOUGH_PLAYERS: 'Pas assez de joueurs',
};

const FAILURE_MESSAGES: Readonly<Record<string, string>> = {
  [API_ERROR_CODES.finalPhaseAlreadyGenerated]: 'Le tableau final est déjà généré.',
  [API_ERROR_CODES.finalPhaseNotApplicable]: "Ce tableau n'a pas de phase finale.",
  [API_ERROR_CODES.finalPhaseNotGenerated]: "Il n'y a pas de tableau final à annuler.",
  [API_ERROR_CODES.finalPhaseResetRefused]:
    "Impossible d'annuler le tableau final : des matchs ont déjà commencé.",
  [API_ERROR_CODES.poolTieOrderInvalid]: 'Cet ordre ne convient pas pour cette poule.',
  [API_ERROR_CODES.poolNotFound]: "Cette poule n'existe plus. Actualisez la page.",
  [API_ERROR_CODES.bracketNotFound]: "Ce tableau n'existe plus. Actualisez la page.",
};

export function describeFinalPhaseBlocker(blocker: FinalPhaseBlocker): string {
  return BLOCKER_LABELS[blocker];
}

/** Décrit en français l'échec d'une action sur la phase finale. */
export function describeFinalPhaseFailure(failure: ApiFailure): string {
  if (failure.kind !== 'api') {
    return describeGenericFailure(failure);
  }
  if (failure.code === API_ERROR_CODES.finalPhaseNotReady) {
    const parsed = finalPhaseNotReadyResponseSchema.safeParse(failure.body);
    const reasons = parsed.success ? parsed.data.blockers.map(describeFinalPhaseBlocker) : [];
    return reasons.length === 0
      ? 'Le tableau final ne peut pas encore être généré.'
      : `Le tableau final ne peut pas encore être généré : ${reasons.join(', ').toLowerCase()}.`;
  }
  return FAILURE_MESSAGES[failure.code] ?? describeGenericFailure({ kind: 'unexpected' });
}

/** Différence de manches signée : « +4 », « −2 », « 0 ». */
export function formatSetDifference(standing: Pick<LiveStanding, 'setsWon' | 'setsLost'>): string {
  const difference = standing.setsWon - standing.setsLost;
  if (difference === 0) {
    return '0';
  }
  return difference > 0 ? `+${difference}` : `−${Math.abs(difference)}`;
}

/** Bilan victoires–défaites : « 3–1 ». */
export function formatWinLoss(standing: Pick<LiveStanding, 'wins' | 'losses'>): string {
  return `${standing.wins}–${standing.losses}`;
}

/** Déplace l'élément `index` de `offset` rangs ; retourne la liste inchangée si c'est impossible. */
export function moveItem<TItem>(
  items: readonly TItem[],
  index: number,
  offset: number,
): readonly TItem[] {
  const target = index + offset;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return items;
  }
  const moved = [...items];
  const [item] = moved.splice(index, 1);
  moved.splice(target, 0, item as TItem);
  return moved;
}

/** Ordre d'égalité de toute la poule après tranchage d'un groupe : les autres choix sont conservés. */
export function mergeTieOrder(
  currentTieOrder: readonly string[],
  orderedGroup: readonly string[],
): string[] {
  return [
    ...currentTieOrder.filter((playerId) => !orderedGroup.includes(playerId)),
    ...orderedGroup,
  ];
}
