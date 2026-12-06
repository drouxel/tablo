import type { Player } from '@tablo/contracts';
import { formatPlayerName } from '../../../core/players/player-display.helper';
import {
  PLAYER_STATUS_PRESENTATIONS,
  type PlayerStatusPresentation,
} from '../../../core/players/player-labels.helper';

export interface PlayerRowView {
  readonly id: string;
  readonly name: string;
  readonly rating: number;
  readonly status: PlayerStatusPresentation;
  readonly bracketNames: readonly string[];
  readonly canChangeStatus: boolean;
}

/** Prépare les lignes du tableau des joueurs ; le forfait est définitif, le statut ne change plus. */
export function buildPlayerRows(
  players: readonly Player[],
  bracketNamesById: ReadonlyMap<string, string>,
): PlayerRowView[] {
  return players.map((player) => ({
    id: player.id,
    name: formatPlayerName(player),
    rating: player.rating,
    status: PLAYER_STATUS_PRESENTATIONS[player.globalStatus],
    bracketNames: player.bracketIds.flatMap((bracketId) => bracketNamesById.get(bracketId) ?? []),
    canChangeStatus: player.globalStatus !== 'FORFAIT',
  }));
}
