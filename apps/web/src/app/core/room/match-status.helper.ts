import type { MatchStatus } from '@tablo/domain';
import type { IconNode } from '../../ui/icon/icon-node';
import { ClockIcon, PlayIcon } from '../../ui/icon/icons';
import { CheckIcon, ClipboardCheckIcon, MegaphoneIcon } from '../../ui/icon/room-icons';
import type { StatusTone } from '../../ui/status-badge/status-tone';

export interface MatchStatusPresentation {
  readonly label: string;
  readonly tone: StatusTone;
  readonly icon: IconNode;
}

/** Statuts de match de la direction artistique : couleur, icône et libellé, jamais la couleur seule. */
export const MATCH_STATUS_PRESENTATIONS: Readonly<Record<MatchStatus, MatchStatusPresentation>> = {
  EN_ATTENTE: { label: 'En attente', tone: 'neutral', icon: ClockIcon },
  PRET: { label: 'À appeler', tone: 'info', icon: MegaphoneIcon },
  EN_COURS: { label: 'En cours', tone: 'live', icon: PlayIcon },
  A_VALIDER: { label: 'À valider', tone: 'warning', icon: ClipboardCheckIcon },
  TERMINE: { label: 'Terminé', tone: 'success', icon: CheckIcon },
};
