import { API_ERROR_CODES, type Bracket, type PoolPhaseSettings } from '@tablo/contracts';
import type { BracketFormat, BracketStatus } from '@tablo/domain';
import type { ApiFailure } from '../api/api-failure';
import { describeGenericFailure } from '../api/api-failure.helper';
import { formatCountLabel } from '../format/count-label.helper';
import type { ChoiceOption } from '../tournament/tournament-labels.helper';
import type { StatusTone } from '../../ui/status-badge/status-tone';
import type { IconNode } from '../../ui/icon/icon-node';
import { CircleDashedIcon, PlayIcon } from '../../ui/icon/icons';

export interface BracketStatusPresentation {
  readonly label: string;
  readonly tone: StatusTone;
  readonly icon: IconNode;
}

export const BRACKET_FORMAT_OPTIONS: readonly ChoiceOption<BracketFormat>[] = [
  {
    value: 'POULES_PUIS_TABLEAU',
    label: 'Poules puis tableau',
    description: 'Phase de poules, puis tableau final pour les qualifiés.',
  },
  {
    value: 'TABLEAU_DIRECT',
    label: 'Tableau direct',
    description: 'Élimination directe dès le premier tour.',
  },
  {
    value: 'POULE_UNIQUE',
    label: 'Poule unique',
    description: 'Tous les joueurs se rencontrent dans une seule poule.',
  },
];

export const BRACKET_STATUS_PRESENTATIONS: Readonly<
  Record<BracketStatus, BracketStatusPresentation>
> = {
  BROUILLON: { label: 'Brouillon', tone: 'neutral', icon: CircleDashedIcon },
  ACTIF: { label: 'Actif', tone: 'live', icon: PlayIcon },
};

const BRACKET_FAILURE_MESSAGES: Readonly<Record<string, string>> = {
  [API_ERROR_CODES.bracketNotFound]: "Ce tableau n'existe plus. Actualisez la page.",
  [API_ERROR_CODES.bracketNotEditable]:
    'Ce tableau est démarré : sa configuration et ses poules ne peuvent plus changer.',
  [API_ERROR_CODES.bracketNameAlreadyUsed]: 'Un tableau porte déjà ce nom.',
  [API_ERROR_CODES.poolsNotGenerated]: 'Générez les poules avant de les valider.',
  [API_ERROR_CODES.playerNotFound]: "Ce joueur n'existe plus. Actualisez la page.",
};

const POOL_GENERATION_REASON_MESSAGES: Readonly<Record<string, string>> = {
  FORMAT_HAS_NO_POOLS: 'Ce format ne comporte pas de poules.',
  NOT_ENOUGH_PLAYERS: 'Pas assez de joueurs présents pour former des poules.',
  NO_VALID_POOL_DISTRIBUTION:
    'Ce nombre de joueurs présents ne permet pas de former des poules de 3 ou 4 joueurs.',
};

const POOL_MOVE_REASON_MESSAGES: Readonly<Record<string, string>> = {
  PLAYER_NOT_FOUND: 'Ce joueur ne figure plus dans les poules. Actualisez la page.',
  TARGET_POOL_NOT_FOUND: "Cette poule n'existe plus. Actualisez la page.",
  PLAYER_ALREADY_IN_TARGET_POOL: 'Le joueur est déjà dans cette poule.',
  SOURCE_POOL_TOO_SMALL: 'Une poule doit garder au moins 2 joueurs.',
};

export function describeBracketFormat(format: BracketFormat): string {
  return BRACKET_FORMAT_OPTIONS.find((option) => option.value === format)?.label ?? format;
}

/** Résume les règles d'un match : « 3 manches gagnantes · 11 points ». */
export function describeBracketRules(bracket: Pick<Bracket, 'setsToWin' | 'pointsPerSet'>): string {
  const sets = formatCountLabel(bracket.setsToWin, 'manche gagnante', 'manches gagnantes');
  return `${sets} · ${bracket.pointsPerSet} points`;
}

/** Résume les réglages de poules : « Poules de 4 · 2 qualifiés par poule · Consolante ». */
export function describePoolPhase(poolPhase: PoolPhaseSettings): string {
  const qualifiers = formatCountLabel(poolPhase.qualifiersPerPool, 'qualifié', 'qualifiés');
  return [
    `Poules de ${poolPhase.poolSize}`,
    `${qualifiers} par poule`,
    ...(poolPhase.hasConsolation ? ['Consolante'] : []),
  ].join(' · ');
}

export function describeRegisteredPlayerCount(count: number): string {
  return formatCountLabel(count, 'inscrit', 'inscrits');
}

/** Indique si le format comporte une phase de poules. */
export function hasPools(format: BracketFormat): boolean {
  return format !== 'TABLEAU_DIRECT';
}

/** Retourne le message français d'un échec d'action sur un tableau ou ses poules. */
export function describeBracketFailure(failure: ApiFailure): string {
  if (failure.kind !== 'api') {
    return describeGenericFailure(failure);
  }
  const reason = failure.violations[0] ?? '';
  if (failure.code === API_ERROR_CODES.poolsNotGeneratable) {
    return POOL_GENERATION_REASON_MESSAGES[reason] ?? describeGenericFailure(failure);
  }
  if (failure.code === API_ERROR_CODES.poolMoveRejected) {
    return POOL_MOVE_REASON_MESSAGES[reason] ?? describeGenericFailure(failure);
  }
  return BRACKET_FAILURE_MESSAGES[failure.code] ?? describeGenericFailure(failure);
}
