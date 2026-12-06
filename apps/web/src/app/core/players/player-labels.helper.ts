import type {
  ForfeitCascadeResult,
  ImportLineError,
  ImportPlayersResponse,
  RegistrationConflict,
} from '@tablo/contracts';
import { MAX_PLAYER_NAME_LENGTH, type PlayerViolation } from '@tablo/domain';
import { formatCountLabel } from '../format/count-label.helper';
import type { IconNode } from '../../ui/icon/icon-node';
import { BanIcon, CircleMinusIcon, UserCheckIcon } from '../../ui/icon/icons';
import type { StatusTone } from '../../ui/status-badge/status-tone';
import type { PlayerGlobalStatus } from './player-display.helper';

export interface PlayerStatusPresentation {
  readonly label: string;
  readonly description: string;
  readonly tone: StatusTone;
  readonly icon: IconNode;
}

export interface ForfeitOutcomeMessage {
  readonly headline: string;
  readonly details: readonly string[];
}

export const PLAYER_STATUS_PRESENTATIONS: Readonly<
  Record<PlayerGlobalStatus, PlayerStatusPresentation>
> = {
  PRESENT: {
    label: 'Présent',
    description: 'Le joueur est dans la salle et sera inclus dans les poules.',
    tone: 'success',
    icon: UserCheckIcon,
  },
  ABSENT: {
    label: 'Absent',
    description: "Le joueur n'est pas encore arrivé. Il est exclu des poules générées.",
    tone: 'warning',
    icon: CircleMinusIcon,
  },
  FORFAIT: {
    label: 'Forfait',
    description: 'Le joueur ne joue plus. Ses matchs sont attribués à ses adversaires.',
    tone: 'danger',
    icon: BanIcon,
  },
};

export const PLAYER_VIOLATION_MESSAGES: Readonly<Record<PlayerViolation, string>> = {
  FIRST_NAME_REQUIRED: 'Saisissez le prénom.',
  LAST_NAME_REQUIRED: 'Saisissez le nom.',
  NAME_TOO_LONG: `Un nom ne doit pas dépasser ${MAX_PLAYER_NAME_LENGTH} caractères.`,
  RATING_INVALID: 'Saisissez un niveau entier supérieur ou égal à 0.',
};

const IMPORT_LINE_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  COLUMN_COUNT_INVALID: 'Nombre de colonnes incorrect : 2 à 4 colonnes sont attendues.',
  LAST_NAME_REQUIRED: 'Le nom est manquant.',
  FIRST_NAME_REQUIRED: 'Le prénom est manquant.',
  RATING_INVALID: 'Le niveau doit être un entier supérieur ou égal à 0.',
  DUPLICATE_IN_FILE: 'Ce joueur apparaît plusieurs fois dans le fichier.',
  PLAYER_ALREADY_EXISTS: 'Ce joueur existe déjà.',
};

const POLICY_CONFLICT_MESSAGES: Readonly<Record<string, string>> = {
  MAX_BRACKETS_REACHED: 'Le joueur dépasse le nombre maximal de tableaux autorisé.',
  EXCLUSIVE_GROUP_CONFLICT: 'Le joueur est inscrit à des tableaux incompatibles entre eux.',
};

const UNKNOWN_IMPORT_ERROR_MESSAGE = 'Cette ligne est invalide.';
const UNKNOWN_BRACKET_NAME = 'tableau inconnu';

/** Décrit le conflit d'inscription refusé par la politique multi-tableaux. */
export function describeRegistrationConflict(
  conflict: RegistrationConflict,
  bracketNameById: ReadonlyMap<string, string>,
): string {
  if (conflict.kind === 'MAX_BRACKETS_REACHED') {
    const limit = formatCountLabel(conflict.maximumBracketsPerPlayer, 'tableau', 'tableaux');
    return `Limite de ${limit} atteinte pour ce joueur.`;
  }
  const names = conflict.conflictingBracketIds.map(
    (bracketId) => bracketNameById.get(bracketId) ?? UNKNOWN_BRACKET_NAME,
  );
  return `Ce tableau est incompatible avec : ${names.join(', ')}.`;
}

/** Décrit les conséquences d'un forfait : matchs attribués aux adversaires. */
export function describeForfeitOutcome(
  playerName: string,
  cascade: ForfeitCascadeResult,
): ForfeitOutcomeMessage {
  const details =
    cascade.awardedMatchCount > 0
      ? [
          `${formatCountLabel(cascade.awardedMatchCount, 'match attribué', 'matchs attribués')} par forfait`,
        ]
      : [];
  return { headline: `Forfait déclaré pour ${playerName}.`, details };
}

/** Décrit une ligne rejetée à l'import ; `detail` nomme le tableau ou le type de conflit concerné. */
export function describeImportLineError(lineError: ImportLineError): string {
  switch (lineError.code) {
    case 'UNKNOWN_BRACKET':
      return `Le tableau « ${lineError.detail ?? ''} » n'existe pas.`;
    case 'BRACKET_NOT_OPEN':
      return `Le tableau « ${lineError.detail ?? ''} » est déjà démarré.`;
    case 'POLICY_CONFLICT':
      return (
        POLICY_CONFLICT_MESSAGES[lineError.detail ?? ''] ??
        'Une inscription est refusée par la politique multi-tableaux.'
      );
    default:
      return IMPORT_LINE_ERROR_MESSAGES[lineError.code] ?? UNKNOWN_IMPORT_ERROR_MESSAGE;
  }
}

/** Résume un import réussi : « 24 joueurs créés, 31 inscriptions ». */
export function describeImportSummary(response: ImportPlayersResponse): string {
  const players = formatCountLabel(response.createdPlayerCount, 'joueur créé', 'joueurs créés');
  const registrations = formatCountLabel(response.registrationCount, 'inscription', 'inscriptions');
  return `${players}, ${registrations}`;
}
