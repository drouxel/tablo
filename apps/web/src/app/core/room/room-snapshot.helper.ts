import type { RoomMatch, RoomTable, RoomView } from '@tablo/contracts';

/** Retourne le match d'identifiant donné parmi les tables, les scores à valider et les derniers résultats. */
export function findRoomMatch(room: RoomView, matchId: string): RoomMatch | null {
  const candidates = [
    ...room.tables.flatMap((table) => table.match ?? []),
    ...room.pendingValidation,
    ...room.recentResults,
  ];
  return candidates.find((match) => match.matchId === matchId) ?? null;
}

/** Compte les tables occupées par un match. */
export function countOccupiedTables(tables: readonly RoomTable[]): number {
  return tables.filter((table) => table.status === 'OCCUPEE').length;
}

/** Liste les matchs en cours sur une table, dans l'ordre des tables. */
export function listLiveMatches(tables: readonly RoomTable[]): RoomMatch[] {
  return tables.flatMap((table) => (table.match?.status === 'EN_COURS' ? [table.match] : []));
}

/** Liste les matchs à valider arrivés depuis l'instantané précédent ; vide au premier chargement. */
export function findNewPendingMatchIds(
  previousRoom: RoomView | null,
  nextRoom: RoomView,
): ReadonlySet<string> {
  if (previousRoom === null) {
    return new Set();
  }
  const knownIds = new Set(previousRoom.pendingValidation.map((match) => match.matchId));
  return new Set(
    nextRoom.pendingValidation.map((match) => match.matchId).filter((id) => !knownIds.has(id)),
  );
}

/** Associe l'identifiant de chaque joueur visible dans la salle à son nom. */
export function buildPlayerNameIndex(room: RoomView): ReadonlyMap<string, string> {
  const names = new Map<string, string>();
  const matches = [
    ...room.tables.flatMap((table) => table.match ?? []),
    ...room.pendingValidation,
    ...room.recentResults,
  ];
  for (const player of [
    ...matches.flatMap((match) => [match.player1, match.player2]),
    ...room.queue.flatMap((entry) => [entry.player1, entry.player2]),
  ]) {
    names.set(player.id, player.displayName);
  }
  return names;
}
