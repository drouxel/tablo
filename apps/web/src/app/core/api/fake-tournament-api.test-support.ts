import type { FakeApiHandler, FakeApiRequest, FakeApiResponse } from './fake-fetch.test-support';
import {
  type FakeRosterState,
  createFakeRosterState,
  handleFakeRosterRequest,
} from './fake-roster-api.test-support';
import {
  type FakeFinalPhaseState,
  createFakeFinalPhaseState,
  handleFakeFinalPhaseRequest,
} from './fake-final-phase-api.test-support';
import { handleFakeRoomRequest } from './fake-room-api.test-support';

export const FAKE_TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
export const FAKE_UNKNOWN_TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';
export const FAKE_PIN = '2468';
export const FAKE_CREATION_KEY = 'cle-instance';
export const FAKE_ACCESS_TOKEN = 'jwt-token';
export const SERVER_REFUSED_NAME = 'Refusé par le serveur';

export interface FakeTournamentApiState {
  isOffline: boolean;
  isCreationKeyRequired: boolean;
  isRateLimited: boolean;
  isAdminTokenAccepted: boolean;
  tableCount: number;
  scoreEntryMode: 'QR_CODE' | 'PAPER_SHEET' | 'HYBRID';
  nowIso: string;
  publicBaseUrl: string | null;
  multiBracketPolicyKind: 'UNLIMITED' | 'MAX_N' | 'EXCLUSIVE_GROUPS';
  roster: FakeRosterState;
  finalPhase: FakeFinalPhaseState;
}

export function createFakeTournamentApiState(
  overrides: Partial<FakeTournamentApiState> = {},
): FakeTournamentApiState {
  return {
    isOffline: false,
    isCreationKeyRequired: false,
    isRateLimited: false,
    isAdminTokenAccepted: true,
    tableCount: 3,
    scoreEntryMode: 'HYBRID',
    nowIso: '2026-11-28T14:41:00.000Z',
    publicBaseUrl: null,
    multiBracketPolicyKind: 'MAX_N',
    roster: createFakeRosterState({ maximumBracketsPerPlayer: 2 }),
    finalPhase: createFakeFinalPhaseState(),
    ...overrides,
  };
}

const EXPIRES_AT = '2099-01-01T00:00:00.000Z';

function apiError(status: number, error: string, violations?: string[]): FakeApiResponse {
  return { status, body: { error, ...(violations ? { violations } : {}) } };
}

function buildAdminView(state: FakeTournamentApiState) {
  return {
    id: FAKE_TOURNAMENT_ID,
    name: 'Open de Printemps',
    date: '2026-11-28',
    tableCount: state.tableCount,
    scoreEntryMode: state.scoreEntryMode,
    multiBracketPolicy: buildFakePolicy(state),
    publicBaseUrl: state.publicBaseUrl,
    isPublicBaseUrlCustomized: state.publicBaseUrl !== null,
    tables: Array.from({ length: state.tableCount }, (_unused, index) => ({
      number: index + 1,
      status: 'LIBRE',
    })),
  };
}

function handleCreation(request: FakeApiRequest, state: FakeTournamentApiState): FakeApiResponse {
  const body = request.body as { name: string };
  if (state.isCreationKeyRequired && request.creationKey !== FAKE_CREATION_KEY) {
    return apiError(403, 'CREATION_KEY_INVALID');
  }
  if (body.name === SERVER_REFUSED_NAME) {
    return apiError(400, 'INVALID_TOURNAMENT_CONFIGURATION', ['NAME_TOO_LONG']);
  }
  return {
    status: 201,
    body: {
      tournamentId: FAKE_TOURNAMENT_ID,
      accessToken: FAKE_ACCESS_TOKEN,
      expiresAt: EXPIRES_AT,
    },
  };
}

function handleLogin(request: FakeApiRequest, state: FakeTournamentApiState): FakeApiResponse {
  if (state.isRateLimited) {
    return apiError(429, 'TOO_MANY_REQUESTS');
  }
  const { pin } = request.body as { pin: string };
  return pin === FAKE_PIN
    ? { status: 200, body: { accessToken: FAKE_ACCESS_TOKEN, expiresAt: EXPIRES_AT } }
    : apiError(401, 'INVALID_PIN');
}

function buildFakePolicy(state: FakeTournamentApiState) {
  return state.multiBracketPolicyKind === 'MAX_N'
    ? { kind: 'MAX_N', maximumBracketsPerPlayer: 2 }
    : { kind: state.multiBracketPolicyKind };
}

function handleAdmin(request: FakeApiRequest, state: FakeTournamentApiState): FakeApiResponse {
  const isAuthorized =
    state.isAdminTokenAccepted && request.authorization === `Bearer ${FAKE_ACCESS_TOKEN}`;
  if (!isAuthorized) {
    return apiError(401, 'UNAUTHORIZED');
  }
  const finalPhaseResponse = handleFakeFinalPhaseRequest(state.finalPhase, request);
  if (finalPhaseResponse !== null) {
    return finalPhaseResponse;
  }
  const roomResponse = handleFakeRoomRequest(state, request);
  if (roomResponse !== null) {
    return roomResponse;
  }
  const rosterResponse = handleFakeRosterRequest(state.roster, request);
  if (rosterResponse !== null) {
    return rosterResponse;
  }
  if (request.method === 'PATCH') {
    const { publicBaseUrl } = request.body as { publicBaseUrl: string | null };
    if (publicBaseUrl === 'http://refused.example') {
      return apiError(400, 'INVALID_PUBLIC_BASE_URL');
    }
    state.publicBaseUrl = publicBaseUrl;
  }
  return { status: 200, body: buildAdminView(state) };
}

/** Simule l'API des tournois ; l'état modifiable permet de piloter les cas d'erreur. */
export function createFakeTournamentApi(state: FakeTournamentApiState): FakeApiHandler {
  const tournamentPath = `/api/t/${FAKE_TOURNAMENT_ID}`;
  return (request) => {
    if (state.isOffline) {
      return { status: 0 };
    }
    if (request.path === '/api/instance') {
      return { status: 200, body: { isCreationKeyRequired: state.isCreationKeyRequired } };
    }
    if (request.path === '/api/tournaments') {
      return handleCreation(request, state);
    }
    if (request.path === tournamentPath) {
      return {
        status: 200,
        body: {
          id: FAKE_TOURNAMENT_ID,
          name: 'Open de Printemps',
          date: '2026-11-28',
          tableCount: state.tableCount,
          scoreEntryMode: state.scoreEntryMode,
        },
      };
    }
    if (request.path === `${tournamentPath}/admin/login`) {
      return handleLogin(request, state);
    }
    if (request.path.startsWith(`${tournamentPath}/admin/`)) {
      return handleAdmin(request, state);
    }
    return apiError(404, 'TOURNAMENT_NOT_FOUND');
  };
}
