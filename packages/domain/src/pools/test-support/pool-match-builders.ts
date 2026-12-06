import type { SetScore } from '../../matches/set-score-rules';
import type { PoolMatchResult } from '../pool-match-result';

export type SetPoints = readonly [number, number];

export function toSetScores(setPoints: readonly SetPoints[]): SetScore[] {
  return setPoints.map(([player1Points, player2Points]) => ({ player1Points, player2Points }));
}

export function played(
  player1Id: string,
  player2Id: string,
  ...setPoints: SetPoints[]
): PoolMatchResult {
  return { kind: 'PLAYED', player1Id, player2Id, sets: toSetScores(setPoints) };
}

export function forfeited(
  player1Id: string,
  player2Id: string,
  forfeitedPlayerId: string,
): PoolMatchResult {
  return { kind: 'FORFEIT', player1Id, player2Id, forfeitedPlayerId };
}

/** Victoire de `winnerId` 3-0 avec le même score dans chaque manche. */
export function straightSetsWin(
  winnerId: string,
  loserId: string,
  loserPointsPerSet = 5,
): PoolMatchResult {
  const set: SetPoints = [11, loserPointsPerSet];
  return played(winnerId, loserId, set, set, set);
}

export function createDeterministicRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}
