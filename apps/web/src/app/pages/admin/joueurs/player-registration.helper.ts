import type { Bracket, Player } from '@tablo/contracts';
import { describeBracketFormat } from '../../../core/brackets/bracket-labels.helper';

export interface RegistrationRowView {
  readonly bracketId: string;
  readonly name: string;
  readonly formatLabel: string;
  readonly isRegistered: boolean;
  readonly isLocked: boolean;
}

export const LOCKED_REGISTRATION_EXPLANATION =
  'Tableau démarré : les inscriptions ne peuvent plus changer.';

/** Prépare une ligne par tableau ; un tableau démarré n'accepte plus de changement d'inscription. */
export function buildRegistrationRows(
  brackets: readonly Bracket[],
  player: Player,
): RegistrationRowView[] {
  return brackets.map((bracket) => ({
    bracketId: bracket.id,
    name: bracket.name,
    formatLabel: describeBracketFormat(bracket.format),
    isRegistered: player.bracketIds.includes(bracket.id),
    isLocked: bracket.status !== 'BROUILLON',
  }));
}
