import { API_ERROR_CODES, playerBusyResponseSchema } from '@tablo/contracts';
import { formatTableLabel } from '@tablo/domain';
import type { ApiFailure } from '../api/api-failure';
import { describeGenericFailure } from '../api/api-failure.helper';

const REFRESHED_ROOM_SUFFIX = ' La salle est actualisée.';

const STALE_STATE_CODES: readonly string[] = [
  API_ERROR_CODES.tableNotFree,
  API_ERROR_CODES.playerBusy,
  API_ERROR_CODES.invalidMatchState,
  API_ERROR_CODES.matchNotFound,
  API_ERROR_CODES.tableNotFound,
];

/** Indique si l'échec vient d'un état de la salle périmé : il faut alors recharger la salle. */
export function isStaleRoomState(failure: ApiFailure): boolean {
  return failure.kind === 'api' && STALE_STATE_CODES.includes(failure.code);
}

/** Décrit en français l'échec d'une action sur la salle ; `playerNames` nomme les joueurs occupés. */
export function describeRoomFailure(
  failure: ApiFailure,
  playerNames: ReadonlyMap<string, string> = new Map(),
): string {
  if (failure.kind !== 'api') {
    return describeGenericFailure(failure);
  }
  switch (failure.code) {
    case API_ERROR_CODES.tableNotFree:
      return `Cette table n'est plus libre.${REFRESHED_ROOM_SUFFIX}`;
    case API_ERROR_CODES.playerBusy:
      return `${describeBusyPlayers(failure.body, playerNames)}${REFRESHED_ROOM_SUFFIX}`;
    case API_ERROR_CODES.invalidMatchState:
      return `Ce match a changé entre-temps.${REFRESHED_ROOM_SUFFIX}`;
    case API_ERROR_CODES.matchNotFound:
      return `Ce match n'existe plus.${REFRESHED_ROOM_SUFFIX}`;
    case API_ERROR_CODES.tableNotFound:
      return `Cette table n'existe pas.${REFRESHED_ROOM_SUFFIX}`;
    case API_ERROR_CODES.invalidMatchScore:
      return 'Le serveur refuse ce score. Vérifiez les manches saisies.';
    default:
      return describeGenericFailure({ kind: 'unexpected' });
  }
}

function describeBusyPlayers(body: unknown, playerNames: ReadonlyMap<string, string>): string {
  const parsedBody = playerBusyResponseSchema.safeParse(body);
  if (!parsedBody.success || parsedBody.data.busyPlayers.length === 0) {
    return 'Un joueur de ce match est déjà sur une table.';
  }
  return parsedBody.data.busyPlayers
    .map(
      (busyPlayer) =>
        `${playerNames.get(busyPlayer.playerId) ?? 'Un joueur'} est déjà sur la table ${formatTableLabel(busyPlayer.tableNumber)}.`,
    )
    .join(' ');
}
