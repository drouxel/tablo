import type { MatchStatus } from './match-status';

export interface QueueSourceMatch {
  readonly id: string;
  readonly bracketId: string;
  readonly poolId: string | null;
  readonly position: number;
  readonly status: MatchStatus;
  readonly player1Id: string | null;
  readonly player2Id: string | null;
  readonly tableNumber: number | null;
}

export interface FinishedMatchSource {
  readonly player1Id: string | null;
  readonly player2Id: string | null;
  readonly forfeitedPlayerId: string | null;
  readonly status: MatchStatus;
  readonly finishedAt: Date | null;
}

export interface BusyPlayer {
  readonly playerId: string;
  readonly tableNumber: number;
}

export interface CallQueueEntry {
  readonly matchId: string;
  readonly bracketId: string;
  readonly poolId: string | null;
  readonly position: number;
  readonly player1Id: string;
  readonly player2Id: string;
  readonly busyPlayers: readonly BusyPlayer[];
  readonly player1LastFinishedAt: Date | null;
  readonly player2LastFinishedAt: Date | null;
}

export type CallQueueSortMode = 'BRACKET_ORDER' | 'LONGEST_REST';

/**
 * Retourne les joueurs déjà engagés dans un match `EN_COURS` ou `A_VALIDER`, avec la table concernée.
 */
export function findBusyPlayers(
  matches: readonly QueueSourceMatch[],
  playerIds: readonly string[],
): BusyPlayer[] {
  const busyPlayers: BusyPlayer[] = [];
  for (const match of matches) {
    const isOnTable =
      (match.status === 'EN_COURS' || match.status === 'A_VALIDER') && match.tableNumber !== null;
    for (const playerId of playerIds) {
      const isPlaying = match.player1Id === playerId || match.player2Id === playerId;
      if (isOnTable && isPlaying && !busyPlayers.some((busy) => busy.playerId === playerId)) {
        busyPlayers.push({ playerId, tableNumber: match.tableNumber });
      }
    }
  }
  return busyPlayers;
}

/** Retourne l'heure de fin du dernier match réellement joué de chaque joueur (forfaits exclus). */
export function computeLastFinishedAt(matches: readonly FinishedMatchSource[]): Map<string, Date> {
  const lastFinishedAt = new Map<string, Date>();
  for (const match of matches) {
    if (
      match.status !== 'TERMINE' ||
      match.forfeitedPlayerId !== null ||
      match.finishedAt === null
    ) {
      continue;
    }
    for (const playerId of [match.player1Id, match.player2Id]) {
      const previous = playerId === null ? undefined : lastFinishedAt.get(playerId);
      if (playerId !== null && (previous === undefined || previous < match.finishedAt)) {
        lastFinishedAt.set(playerId, match.finishedAt);
      }
    }
  }
  return lastFinishedAt;
}

/** Construit la file d'appel : les matchs `PRET` aux deux joueurs connus, avec joueurs occupés et temps de repos. */
export function buildCallQueue(
  matches: readonly QueueSourceMatch[],
  lastFinishedAtByPlayer: ReadonlyMap<string, Date>,
): CallQueueEntry[] {
  return matches.flatMap((match) => {
    if (match.status !== 'PRET' || match.player1Id === null || match.player2Id === null) {
      return [];
    }
    return [
      {
        matchId: match.id,
        bracketId: match.bracketId,
        poolId: match.poolId,
        position: match.position,
        player1Id: match.player1Id,
        player2Id: match.player2Id,
        busyPlayers: findBusyPlayers(matches, [match.player1Id, match.player2Id]),
        player1LastFinishedAt: lastFinishedAtByPlayer.get(match.player1Id) ?? null,
        player2LastFinishedAt: lastFinishedAtByPlayer.get(match.player2Id) ?? null,
      },
    ];
  });
}

/**
 * Trie la file d'appel. `BRACKET_ORDER` conserve l'ordre reçu ; `LONGEST_REST` place d'abord les matchs
 * dont les deux joueurs se sont reposés le plus longtemps (un joueur qui n'a pas encore joué est reposé).
 */
export function sortCallQueue(
  entries: readonly CallQueueEntry[],
  mode: CallQueueSortMode,
  now: Date,
): CallQueueEntry[] {
  if (mode === 'BRACKET_ORDER') {
    return [...entries];
  }
  return [...entries].sort((first, second) => restOf(second, now) - restOf(first, now));
}

function restOf(entry: CallQueueEntry, now: Date): number {
  return Math.min(
    restDuration(entry.player1LastFinishedAt, now),
    restDuration(entry.player2LastFinishedAt, now),
  );
}

function restDuration(lastFinishedAt: Date | null, now: Date): number {
  return lastFinishedAt === null
    ? Number.POSITIVE_INFINITY
    : now.getTime() - lastFinishedAt.getTime();
}
