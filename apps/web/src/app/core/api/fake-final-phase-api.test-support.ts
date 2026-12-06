import type {
  AffectedMatch,
  BracketRanking,
  FinalPhase,
  LiveStanding,
  PoolRankingResponse,
} from '@tablo/contracts';
import { buildFakeEntityId } from './fake-roster-api.test-support';
import type { FakeApiRequest, FakeApiResponse } from './fake-fetch.test-support';

export interface FakeCorrectionGate {
  blockingMatches: AffectedMatch[] | null;
  invalidatedMatches: AffectedMatch[] | null;
  isFinalPhaseGenerated: boolean;
}

export interface FakeFinalPhaseState {
  phases: Map<string, FinalPhase>;
  generatedPhases: Map<string, FinalPhase>;
  rankings: Map<string, BracketRanking>;
  generateRefusal: FakeApiResponse | null;
  resetRefusal: FakeApiResponse | null;
  tieOrderRefusal: FakeApiResponse | null;
  tieOrderResult: FinalPhase | null;
  tieOrderRequests: { poolId: string; playerIds: string[] }[];
  correctionGate: FakeCorrectionGate;
}

export function createFakeFinalPhaseState(): FakeFinalPhaseState {
  return {
    phases: new Map(),
    generatedPhases: new Map(),
    rankings: new Map(),
    generateRefusal: null,
    resetRefusal: null,
    tieOrderRefusal: null,
    tieOrderResult: null,
    tieOrderRequests: [],
    correctionGate: {
      blockingMatches: null,
      invalidatedMatches: null,
      isFinalPhaseGenerated: false,
    },
  };
}

export function buildFakeStanding(
  playerId: string,
  displayName: string,
  overrides: Partial<LiveStanding> = {},
): LiveStanding {
  return {
    rank: 1,
    playerId,
    displayName,
    matchPoints: 0,
    matchesPlayed: 0,
    wins: 0,
    losses: 0,
    forfeits: 0,
    setsWon: 0,
    setsLost: 0,
    pointsScored: 0,
    pointsConceded: 0,
    isTieUnresolved: false,
    ...overrides,
  };
}

export function buildFakePoolRanking(
  poolId: string,
  standings: LiveStanding[],
  overrides: Partial<PoolRankingResponse> = {},
): PoolRankingResponse {
  return {
    poolId,
    name: 'A',
    isComplete: true,
    standings,
    unresolvedTieGroups: [],
    tieOrder: [],
    ...overrides,
  };
}

export function buildFakeFinalPhase(overrides: Partial<FinalPhase> = {}): FinalPhase {
  return {
    isGenerated: false,
    canGenerate: false,
    blockers: [],
    pools: [],
    trees: [],
    ...overrides,
  };
}

export function buildFakeRanking(
  bracketId: string,
  bracketName: string,
  overrides: Partial<BracketRanking> = {},
): BracketRanking {
  return {
    bracketId,
    bracketName,
    isComplete: true,
    sections: [
      {
        title: 'Tableau principal',
        isComplete: true,
        entries: [
          {
            playerId: buildFakeEntityId(501),
            displayName: 'Lucas Martin',
            placeFrom: 1,
            placeTo: 1,
          },
          {
            playerId: buildFakeEntityId(502),
            displayName: 'Paul Bernard',
            placeFrom: 2,
            placeTo: 2,
          },
          {
            playerId: buildFakeEntityId(503),
            displayName: 'Hugo Durand',
            placeFrom: 3,
            placeTo: 4,
          },
          { playerId: buildFakeEntityId(504), displayName: 'Adam Petit', placeFrom: 3, placeTo: 4 },
        ],
      },
    ],
    ...overrides,
  };
}

function apiError(status: number, error: string, extra: object = {}): FakeApiResponse {
  return { status, body: { error, ...extra } };
}

function handleFinalPhase(
  state: FakeFinalPhaseState,
  bracketId: string,
  request: FakeApiRequest,
): FakeApiResponse {
  const phase = state.phases.get(bracketId);
  if (phase === undefined) {
    return apiError(404, 'BRACKET_NOT_FOUND');
  }
  if (request.method === 'POST') {
    const generated = state.generatedPhases.get(bracketId);
    if (state.generateRefusal !== null || generated === undefined) {
      return state.generateRefusal ?? apiError(409, 'FINAL_PHASE_NOT_READY', { blockers: [] });
    }
    state.phases.set(bracketId, generated);
    return { status: 200, body: generated };
  }
  if (request.method === 'DELETE') {
    if (state.resetRefusal !== null) {
      return state.resetRefusal;
    }
    const reset = { ...phase, isGenerated: false, trees: [] };
    state.phases.set(bracketId, reset);
    return { status: 200, body: reset };
  }
  return { status: 200, body: phase };
}

function handleTieOrder(
  state: FakeFinalPhaseState,
  bracketId: string,
  poolId: string,
  request: FakeApiRequest,
): FakeApiResponse {
  if (state.tieOrderRefusal !== null) {
    return state.tieOrderRefusal;
  }
  const { playerIds } = request.body as { playerIds: string[] };
  state.tieOrderRequests.push({ poolId, playerIds });
  const result = state.tieOrderResult ?? state.phases.get(bracketId);
  if (result === undefined) {
    return apiError(404, 'BRACKET_NOT_FOUND');
  }
  state.phases.set(bracketId, result);
  return { status: 200, body: result };
}

/**
 * Simule la phase finale (`final-phase`, `tie-order`) et les classements (`ranking`, `rankings`) ;
 * retourne `null` pour une adresse qui ne les concerne pas.
 */
export function handleFakeFinalPhaseRequest(
  state: FakeFinalPhaseState,
  request: FakeApiRequest,
): FakeApiResponse | null {
  if (/\/admin\/rankings$/.test(request.path)) {
    return { status: 200, body: { brackets: [...state.rankings.values()] } };
  }
  const matched =
    /\/admin\/brackets\/([^/]+)\/(final-phase|ranking|pools\/([^/]+)\/tie-order)$/.exec(
      request.path,
    );
  if (matched === null) {
    return null;
  }
  const [, bracketId = '', kind = '', poolId = ''] = matched;
  if (kind === 'final-phase') {
    return handleFinalPhase(state, bracketId, request);
  }
  if (kind === 'ranking') {
    const ranking = state.rankings.get(bracketId);
    return ranking === undefined
      ? apiError(404, 'BRACKET_NOT_FOUND')
      : { status: 200, body: ranking };
  }
  return handleTieOrder(state, bracketId, poolId, request);
}

/** Refus de correction simulé selon la porte configurée ; `null` quand la correction passe. */
export function findFakeCorrectionRefusal(
  state: FakeFinalPhaseState,
  isPoolMatch: boolean,
  hasConfirmedInvalidation: boolean,
): FakeApiResponse | null {
  const gate = state.correctionGate;
  if (gate.isFinalPhaseGenerated && isPoolMatch) {
    return apiError(409, 'FINAL_PHASE_ALREADY_GENERATED');
  }
  if (gate.blockingMatches !== null) {
    return apiError(409, 'CORRECTION_BLOCKED', { blockingMatches: gate.blockingMatches });
  }
  if (gate.invalidatedMatches !== null && !hasConfirmedInvalidation) {
    return apiError(409, 'CORRECTION_NEEDS_CONFIRMATION', {
      invalidatedMatches: gate.invalidatedMatches,
    });
  }
  return null;
}
