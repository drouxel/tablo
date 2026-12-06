import type { SetScore } from '../matches/set-score-rules';
import {
  InvalidPoolMatchResultError,
  type ForfeitedPoolMatchResult,
  type PlayedPoolMatchResult,
  type PoolMatchResult,
} from './pool-match-result';
import { createRatio, type Ratio } from './ratio';

export const MATCH_POINTS_FOR_WIN = 2;
export const MATCH_POINTS_FOR_LOSS = 1;
export const MATCH_POINTS_FOR_FORFEIT = 0;

export interface PlayerPoolStatistics {
  readonly playerId: string;
  readonly matchPoints: number;
  readonly matchesPlayed: number;
  readonly wins: number;
  readonly losses: number;
  readonly forfeits: number;
  readonly setsWon: number;
  readonly setsLost: number;
  readonly pointsScored: number;
  readonly pointsConceded: number;
}

type MutableStatistics = {
  -readonly [Key in keyof PlayerPoolStatistics]: PlayerPoolStatistics[Key];
};

/**
 * Cumule les statistiques des joueurs sur les seuls matchs opposant deux joueurs de `playerIds`.
 * Un match gagné vaut 2 points, un match perdu 1 point, un forfait 0 point ; les manches et points
 * d'un forfait ne sont comptés dans aucun quotient.
 */
export function computePlayerStatistics(
  playerIds: readonly string[],
  matches: readonly PoolMatchResult[],
): Map<string, PlayerPoolStatistics> {
  const statistics = new Map<string, MutableStatistics>(
    playerIds.map((playerId) => [playerId, createEmptyStatistics(playerId)]),
  );
  matches.forEach((match) => applyMatch(statistics, match));
  return statistics;
}

/** Retourne les statistiques d'un joueur ; lève une erreur si le joueur n'appartient pas au groupe. */
export function requireStatistics(
  statistics: ReadonlyMap<string, PlayerPoolStatistics>,
  playerId: string,
): PlayerPoolStatistics {
  const playerStatistics = statistics.get(playerId);
  if (playerStatistics === undefined) {
    throw new Error(`No statistics for player ${playerId}`);
  }
  return playerStatistics;
}

export function setRatioOf(statistics: PlayerPoolStatistics): Ratio {
  return createRatio(statistics.setsWon, statistics.setsLost);
}

export function pointRatioOf(statistics: PlayerPoolStatistics): Ratio {
  return createRatio(statistics.pointsScored, statistics.pointsConceded);
}

function createEmptyStatistics(playerId: string): MutableStatistics {
  return {
    playerId,
    matchPoints: 0,
    matchesPlayed: 0,
    wins: 0,
    losses: 0,
    forfeits: 0,
    setsWon: 0,
    setsLost: 0,
    pointsScored: 0,
    pointsConceded: 0,
  };
}

function applyMatch(statistics: Map<string, MutableStatistics>, match: PoolMatchResult): void {
  const first = statistics.get(match.player1Id);
  const second = statistics.get(match.player2Id);
  if (first === undefined || second === undefined) {
    return;
  }
  if (match.kind === 'FORFEIT') {
    applyForfeit(first, second, match);
  } else {
    applyPlayedMatch(first, second, match);
  }
}

function applyPlayedMatch(
  first: MutableStatistics,
  second: MutableStatistics,
  match: PlayedPoolMatchResult,
): void {
  const firstSetsWon = match.sets.filter((set) => set.player1Points > set.player2Points).length;
  const secondSetsWon = match.sets.filter((set) => set.player2Points > set.player1Points).length;
  if (firstSetsWon === secondSetsWon) {
    throw new InvalidPoolMatchResultError('a played match must have a winner');
  }
  recordSets(first, second, match.sets, firstSetsWon, secondSetsWon);
  const [winner, loser] = firstSetsWon > secondSetsWon ? [first, second] : [second, first];
  recordResult(winner, loser);
}

function recordSets(
  first: MutableStatistics,
  second: MutableStatistics,
  sets: readonly SetScore[],
  firstSetsWon: number,
  secondSetsWon: number,
): void {
  const firstPoints = sets.reduce((total, set) => total + set.player1Points, 0);
  const secondPoints = sets.reduce((total, set) => total + set.player2Points, 0);
  first.setsWon += firstSetsWon;
  first.setsLost += secondSetsWon;
  first.pointsScored += firstPoints;
  first.pointsConceded += secondPoints;
  second.setsWon += secondSetsWon;
  second.setsLost += firstSetsWon;
  second.pointsScored += secondPoints;
  second.pointsConceded += firstPoints;
}

function recordResult(winner: MutableStatistics, loser: MutableStatistics): void {
  winner.matchPoints += MATCH_POINTS_FOR_WIN;
  winner.wins += 1;
  winner.matchesPlayed += 1;
  loser.matchPoints += MATCH_POINTS_FOR_LOSS;
  loser.losses += 1;
  loser.matchesPlayed += 1;
}

function applyForfeit(
  first: MutableStatistics,
  second: MutableStatistics,
  match: ForfeitedPoolMatchResult,
): void {
  if (match.forfeitedPlayerId !== first.playerId && match.forfeitedPlayerId !== second.playerId) {
    throw new InvalidPoolMatchResultError('the forfeiting player must play the match');
  }
  const [forfeiting, winner] =
    match.forfeitedPlayerId === first.playerId ? [first, second] : [second, first];
  winner.matchPoints += MATCH_POINTS_FOR_WIN;
  winner.wins += 1;
  winner.matchesPlayed += 1;
  forfeiting.matchPoints += MATCH_POINTS_FOR_FORFEIT;
  forfeiting.losses += 1;
  forfeiting.forfeits += 1;
  forfeiting.matchesPlayed += 1;
}
