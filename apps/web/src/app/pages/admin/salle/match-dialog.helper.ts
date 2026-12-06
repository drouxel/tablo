import type { RoomMatch } from '@tablo/contracts';
import { formatTableLabel } from '@tablo/domain';
import { describeMatchOrigin } from '../../../core/room/match-format.helper';

export type MatchDialogMode =
  | 'view'
  | 'enter-score'
  | 'correct-and-validate'
  | 'correct-result'
  | 'move'
  | 'forfeit'
  | 'reject';

export type MatchDialogAction =
  | 'enter-score'
  | 'move'
  | 'unassign'
  | 'forfeit'
  | 'print-sheet'
  | 'validate'
  | 'correct-and-validate'
  | 'reject'
  | 'correct-result';

const ACTIONS_BY_STATUS: Readonly<
  Partial<Record<RoomMatch['status'], readonly MatchDialogAction[]>>
> = {
  EN_COURS: ['enter-score', 'move', 'unassign', 'forfeit', 'print-sheet'],
  A_VALIDER: ['validate', 'correct-and-validate', 'reject', 'forfeit'],
  TERMINE: ['correct-result'],
};

const MODE_HEADINGS: Readonly<Record<Exclude<MatchDialogMode, 'view'>, string>> = {
  'enter-score': 'Saisir le score',
  'correct-and-validate': 'Corriger et valider',
  'correct-result': 'Corriger le score',
  move: 'Déplacer le match',
  forfeit: 'Déclarer un forfait',
  reject: 'Rejeter le score',
};

/** Liste les actions du juge-arbitre permises par l'état du match ; la feuille dépend du mode de saisie. */
export function listMatchActions(match: RoomMatch, isSheetAvailable: boolean): MatchDialogAction[] {
  const actions = ACTIONS_BY_STATUS[match.status] ?? [];
  return actions.filter((action) => {
    if (action === 'print-sheet') {
      return isSheetAvailable;
    }
    return action !== 'correct-result' || canCorrectResult(match);
  });
}

/** Un forfait n'a pas de score : seuls les matchs joués se corrigent. */
export function canCorrectResult(match: RoomMatch): boolean {
  return match.status === 'TERMINE' && match.forfeitedPlayerId === null && match.sets !== null;
}

/** Titre de la fenêtre d'un match : table et tableau en vue d'ensemble, action en cours sinon. */
export function describeMatchDialogHeading(match: RoomMatch, mode: MatchDialogMode): string {
  if (mode !== 'view') {
    return MODE_HEADINGS[mode];
  }
  const location =
    match.tableNumber === null
      ? describeMatchOrigin(match.bracketName, match.poolName)
      : `${formatTableLabel(match.tableNumber)} · ${match.bracketName}`;
  return location;
}

/** Message de confirmation après une action réussie sur un match. */
export function describeActionSuccess(
  action: MatchDialogAction,
  match: RoomMatch,
  detail = '',
): string {
  const tableLabel = match.tableNumber === null ? '' : formatTableLabel(match.tableNumber);
  const messages: Readonly<Record<MatchDialogAction, string>> = {
    unassign: 'Appel annulé. Le match repasse dans la file.',
    move: `Match déplacé vers ${detail}.`,
    reject: `Score rejeté. Le match repasse en cours sur ${tableLabel}.`,
    validate: `Match validé. ${tableLabel} est libre.`,
    'enter-score': `Match validé. ${tableLabel} est libre.`,
    'correct-and-validate': `Match validé. ${tableLabel} est libre.`,
    'correct-result': 'Score corrigé.',
    forfeit: `Forfait déclaré pour ${detail}.`,
    'print-sheet': '',
  };
  return messages[action];
}
