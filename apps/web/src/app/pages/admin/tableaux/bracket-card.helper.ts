import type { Bracket } from '@tablo/contracts';
import {
  BRACKET_STATUS_PRESENTATIONS,
  type BracketStatusPresentation,
  describeBracketFormat,
  describeBracketRules,
  describePoolPhase,
  describeRegisteredPlayerCount,
} from '../../../core/brackets/bracket-labels.helper';

export interface BracketCardView {
  readonly id: string;
  readonly name: string;
  readonly formatLabel: string;
  readonly status: BracketStatusPresentation;
  readonly registeredLabel: string;
  readonly rulesLabel: string;
  readonly poolLabel: string | null;
  readonly exclusiveGroup: string | null;
}

/** Prépare l'affichage d'un tableau dans la liste : libellés français et statut. */
export function buildBracketCards(brackets: readonly Bracket[]): BracketCardView[] {
  return brackets.map((bracket) => ({
    id: bracket.id,
    name: bracket.name,
    formatLabel: describeBracketFormat(bracket.format),
    status: BRACKET_STATUS_PRESENTATIONS[bracket.status],
    registeredLabel: describeRegisteredPlayerCount(bracket.registeredPlayerCount),
    rulesLabel: describeBracketRules(bracket),
    poolLabel: bracket.poolPhase === null ? null : describePoolPhase(bracket.poolPhase),
    exclusiveGroup: bracket.exclusiveGroup,
  }));
}
