import {
  findMatchScoreViolations,
  determineWinnerSide,
  type MatchScoreRules,
  type MatchScoreViolation,
} from './match-score';
import type { MatchStatus } from './match-status';
import type { SetScore } from './set-score-rules';

export interface MatchLifecycleState {
  readonly status: MatchStatus;
  readonly player1Id: string | null;
  readonly player2Id: string | null;
  readonly tableNumber: number | null;
  readonly sets: readonly SetScore[] | null;
  readonly winnerId: string | null;
  readonly forfeitedPlayerId: string | null;
}

export type MatchAction =
  | 'ASSIGN_TO_TABLE'
  | 'CANCEL_CALL'
  | 'MOVE_TO_TABLE'
  | 'SUBMIT_SCORE'
  | 'REJECT_SCORE'
  | 'COMPLETE'
  | 'DECLARE_FORFEIT'
  | 'CORRECT_RESULT';

export class InvalidMatchStateTransitionError extends Error {
  constructor(
    readonly status: MatchStatus,
    readonly action: MatchAction,
  ) {
    super(`Action ${action} is not allowed on a match with status ${status}`);
  }
}

export class InvalidMatchScoreError extends Error {
  constructor(readonly violations: readonly MatchScoreViolation[]) {
    super(`Invalid match score: ${violations.map((violation) => violation.code).join(', ')}`);
  }
}

/** Affecte un match `PRET` dont les deux joueurs sont connus à une table : il passe `EN_COURS`. */
export function assignToTable(
  state: MatchLifecycleState,
  tableNumber: number,
): MatchLifecycleState {
  assertStatus(state, ['PRET'], 'ASSIGN_TO_TABLE');
  if (state.player1Id === null || state.player2Id === null) {
    throw new InvalidMatchStateTransitionError(state.status, 'ASSIGN_TO_TABLE');
  }
  return { ...state, status: 'EN_COURS', tableNumber };
}

/** Annule l'appel d'un match `EN_COURS` : il repasse `PRET` et libère sa table. */
export function cancelCall(state: MatchLifecycleState): MatchLifecycleState {
  assertStatus(state, ['EN_COURS'], 'CANCEL_CALL');
  return { ...state, status: 'PRET', tableNumber: null };
}

/** Déplace un match `EN_COURS` vers une autre table. */
export function moveToTable(state: MatchLifecycleState, tableNumber: number): MatchLifecycleState {
  assertStatus(state, ['EN_COURS'], 'MOVE_TO_TABLE');
  return { ...state, tableNumber };
}

/** Enregistre un score soumis par la table : le match passe `A_VALIDER` et garde sa table. */
export function submitScore(
  state: MatchLifecycleState,
  sets: readonly SetScore[],
  rules: MatchScoreRules,
): MatchLifecycleState {
  assertStatus(state, ['EN_COURS'], 'SUBMIT_SCORE');
  assertValidScore(sets, rules);
  return { ...state, status: 'A_VALIDER', sets };
}

/** Rejette le score soumis : le match repasse `EN_COURS` et le score est effacé. */
export function rejectScore(state: MatchLifecycleState): MatchLifecycleState {
  assertStatus(state, ['A_VALIDER'], 'REJECT_SCORE');
  return { ...state, status: 'EN_COURS', sets: null };
}

/**
 * Termine un match. Depuis `A_VALIDER`, le score soumis est validé ou remplacé par `sets` (correction du
 * juge-arbitre) ; depuis `EN_COURS`, `sets` est obligatoire (saisie directe, feuille papier). La table est libérée.
 */
export function completeMatch(
  state: MatchLifecycleState,
  sets: readonly SetScore[] | undefined,
  rules: MatchScoreRules,
): MatchLifecycleState {
  assertStatus(state, ['EN_COURS', 'A_VALIDER'], 'COMPLETE');
  const finalSets = sets ?? state.sets ?? [];
  assertValidScore(finalSets, rules);
  return {
    ...state,
    status: 'TERMINE',
    tableNumber: null,
    sets: finalSets,
    winnerId: winnerOf(state, finalSets),
  };
}

/** Déclare le forfait d'un joueur : l'adversaire gagne, la table est libérée. */
export function declareForfeit(
  state: MatchLifecycleState,
  forfeitedPlayerId: string,
): MatchLifecycleState {
  assertStatus(state, ['PRET', 'EN_COURS', 'A_VALIDER'], 'DECLARE_FORFEIT');
  const isFirstPlayer = state.player1Id === forfeitedPlayerId;
  const isSecondPlayer = state.player2Id === forfeitedPlayerId;
  if (!isFirstPlayer && !isSecondPlayer) {
    throw new InvalidMatchStateTransitionError(state.status, 'DECLARE_FORFEIT');
  }
  return {
    ...state,
    status: 'TERMINE',
    tableNumber: null,
    sets: null,
    winnerId: isFirstPlayer ? state.player2Id : state.player1Id,
    forfeitedPlayerId,
  };
}

/** Corrige le score d'un match joué et terminé ; un match gagné par forfait n'est pas corrigeable. */
export function correctResult(
  state: MatchLifecycleState,
  sets: readonly SetScore[],
  rules: MatchScoreRules,
): MatchLifecycleState {
  assertStatus(state, ['TERMINE'], 'CORRECT_RESULT');
  if (state.forfeitedPlayerId !== null) {
    throw new InvalidMatchStateTransitionError(state.status, 'CORRECT_RESULT');
  }
  assertValidScore(sets, rules);
  return { ...state, sets, winnerId: winnerOf(state, sets) };
}

function assertStatus(
  state: MatchLifecycleState,
  allowedStatuses: readonly MatchStatus[],
  action: MatchAction,
): void {
  if (!allowedStatuses.includes(state.status)) {
    throw new InvalidMatchStateTransitionError(state.status, action);
  }
}

function assertValidScore(sets: readonly SetScore[], rules: MatchScoreRules): void {
  const violations = findMatchScoreViolations(sets, rules);
  if (violations.length > 0) {
    throw new InvalidMatchScoreError(violations);
  }
}

function winnerOf(state: MatchLifecycleState, sets: readonly SetScore[]): string | null {
  return determineWinnerSide(sets) === 1 ? state.player1Id : state.player2Id;
}
