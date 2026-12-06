import type { BracketTreeNode } from '@tablo/contracts';
import type { CorrectionTarget } from './pool-view.helper';

/** Prépare la correction d'un match d'arbre terminé et joué ; `null` sinon (forfait, en cours...). */
export function buildTreeCorrectionTarget(
  node: BracketTreeNode,
  rules: CorrectionTarget['rules'],
): CorrectionTarget | null {
  const { match } = node;
  const isPlayed =
    match.status === 'TERMINE' && match.forfeitedPlayerId === null && match.sets !== null;
  if (!isPlayed || match.player1 === null || match.player2 === null) {
    return null;
  }
  return {
    matchId: match.matchId,
    player1Name: match.player1.displayName,
    player2Name: match.player2.displayName,
    rules,
    sets: match.sets ?? [],
  };
}
