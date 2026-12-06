import type { SetScore } from '../matches/set-score-rules';

export interface PlayedPoolMatchResult {
  readonly kind: 'PLAYED';
  readonly player1Id: string;
  readonly player2Id: string;
  readonly sets: readonly SetScore[];
}

export interface ForfeitedPoolMatchResult {
  readonly kind: 'FORFEIT';
  readonly player1Id: string;
  readonly player2Id: string;
  readonly forfeitedPlayerId: string;
}

export type PoolMatchResult = PlayedPoolMatchResult | ForfeitedPoolMatchResult;

export class InvalidPoolMatchResultError extends Error {
  constructor(reason: string) {
    super(`Invalid pool match result: ${reason}`);
  }
}
