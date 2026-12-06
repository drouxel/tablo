import type {
  ActiveTableMatch,
  LiveMatchView,
  LiveView,
  PlayerView,
  PublicMatchView,
  QueueEntryView,
  RoomMatchView,
  RoomView,
} from '@tablo/application';
import { toBracketTreeResponse } from './final-phase-response-mappers';
import type {
  ActiveTableMatchResponse,
  LiveMatch,
  LiveView as LiveViewResponse,
  MatchPlayer,
  PublicMatchView as PublicMatchResponse,
  QueueEntry,
  RoomMatch,
  RoomView as RoomViewResponse,
} from '@tablo/contracts';

function toPlayerResponse(player: PlayerView): MatchPlayer {
  return { id: player.id, displayName: player.displayName };
}

function toIso(date: Date | null): string | null {
  return date === null ? null : date.toISOString();
}

export function toRoomMatchResponse(match: RoomMatchView): RoomMatch {
  return {
    ...match,
    player1: toPlayerResponse(match.player1),
    player2: toPlayerResponse(match.player2),
    sets: match.sets === null ? null : match.sets.map((set) => ({ ...set })),
    startedAt: toIso(match.startedAt),
    submittedAt: toIso(match.submittedAt),
    finishedAt: toIso(match.finishedAt),
  };
}

export function toPublicMatchResponse(match: PublicMatchView): PublicMatchResponse {
  return {
    ...match,
    player1: toPlayerResponse(match.player1),
    player2: toPlayerResponse(match.player2),
    sets: match.sets === null ? null : match.sets.map((set) => ({ ...set })),
  };
}

export function toActiveTableMatchResponse(active: ActiveTableMatch): ActiveTableMatchResponse {
  return {
    tableNumber: active.tableNumber,
    match: active.match === null ? null : toPublicMatchResponse(active.match),
  };
}

function toQueueEntryResponse(entry: QueueEntryView): QueueEntry {
  return {
    ...entry,
    player1: toPlayerResponse(entry.player1),
    player2: toPlayerResponse(entry.player2),
    busyPlayers: entry.busyPlayers.map((busy) => ({ ...busy })),
    player1LastFinishedAt: toIso(entry.player1LastFinishedAt),
    player2LastFinishedAt: toIso(entry.player2LastFinishedAt),
  };
}

export function toRoomViewResponse(room: RoomView): RoomViewResponse {
  return {
    tables: room.tables.map((table) => ({
      number: table.number,
      status: table.status,
      match: table.match === null ? null : toRoomMatchResponse(table.match),
    })),
    queue: room.queue.map(toQueueEntryResponse),
    pendingValidation: room.pendingValidation.map(toRoomMatchResponse),
    recentResults: room.recentResults.map(toRoomMatchResponse),
    playedMatchCount: room.playedMatchCount,
    totalMatchCount: room.totalMatchCount,
  };
}

function toLiveMatchResponse(match: LiveMatchView): LiveMatch {
  return {
    ...match,
    player1: toPlayerResponse(match.player1),
    player2: toPlayerResponse(match.player2),
    sets: match.sets === null ? null : match.sets.map((set) => ({ ...set })),
    startedAt: toIso(match.startedAt),
  };
}

export function toLiveViewResponse(view: LiveView): LiveViewResponse {
  return {
    generatedAt: view.generatedAt.toISOString(),
    tables: view.tables.map((table) => ({
      number: table.number,
      status: table.status,
      match: table.match === null ? null : toLiveMatchResponse(table.match),
    })),
    pools: view.pools.map((pool) => ({
      ...pool,
      standings: pool.standings.map((standing) => ({ ...standing })),
      matches: pool.matches.map(toLiveMatchResponse),
    })),
    brackets: view.brackets.map((bracket) => ({
      ...bracket,
      trees: bracket.trees.map(toBracketTreeResponse),
    })),
  };
}
