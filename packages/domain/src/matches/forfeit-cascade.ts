import type { MatchStatus } from './match-status';

export interface CascadeMatch {
  readonly id: string;
  readonly status: MatchStatus;
  readonly player1Id: string | null;
  readonly player2Id: string | null;
  readonly tableNumber: number | null;
}

export interface ForfeitAward {
  readonly matchId: string;
  readonly forfeitedPlayerId: string;
}

/**
 * Prépare la victoire par forfait des adversaires d'un joueur sur tous ses matchs non terminés dont les
 * deux joueurs sont connus (`PRET`, `EN_COURS`, `A_VALIDER`). Un match en cours ou à valider perd son score
 * soumis et libère sa table.
 */
export function planForfeitCascade(
  matches: readonly CascadeMatch[],
  forfeitedPlayerId: string,
): ForfeitAward[] {
  return matches
    .filter((match) => isAwardable(match, forfeitedPlayerId))
    .map((match) => ({ matchId: match.id, forfeitedPlayerId }));
}

function isAwardable(match: CascadeMatch, playerId: string): boolean {
  const isUnfinished =
    match.status === 'PRET' || match.status === 'EN_COURS' || match.status === 'A_VALIDER';
  const isPlayedByPlayer = match.player1Id === playerId || match.player2Id === playerId;
  const hasBothPlayers = match.player1Id !== null && match.player2Id !== null;
  return isUnfinished && isPlayedByPlayer && hasBothPlayers;
}
