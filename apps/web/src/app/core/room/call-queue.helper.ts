import type { QueueEntry, RoomTable } from '@tablo/contracts';
import {
  type CallQueueEntry,
  type CallQueueSortMode,
  formatTableLabel,
  sortCallQueue,
} from '@tablo/domain';
import { describeMatchOrigin, describeRest, firstNameOf } from './match-format.helper';

export interface QueueView {
  /** `null` : tous les tableaux. */
  readonly bracketId: string | null;
  readonly sortMode: CallQueueSortMode;
}

export interface QueueBracketOption {
  readonly id: string;
  readonly name: string;
}

export interface QueueRestLine {
  readonly playerName: string;
  readonly text: string;
}

export interface QueueRow {
  readonly entry: QueueEntry;
  readonly rank: number;
  readonly title: string;
  readonly origin: string;
  readonly restLines: readonly QueueRestLine[];
  readonly busyLabels: readonly string[];
  readonly isLocked: boolean;
}

export const DEFAULT_QUEUE_VIEW: QueueView = { bracketId: null, sortMode: 'BRACKET_ORDER' };

const TITLE_SEPARATOR = ' – ';

/** Liste les tableaux présents dans la file, dans l'ordre d'apparition. */
export function listQueueBrackets(entries: readonly QueueEntry[]): QueueBracketOption[] {
  const options = new Map<string, QueueBracketOption>();
  for (const entry of entries) {
    if (!options.has(entry.bracketId)) {
      options.set(entry.bracketId, { id: entry.bracketId, name: entry.bracketName });
    }
  }
  return [...options.values()];
}

/** Filtre la file par tableau puis la trie selon le mode choisi, avec le tri du domaine. */
export function arrangeQueue(
  entries: readonly QueueEntry[],
  view: QueueView,
  now: Date,
): QueueEntry[] {
  const filtered =
    view.bracketId === null
      ? entries
      : entries.filter((entry) => entry.bracketId === view.bracketId);
  const entryByMatchId = new Map(filtered.map((entry) => [entry.matchId, entry]));
  return sortCallQueue(filtered.map(toDomainEntry), view.sortMode, now).flatMap(
    (sortedEntry) => entryByMatchId.get(sortedEntry.matchId) ?? [],
  );
}

/** Prépare l'affichage de chaque ligne de la file : noms, origine, repos et joueurs occupés. */
export function buildQueueRows(entries: readonly QueueEntry[], now: Date): QueueRow[] {
  return entries.map((entry, index) => ({
    entry,
    rank: index + 1,
    title: [entry.player1.displayName, entry.player2.displayName].join(TITLE_SEPARATOR),
    origin: describeMatchOrigin(entry.bracketName, entry.poolName),
    restLines: [
      {
        playerName: firstNameOf(entry.player1.displayName),
        text: describeRest(entry.player1LastFinishedAt, now),
      },
      {
        playerName: firstNameOf(entry.player2.displayName),
        text: describeRest(entry.player2LastFinishedAt, now),
      },
    ],
    busyLabels: describeBusyPlayers(entry),
    isLocked: entry.busyPlayers.length > 0,
  }));
}

/** Retourne le premier match de la file que personne n'empêche de lancer. */
export function findNextCallableRow(rows: readonly QueueRow[]): QueueRow | null {
  return rows.find((row) => !row.isLocked) ?? null;
}

/** Retourne le numéro de la table libre la plus basse, ou `null` si aucune n'est libre. */
export function findLowestFreeTableNumber(tables: readonly RoomTable[]): number | null {
  const freeNumbers = listFreeTableNumbers(tables);
  return freeNumbers[0] ?? null;
}

/** Liste les numéros des tables libres, dans l'ordre croissant. */
export function listFreeTableNumbers(tables: readonly RoomTable[]): number[] {
  return tables
    .filter((table) => table.status === 'LIBRE')
    .map((table) => table.number)
    .toSorted((first, second) => first - second);
}

/** Explique pourquoi « Appeler le prochain match » est indisponible, ou `null` s'il l'est. */
export function describeCallNextBlocker(
  tables: readonly RoomTable[],
  rows: readonly QueueRow[],
): string | null {
  if (findLowestFreeTableNumber(tables) === null) {
    return 'Aucune table libre.';
  }
  if (rows.length === 0) {
    return 'Aucun match prêt à appeler.';
  }
  return findNextCallableRow(rows) === null
    ? 'Tous les matchs prêts ont un joueur déjà sur une table.'
    : null;
}

/** Écrit « Lucas Martin occupé (T03) » pour chaque joueur de l'entrée déjà sur une table. */
export function describeBusyPlayers(entry: QueueEntry): string[] {
  return entry.busyPlayers.map((busyPlayer) => {
    const player = [entry.player1, entry.player2].find(
      (candidate) => candidate.id === busyPlayer.playerId,
    );
    return `${player?.displayName ?? 'Un joueur'} occupé (${formatTableLabel(busyPlayer.tableNumber)})`;
  });
}

function toDomainEntry(entry: QueueEntry): CallQueueEntry {
  return {
    matchId: entry.matchId,
    bracketId: entry.bracketId,
    poolId: null,
    position: entry.position,
    player1Id: entry.player1.id,
    player2Id: entry.player2.id,
    busyPlayers: entry.busyPlayers,
    player1LastFinishedAt: toDate(entry.player1LastFinishedAt),
    player2LastFinishedAt: toDate(entry.player2LastFinishedAt),
  };
}

function toDate(isoInstant: string | null): Date | null {
  return isoInstant === null ? null : new Date(isoInstant);
}
