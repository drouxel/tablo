import type { Player, QueueEntry, RoomMatch, RoomView } from '@tablo/contracts';
import { formatPoolLabel } from './match-format.helper';

export interface SheetMatchSource {
  readonly matchId: string;
  readonly bracketId: string;
  readonly bracketName: string;
  readonly poolName: string | null;
  readonly tableNumber: number | null;
  /** `null` tant que les règles du tableau ne sont pas connues (match de la file d'appel). */
  readonly setsToWin: number | null;
  readonly player1: { readonly id: string; readonly displayName: string };
  readonly player2: { readonly id: string; readonly displayName: string };
}

const MAXIMUM_SHEET_COUNT = 200;

/** Lit le paramètre `matchIds` : identifiants séparés par des virgules, sans doublon ni valeur vide. */
export function parseMatchIdsParam(rawValue: string | null | undefined): string[] {
  const identifiers = (rawValue ?? '')
    .split(',')
    .map((identifier) => identifier.trim())
    .filter((identifier) => identifier !== '');
  return [...new Set(identifiers)].slice(0, MAXIMUM_SHEET_COUNT);
}

/** Écrit un nom de joueur « Prénom NOM » comme sur une feuille de match. */
export function formatSheetPlayerName(
  player: Pick<Player, 'firstName' | 'lastName'> | null,
  displayName: string,
): string {
  if (player !== null) {
    return `${player.firstName} ${player.lastName.toUpperCase()}`;
  }
  const [firstName = '', ...rest] = displayName.trim().split(/\s+/);
  return rest.length === 0 ? firstName : `${firstName} ${rest.join(' ').toUpperCase()}`;
}

/** Numéros des lignes de la grille des manches : `2 × setsToWin − 1` manches. */
export function buildSetNumbers(setsToWin: number): number[] {
  return Array.from({ length: 2 * setsToWin - 1 }, (_unused, index) => index + 1);
}

/** Écrit le tableau et la poule d'une feuille : « Seniors M · Poule B ». */
export function describeSheetBracket(bracketName: string, poolName: string | null): string {
  return poolName === null ? bracketName : `${bracketName} · ${formatPoolLabel(poolName)}`;
}

/** Sélectionne les matchs à imprimer dans la salle : en cours ou à valider sur une table, ou prêts dans la file. */
export function selectSheetSources(
  room: RoomView,
  requestedMatchIds: readonly string[],
): { readonly sources: SheetMatchSource[]; readonly missingMatchIds: string[] } {
  const available = new Map<string, SheetMatchSource>();
  for (const entry of room.queue) {
    available.set(entry.matchId, fromQueueEntry(entry));
  }
  for (const match of [...room.pendingValidation, ...room.tables.flatMap((t) => t.match ?? [])]) {
    available.set(match.matchId, fromRoomMatch(match));
  }
  const matchIds =
    requestedMatchIds.length > 0
      ? requestedMatchIds
      : room.tables.flatMap((table) =>
          table.match?.status === 'EN_COURS' ? [table.match.matchId] : [],
        );
  return {
    sources: matchIds.flatMap((matchId) => available.get(matchId) ?? []),
    missingMatchIds: matchIds.filter((matchId) => !available.has(matchId)),
  };
}

function fromRoomMatch(match: RoomMatch): SheetMatchSource {
  return {
    matchId: match.matchId,
    bracketId: match.bracketId,
    bracketName: match.bracketName,
    poolName: match.poolName,
    tableNumber: match.tableNumber,
    setsToWin: match.setsToWin,
    player1: match.player1,
    player2: match.player2,
  };
}

function fromQueueEntry(entry: QueueEntry): SheetMatchSource {
  return {
    matchId: entry.matchId,
    bracketId: entry.bracketId,
    bracketName: entry.bracketName,
    poolName: entry.poolName,
    tableNumber: null,
    setsToWin: null,
    player1: entry.player1,
    player2: entry.player2,
  };
}
