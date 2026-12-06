import type { PublicMatchView } from '@tablo/contracts';
import { formatTableLabel } from '@tablo/domain';
import { formatCountLabel } from '../../core/format/count-label.helper';
import type { IconNode } from '../../ui/icon/icon-node';
import { ClockIcon, PlayIcon } from '../../ui/icon/icons';
import type { StatusTone } from '../../ui/status-badge/status-tone';
import { CheckIcon, ClipboardCheckIcon, MegaphoneIcon } from './match-icons';

type MatchStatus = PublicMatchView['status'];

export interface MatchStatusPresentation {
  readonly label: string;
  readonly tone: StatusTone;
  readonly icon: IconNode;
}

export const MATCH_STATUS_PRESENTATIONS: Readonly<Record<MatchStatus, MatchStatusPresentation>> = {
  EN_ATTENTE: { label: 'En attente', tone: 'neutral', icon: ClockIcon },
  PRET: { label: 'À appeler', tone: 'neutral', icon: MegaphoneIcon },
  EN_COURS: { label: 'En cours', tone: 'live', icon: PlayIcon },
  A_VALIDER: { label: 'À valider', tone: 'warning', icon: ClipboardCheckIcon },
  TERMINE: { label: 'Terminé', tone: 'success', icon: CheckIcon },
};

/** Résume les règles d'un match : « 3 manches gagnantes · 11 points ». */
export function describeMatchFormat(
  match: Pick<PublicMatchView, 'setsToWin' | 'pointsPerSet'>,
): string {
  const sets = formatCountLabel(match.setsToWin, 'manche gagnante', 'manches gagnantes');
  return `${sets} · ${match.pointsPerSet} points`;
}

/** Nomme le contexte sportif d'un match : « Tableau A · Demi-finale », ou la seule phase sans le tableau. */
export function describeMatchContext(
  match: Pick<PublicMatchView, 'bracketName' | 'phaseLabel'>,
  isBracketShown: boolean,
): string | null {
  if (!isBracketShown) {
    return match.phaseLabel;
  }
  return match.phaseLabel === null
    ? match.bracketName
    : `${match.bracketName} · ${match.phaseLabel}`;
}

/** Formate un score en manches : « 3 – 1 ». */
export function formatSetsScore(player1Sets: number, player2Sets: number): string {
  return `${player1Sets} – ${player2Sets}`;
}

/** Retourne le texte annoncé aux lecteurs d'écran quand l'état d'un match change. */
export function describeMatchAnnouncement(
  match: PublicMatchView | null,
  tableNumber: number | null,
): string {
  if (match === null) {
    return tableNumber === null ? '' : `Table ${tableNumber} libre, en attente d'un match.`;
  }
  switch (match.status) {
    case 'EN_COURS':
      return describeLiveMatchAnnouncement(match);
    case 'A_VALIDER':
      return 'Score transmis, en attente de validation.';
    case 'TERMINE':
      return 'Match terminé.';
    default:
      return "Ce match n'est pas encore appelé sur une table.";
  }
}

function describeLiveMatchAnnouncement(match: PublicMatchView): string {
  const place = match.tableNumber === null ? '' : ` sur la table ${match.tableNumber}`;
  const instruction = match.isScoreEntryEnabled
    ? 'Saisissez le score.'
    : 'Le juge-arbitre saisit le score.';
  return `Match en cours${place}. ${instruction}`;
}

export function formatMatchTableLabel(match: Pick<PublicMatchView, 'tableNumber'>): string | null {
  return match.tableNumber === null ? null : formatTableLabel(match.tableNumber);
}
