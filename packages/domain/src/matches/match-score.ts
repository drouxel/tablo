import { findSetScoreViolation, type SetScore, type SetScoreViolation } from './set-score-rules';

export interface MatchScoreRules {
  readonly setsToWin: number;
  readonly pointsPerSet: number;
}

export type MatchScoreViolation =
  | { readonly code: 'NO_SETS' }
  | {
      readonly code: 'INVALID_SET';
      readonly setNumber: number;
      readonly setViolation: SetScoreViolation;
    }
  | { readonly code: 'SETS_AFTER_MATCH_END'; readonly setNumber: number }
  | { readonly code: 'MATCH_NOT_FINISHED' };

export type MatchSide = 1 | 2;

export interface SetsWon {
  readonly player1: number;
  readonly player2: number;
}

/**
 * Retourne chaque règle sportive violée par le score d'un match : manches valides, saisie arrêtée
 * dès qu'un joueur atteint `setsToWin`, vainqueur déterminé. Une liste vide signifie un score complet et valide.
 */
export function findMatchScoreViolations(
  sets: readonly SetScore[],
  rules: MatchScoreRules,
): MatchScoreViolation[] {
  if (sets.length === 0) {
    return [{ code: 'NO_SETS' }];
  }
  const violations: MatchScoreViolation[] = [];
  const setsWon = { player1: 0, player2: 0 };
  sets.forEach((set, index) => {
    const setNumber = index + 1;
    if (hasReachedSetsToWin(setsWon, rules)) {
      violations.push({ code: 'SETS_AFTER_MATCH_END', setNumber });
      return;
    }
    const setViolation = findSetScoreViolation(set, rules.pointsPerSet);
    if (setViolation !== null) {
      violations.push({ code: 'INVALID_SET', setNumber, setViolation });
      return;
    }
    recordSetWinner(setsWon, set);
  });
  const isFinished = hasReachedSetsToWin(setsWon, rules);
  return violations.length === 0 && !isFinished ? [{ code: 'MATCH_NOT_FINISHED' }] : violations;
}

/** Compte les manches gagnées par chaque joueur, sans contrôle de validité. */
export function countSetsWon(sets: readonly SetScore[]): SetsWon {
  return {
    player1: sets.filter((set) => set.player1Points > set.player2Points).length,
    player2: sets.filter((set) => set.player2Points > set.player1Points).length,
  };
}

/** Retourne le joueur (1 ou 2) qui a gagné le plus de manches, ou `null` en cas d'égalité. */
export function determineWinnerSide(sets: readonly SetScore[]): MatchSide | null {
  const { player1, player2 } = countSetsWon(sets);
  if (player1 === player2) {
    return null;
  }
  return player1 > player2 ? 1 : 2;
}

export function formatMatchScoreViolation(violation: MatchScoreViolation): string {
  switch (violation.code) {
    case 'INVALID_SET':
      return `INVALID_SET:${violation.setNumber}:${violation.setViolation}`;
    case 'SETS_AFTER_MATCH_END':
      return `SETS_AFTER_MATCH_END:${violation.setNumber}`;
    default:
      return violation.code;
  }
}

/** Relit un code produit par `formatMatchScoreViolation` ; `null` si le code est inconnu. */
export function parseMatchScoreViolation(code: string): MatchScoreViolation | null {
  const [name, setNumberText, detail] = code.split(':');
  const setNumber = Number(setNumberText);
  if (name === 'NO_SETS' || name === 'MATCH_NOT_FINISHED') {
    return { code: name };
  }
  if (name === 'SETS_AFTER_MATCH_END' && Number.isInteger(setNumber)) {
    return { code: name, setNumber };
  }
  if (name === 'INVALID_SET' && Number.isInteger(setNumber) && isSetViolation(detail)) {
    return { code: name, setNumber, setViolation: detail };
  }
  return null;
}

function isSetViolation(value: string | undefined): value is SetScoreViolation {
  return (
    value === 'POINTS_MUST_BE_NON_NEGATIVE_INTEGERS' ||
    value === 'WINNER_BELOW_POINTS_PER_SET' ||
    value === 'TWO_POINT_LEAD_REQUIRED'
  );
}

function hasReachedSetsToWin(setsWon: SetsWon, rules: MatchScoreRules): boolean {
  return setsWon.player1 >= rules.setsToWin || setsWon.player2 >= rules.setsToWin;
}

function recordSetWinner(setsWon: { player1: number; player2: number }, set: SetScore): void {
  if (set.player1Points > set.player2Points) {
    setsWon.player1 += 1;
  } else {
    setsWon.player2 += 1;
  }
}
