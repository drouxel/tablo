import type {
  LiveBracket,
  LiveMatch,
  LivePool,
  LiveStanding,
  LiveTable,
  LiveView,
} from '@tablo/contracts';
import type { FakeApiHandler } from '../api/fake-fetch.test-support';
import {
  FAKE_TOURNAMENT_ID,
  type FakeTournamentApiState,
} from '../api/fake-tournament-api.test-support';

export interface FakeLiveState {
  tables: LiveTable[];
  pools: LivePool[];
  brackets: LiveBracket[];
  generatedAt: string | null;
  forcedFailureStatus: number | null;
}

export function createFakeLiveState(overrides: Partial<FakeLiveState> = {}): FakeLiveState {
  return {
    tables: [],
    pools: [],
    brackets: [],
    generatedAt: null,
    forcedFailureStatus: null,
    ...overrides,
  };
}

export function buildFakeLiveMatch(overrides: Partial<LiveMatch> = {}): LiveMatch {
  return {
    matchId: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f4001',
    bracketName: 'Tableau A',
    poolName: 'Poule A',
    status: 'EN_COURS',
    tableNumber: 1,
    player1: { id: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f5001', displayName: 'Alice Durand' },
    player2: { id: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f5002', displayName: 'Bob Martin' },
    sets: null,
    winnerId: null,
    forfeitedPlayerId: null,
    startedAt: null,
    ...overrides,
  };
}

export function buildFakeLiveTable(number: number, match: LiveMatch | null = null): LiveTable {
  return { number, status: match === null ? 'LIBRE' : 'OCCUPEE', match };
}

export function buildFakeLiveStanding(overrides: Partial<LiveStanding> = {}): LiveStanding {
  return {
    rank: 1,
    playerId: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f5001',
    displayName: 'Alice Durand',
    matchPoints: 4,
    matchesPlayed: 2,
    wins: 2,
    losses: 0,
    forfeits: 0,
    setsWon: 6,
    setsLost: 2,
    pointsScored: 90,
    pointsConceded: 60,
    isTieUnresolved: false,
    ...overrides,
  };
}

export function buildFakeLivePool(overrides: Partial<LivePool> = {}): LivePool {
  return {
    poolId: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f6001',
    name: 'Poule A',
    bracketId: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f7001',
    bracketName: 'Tableau A',
    isComplete: false,
    standings: [],
    matches: [],
    ...overrides,
  };
}

export function buildFakeLiveBracket(overrides: Partial<LiveBracket> = {}): LiveBracket {
  return {
    id: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f7001',
    name: 'Tableau A',
    format: 'POULES_PUIS_TABLEAU',
    status: 'ACTIF',
    playedMatchCount: 0,
    totalMatchCount: 6,
    trees: [],
    ...overrides,
  };
}

function buildLiveView(state: FakeLiveState): LiveView {
  return {
    generatedAt: state.generatedAt ?? new Date().toISOString(),
    tables: state.tables,
    pools: state.pools,
    brackets: state.brackets,
  };
}

/** Ajoute l'instantané live à une API publique simulée ; la coupure réseau du tournoi s'applique. */
export function createFakeLiveApi(
  state: FakeLiveState,
  tournamentState: FakeTournamentApiState,
  nextHandler: FakeApiHandler,
): FakeApiHandler {
  const livePath = `/api/t/${FAKE_TOURNAMENT_ID}/live`;
  return (request) => {
    if (request.path !== livePath) {
      return nextHandler(request);
    }
    if (tournamentState.isOffline) {
      return { status: 0 };
    }
    if (state.forcedFailureStatus !== null) {
      return { status: state.forcedFailureStatus, body: { error: 'INTERNAL_ERROR' } };
    }
    return { status: 200, body: buildLiveView(state) };
  };
}
