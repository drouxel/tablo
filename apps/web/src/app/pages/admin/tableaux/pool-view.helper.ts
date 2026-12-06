import type { BracketDetail, BracketMatch, Player, SetScoreResponse } from '@tablo/contracts';
import { formatTableLabel } from '@tablo/domain';
import { formatSetsScore } from '../../../core/room/match-format.helper';
import {
  MATCH_STATUS_PRESENTATIONS,
  type MatchStatusPresentation,
} from '../../../core/room/match-status.helper';
import {
  formatAbbreviatedPlayerName,
  formatPlayerName,
} from '../../../core/players/player-display.helper';

export interface PoolPlayerView {
  readonly id: string;
  readonly name: string;
  readonly rating: number;
}

export interface PoolMatchView {
  readonly id: string;
  readonly position: number;
  readonly label: string;
  readonly status: MatchStatusPresentation;
  readonly tableLabel: string | null;
  readonly scoreLabel: string | null;
  readonly canCorrect: boolean;
}

export interface PoolView {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly players: readonly PoolPlayerView[];
  readonly matches: readonly PoolMatchView[];
}

export interface PoolMoveTarget {
  readonly id: string;
  readonly title: string;
}

export interface CorrectionTarget {
  readonly matchId: string;
  readonly player1Name: string;
  readonly player2Name: string;
  readonly rules: { readonly setsToWin: number; readonly pointsPerSet: number };
  readonly sets: readonly SetScoreResponse[];
}

const UNKNOWN_PLAYER_NAME = 'Joueur inconnu';
const UNDEFINED_OPPONENT_LABEL = 'À définir';
const MATCH_SEPARATOR = ' – ';
const FORFEIT_LABEL = 'Forfait';

/** Prépare l'affichage des poules : joueurs nommés et matchs dans l'ordre de passage. */
export function buildPoolViews(
  detail: BracketDetail,
  playersById: ReadonlyMap<string, Player>,
): PoolView[] {
  return detail.pools.map((pool) => ({
    id: pool.id,
    name: pool.name,
    title: formatPoolTitle(pool.name),
    players: pool.playerIds.map((playerId) => buildPoolPlayerView(playerId, playersById)),
    matches: detail.matches
      .filter((match) => match.poolId === pool.id)
      .toSorted((left, right) => left.position - right.position)
      .map((match) => buildPoolMatchView(match, playersById)),
  }));
}

/** Prépare la correction d'un match terminé : joueurs, règles du tableau et manches à corriger. */
export function buildCorrectionTarget(
  detail: BracketDetail,
  matchId: string,
  playersById: ReadonlyMap<string, Player>,
): CorrectionTarget | null {
  const match = detail.matches.find((candidate) => candidate.id === matchId);
  if (match === undefined || !canCorrectMatch(match)) {
    return null;
  }
  return {
    matchId,
    player1Name: describePlayer(match.player1Id, playersById),
    player2Name: describePlayer(match.player2Id, playersById),
    rules: {
      setsToWin: detail.bracket.setsToWin,
      pointsPerSet: detail.bracket.pointsPerSet,
    },
    sets: match.sets ?? [],
  };
}

/** Liste les poules où un joueur peut être déplacé : toutes sauf la sienne. */
export function listMoveTargets(
  pools: readonly PoolView[],
  currentPoolId: string,
): PoolMoveTarget[] {
  return pools
    .filter((pool) => pool.id !== currentPoolId)
    .map((pool) => ({ id: pool.id, title: pool.title }));
}

/** Nomme une poule : « Poule A ». */
export function formatPoolTitle(poolName: string): string {
  return `Poule ${poolName}`;
}

/** Un match joué (terminé, non forfait, avec ses manches) peut être corrigé. */
export function canCorrectMatch(match: BracketMatch): boolean {
  return match.status === 'TERMINE' && match.forfeitedPlayerId === null && match.sets !== null;
}

function buildPoolMatchView(
  match: BracketMatch,
  playersById: ReadonlyMap<string, Player>,
): PoolMatchView {
  const isOnTable = match.status === 'EN_COURS' || match.status === 'A_VALIDER';
  return {
    id: match.id,
    position: match.position,
    label: [match.player1Id, match.player2Id]
      .map((playerId) => abbreviatePlayer(playerId, playersById))
      .join(MATCH_SEPARATOR),
    status: MATCH_STATUS_PRESENTATIONS[match.status],
    tableLabel:
      isOnTable && match.tableNumber !== null ? formatTableLabel(match.tableNumber) : null,
    scoreLabel: describeScore(match),
    canCorrect: canCorrectMatch(match),
  };
}

function describeScore(match: BracketMatch): string | null {
  if (match.status !== 'TERMINE') {
    return null;
  }
  if (match.forfeitedPlayerId !== null) {
    return FORFEIT_LABEL;
  }
  return match.sets === null ? null : formatSetsScore(match.sets);
}

function buildPoolPlayerView(
  playerId: string,
  playersById: ReadonlyMap<string, Player>,
): PoolPlayerView {
  const player = playersById.get(playerId);
  return {
    id: playerId,
    name: player === undefined ? UNKNOWN_PLAYER_NAME : formatPlayerName(player),
    rating: player?.rating ?? 0,
  };
}

function describePlayer(playerId: string | null, playersById: ReadonlyMap<string, Player>): string {
  const player = playerId === null ? undefined : playersById.get(playerId);
  return player === undefined ? UNKNOWN_PLAYER_NAME : formatPlayerName(player);
}

function abbreviatePlayer(
  playerId: string | null,
  playersById: ReadonlyMap<string, Player>,
): string {
  if (playerId === null) {
    return UNDEFINED_OPPONENT_LABEL;
  }
  const player = playersById.get(playerId);
  return player === undefined ? UNKNOWN_PLAYER_NAME : formatAbbreviatedPlayerName(player);
}
