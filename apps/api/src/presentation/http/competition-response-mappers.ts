import type { BracketDetail, BracketRecord, PlayerRecord } from '@tablo/application';
import type {
  Bracket,
  BracketConfigurationRequest,
  BracketDetail as BracketDetailResponse,
  Player,
} from '@tablo/contracts';
import type { BracketConfiguration, TargetPoolSize } from '@tablo/domain';

export function toPlayerResponse(player: PlayerRecord): Player {
  return { ...player, bracketIds: [...player.bracketIds] };
}

export function toBracketResponse(bracket: BracketRecord): Bracket {
  return { ...bracket };
}

export function toBracketDetailResponse(detail: BracketDetail): BracketDetailResponse {
  return {
    bracket: toBracketResponse(detail.bracket),
    pools: detail.pools.map((pool) => ({ ...pool, playerIds: [...pool.playerIds] })),
    matches: detail.matches.map((match) => ({
      id: match.id,
      poolId: match.poolId,
      position: match.position,
      player1Id: match.player1Id,
      player2Id: match.player2Id,
      status: match.status,
      tableNumber: match.tableNumber,
      sets: match.sets === null ? null : match.sets.map((set) => ({ ...set })),
      winnerId: match.winnerId,
      forfeitedPlayerId: match.forfeitedPlayerId,
    })),
  };
}

export function toBracketConfiguration(request: BracketConfigurationRequest): BracketConfiguration {
  return {
    name: request.name,
    format: request.format,
    setsToWin: request.setsToWin,
    pointsPerSet: request.pointsPerSet,
    exclusiveGroup: request.exclusiveGroup,
    poolPhase:
      request.poolPhase === null
        ? null
        : { ...request.poolPhase, poolSize: request.poolPhase.poolSize as TargetPoolSize },
  };
}
