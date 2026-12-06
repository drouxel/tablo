import type { RoomMatch } from '@tablo/contracts';
import { formatTableLabel } from '@tablo/domain';
import {
  describeMatchOrigin,
  findWinnerName,
  formatClockTime,
  formatSetPoints,
  formatSetsScore,
  listMatchSets,
} from '../../../core/room/match-format.helper';

export interface PendingItemView {
  readonly matchId: string;
  readonly tableLabel: string;
  readonly origin: string;
  readonly players: string;
  readonly setsLabel: string;
  readonly scoreLabel: string;
  readonly winnerName: string | null;
  readonly submittedAtLabel: string | null;
  readonly isNew: boolean;
}

export interface ResultItemView {
  readonly matchId: string;
  readonly players: string;
  readonly origin: string;
  readonly scoreLabel: string;
  readonly winnerName: string | null;
  readonly isForfeit: boolean;
  readonly canCorrect: boolean;
}

const PLAYERS_SEPARATOR = ' – ';
const FORFEIT_LABEL = 'Forfait';
const NO_TABLE_LABEL = '';

/** Prépare la liste « À valider » : table, origine, manches, score et vainqueur calculés. */
export function buildPendingItems(
  matches: readonly RoomMatch[],
  newMatchIds: ReadonlySet<string>,
  timeZone?: string,
): PendingItemView[] {
  return matches.map((match) => {
    const sets = listMatchSets(match);
    return {
      matchId: match.matchId,
      tableLabel: match.tableNumber === null ? NO_TABLE_LABEL : formatTableLabel(match.tableNumber),
      origin: describeMatchOrigin(match.bracketName, match.poolName),
      players: joinPlayers(match),
      setsLabel: formatSetPoints(sets),
      scoreLabel: formatSetsScore(sets),
      winnerName: findComputedWinnerName(match),
      submittedAtLabel:
        match.submittedAt === null ? null : formatClockTime(match.submittedAt, timeZone),
      isNew: newMatchIds.has(match.matchId),
    };
  });
}

/** Prépare la liste « Derniers résultats » : score en manches, ou « Forfait » ; seuls les matchs joués se corrigent. */
export function buildResultItems(matches: readonly RoomMatch[]): ResultItemView[] {
  return matches.map((match) => {
    const isForfeit = match.forfeitedPlayerId !== null;
    return {
      matchId: match.matchId,
      players: joinPlayers(match),
      origin: describeMatchOrigin(match.bracketName, match.poolName),
      scoreLabel: isForfeit ? FORFEIT_LABEL : formatSetsScore(listMatchSets(match)),
      winnerName: findWinnerName(match),
      isForfeit,
      canCorrect: !isForfeit && match.sets !== null,
    };
  });
}

/** Retourne le vainqueur déterminé par les manches soumises d'un match à valider. */
export function findComputedWinnerName(match: RoomMatch): string | null {
  const sets = listMatchSets(match);
  const player1SetCount = sets.filter((set) => set.player1Points > set.player2Points).length;
  const player2SetCount = sets.filter((set) => set.player2Points > set.player1Points).length;
  if (player1SetCount === player2SetCount) {
    return null;
  }
  return (player1SetCount > player2SetCount ? match.player1 : match.player2).displayName;
}

function joinPlayers(match: RoomMatch): string {
  return [match.player1.displayName, match.player2.displayName].join(PLAYERS_SEPARATOR);
}
