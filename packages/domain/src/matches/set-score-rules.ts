export interface SetScore {
  readonly player1Points: number;
  readonly player2Points: number;
}

export type SetScoreViolation =
  | 'POINTS_MUST_BE_NON_NEGATIVE_INTEGERS'
  | 'WINNER_BELOW_POINTS_PER_SET'
  | 'TWO_POINT_LEAD_REQUIRED';

/**
 * Retourne la première règle sportive violée par le score d'une manche, ou `null` si le score est valide.
 * Une manche est valide quand le vainqueur atteint `pointsPerSet` avec au moins 2 points d'écart.
 */
export function findSetScoreViolation(
  setScore: SetScore,
  pointsPerSet: number,
): SetScoreViolation | null {
  if (!arePointsNonNegativeIntegers(setScore)) {
    return 'POINTS_MUST_BE_NON_NEGATIVE_INTEGERS';
  }

  const winnerPoints = Math.max(setScore.player1Points, setScore.player2Points);
  const loserPoints = Math.min(setScore.player1Points, setScore.player2Points);

  if (winnerPoints < pointsPerSet) {
    return 'WINNER_BELOW_POINTS_PER_SET';
  }
  if (!isTwoPointsLeadReached(winnerPoints, loserPoints)) {
    return 'TWO_POINT_LEAD_REQUIRED';
  }
  return null;
}

function arePointsNonNegativeIntegers(setScore: SetScore): boolean {
  return [setScore.player1Points, setScore.player2Points].every(
    (points) => Number.isInteger(points) && points >= 0,
  );
}

function isTwoPointsLeadReached(winnerPoints: number, loserPoints: number): boolean {
  return winnerPoints - loserPoints >= 2;
}
