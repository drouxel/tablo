import type {
  BracketConfigurationViolation,
  ImportLineError,
  PlayerViolation,
  PoolAdjustmentErrorCode,
  RegistrationConflict,
} from '@tablo/domain';

export class InvalidPlayerError extends Error {
  constructor(readonly violations: readonly PlayerViolation[]) {
    super(`Invalid player: ${violations.join(', ')}`);
  }
}

export class PlayerNotFoundError extends Error {
  constructor(readonly playerId: string) {
    super(`Player ${playerId} not found`);
  }
}

export class BracketNotFoundError extends Error {
  constructor(readonly bracketId: string) {
    super(`Bracket ${bracketId} not found`);
  }
}

export class InvalidBracketConfigurationError extends Error {
  constructor(readonly violations: readonly BracketConfigurationViolation[]) {
    super(`Invalid bracket configuration: ${violations.join(', ')}`);
  }
}

export class BracketNameAlreadyUsedError extends Error {
  constructor(readonly bracketName: string) {
    super(`Bracket name already used: ${bracketName}`);
  }
}

export class BracketNotEditableError extends Error {
  constructor(readonly bracketId: string) {
    super(`Bracket ${bracketId} is no longer a draft`);
  }
}

export class AlreadyRegisteredError extends Error {
  constructor() {
    super('Player is already registered in this bracket');
  }
}

export class NotRegisteredError extends Error {
  constructor() {
    super('Player is not registered in this bracket');
  }
}

export class RegistrationPolicyConflictError extends Error {
  constructor(readonly conflict: RegistrationConflict) {
    super(`Registration conflicts with the multi-bracket policy: ${conflict.kind}`);
  }
}

export class PlayerInStartedBracketError extends Error {
  constructor(readonly playerId: string) {
    super(`Player ${playerId} is registered in a bracket that has started`);
  }
}

export class PlayerImportRejectedError extends Error {
  constructor(
    readonly lineErrors: readonly ImportLineError[],
    readonly hasOnlyForceableErrors: boolean,
  ) {
    super(`Player import rejected: ${lineErrors.length} line error(s)`);
  }
}

export type PoolsNotGeneratableReason =
  'FORMAT_HAS_NO_POOLS' | 'NOT_ENOUGH_PLAYERS' | 'NO_VALID_POOL_DISTRIBUTION';

export class PoolsNotGeneratableError extends Error {
  constructor(readonly reason: PoolsNotGeneratableReason) {
    super(`Pools cannot be generated: ${reason}`);
  }
}

export class PoolMoveRejectedError extends Error {
  constructor(readonly code: PoolAdjustmentErrorCode) {
    super(`Pool move rejected: ${code}`);
  }
}

export class PoolsNotGeneratedError extends Error {
  constructor() {
    super('The pools of this bracket have not been generated');
  }
}

export class MatchNotFoundError extends Error {
  constructor(readonly matchId: string) {
    super(`Match ${matchId} not found`);
  }
}

export class TableNotFoundError extends Error {
  constructor(readonly tableNumber: number) {
    super(`Table ${tableNumber} not found`);
  }
}

export class TableNotFreeError extends Error {
  constructor(readonly tableNumber: number) {
    super(`Table ${tableNumber} is not free`);
  }
}

export class PlayerBusyError extends Error {
  constructor(readonly busyPlayers: readonly { playerId: string; tableNumber: number }[]) {
    super('A player of the match is already playing on another table');
  }
}

export class ScoreEntryDisabledError extends Error {
  constructor() {
    super('Score entry from the table is disabled for this tournament');
  }
}

export class PoolNotFoundError extends Error {
  constructor(readonly poolId: string) {
    super(`Pool ${poolId} not found`);
  }
}

export class PoolTieOrderInvalidError extends Error {
  constructor() {
    super('The tie order must list distinct players of the pool');
  }
}

export type FinalPhaseBlocker = 'POOLS_NOT_FINISHED' | 'UNRESOLVED_TIES' | 'NOT_ENOUGH_PLAYERS';

export class FinalPhaseNotReadyError extends Error {
  constructor(readonly blockers: readonly FinalPhaseBlocker[]) {
    super(`The final phase cannot be generated: ${blockers.join(', ')}`);
  }
}

export class FinalPhaseNotApplicableError extends Error {
  constructor() {
    super('This bracket format has no final phase to generate');
  }
}

export class FinalPhaseAlreadyGeneratedError extends Error {
  constructor() {
    super('The final phase of this bracket is already generated');
  }
}

export class FinalPhaseNotGeneratedError extends Error {
  constructor() {
    super('The final phase of this bracket has not been generated');
  }
}

export class FinalPhaseResetRefusedError extends Error {
  constructor() {
    super('A match of the final phase has already started');
  }
}

export interface AffectedMatchView {
  readonly matchId: string;
  readonly label: string;
  readonly playersLabel: string;
}

export class CorrectionBlockedError extends Error {
  constructor(readonly blockingMatches: readonly AffectedMatchView[]) {
    super('A later match is in progress: the correction is refused');
  }
}

export class CorrectionNeedsConfirmationError extends Error {
  constructor(readonly invalidatedMatches: readonly AffectedMatchView[]) {
    super('The correction invalidates the results of later matches');
  }
}
