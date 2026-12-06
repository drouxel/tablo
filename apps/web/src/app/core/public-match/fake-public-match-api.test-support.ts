import type { PublicMatchView } from '@tablo/contracts';
import { findMatchScoreViolations, formatMatchScoreViolation } from '@tablo/domain';
import type {
  FakeApiHandler,
  FakeApiRequest,
  FakeApiResponse,
} from '../api/fake-fetch.test-support';
import {
  FAKE_TOURNAMENT_ID,
  type FakeTournamentApiState,
  createFakeTournamentApi,
} from '../api/fake-tournament-api.test-support';

export const FAKE_MATCH_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f2001';
export const FAKE_OTHER_MATCH_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f2002';
export const FAKE_UNKNOWN_MATCH_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f2fff';
export const FAKE_PLAYER_ONE_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f3001';
export const FAKE_PLAYER_TWO_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f3002';

export interface FakePublicMatchState {
  matches: PublicMatchView[];
  forcedSubmitFailure: FakeApiResponse | null;
}

export function createFakePublicMatchState(
  matches: readonly PublicMatchView[] = [],
): FakePublicMatchState {
  return { matches: [...matches], forcedSubmitFailure: null };
}

export function buildFakePublicMatch(overrides: Partial<PublicMatchView> = {}): PublicMatchView {
  return {
    matchId: FAKE_MATCH_ID,
    bracketName: 'Tableau A',
    phaseLabel: 'Demi-finale',
    tableNumber: 2,
    status: 'EN_COURS',
    setsToWin: 3,
    pointsPerSet: 11,
    player1: { id: FAKE_PLAYER_ONE_ID, displayName: 'Lucas Martin' },
    player2: { id: FAKE_PLAYER_TWO_ID, displayName: 'Théo Gauthier' },
    sets: null,
    winnerId: null,
    isScoreEntryEnabled: true,
    ...overrides,
  };
}

function apiError(status: number, error: string, violations?: string[]): FakeApiResponse {
  return { status, body: { error, ...(violations ? { violations } : {}) } };
}

function isOnTable(match: PublicMatchView): boolean {
  return match.status === 'EN_COURS' || match.status === 'A_VALIDER';
}

function submitScore(
  state: FakePublicMatchState,
  match: PublicMatchView,
  request: FakeApiRequest,
): FakeApiResponse {
  if (state.forcedSubmitFailure !== null) {
    return state.forcedSubmitFailure;
  }
  if (!match.isScoreEntryEnabled) {
    return apiError(403, 'SCORE_ENTRY_DISABLED');
  }
  if (match.status !== 'EN_COURS') {
    return apiError(409, 'INVALID_MATCH_STATE', ['submit-score', match.status]);
  }
  const { sets } = request.body as { sets: NonNullable<PublicMatchView['sets']> };
  const violations = findMatchScoreViolations(sets, match);
  if (violations.length > 0) {
    return apiError(400, 'INVALID_MATCH_SCORE', violations.map(formatMatchScoreViolation));
  }
  const submittedMatch: PublicMatchView = { ...match, status: 'A_VALIDER', sets };
  state.matches = state.matches.map((candidate) =>
    candidate.matchId === match.matchId ? submittedMatch : candidate,
  );
  return { status: 200, body: submittedMatch };
}

function handlePublicMatchRequest(
  state: FakePublicMatchState,
  request: FakeApiRequest,
  tableCount: number,
): FakeApiResponse | null {
  const tablePrefix = `/api/t/${FAKE_TOURNAMENT_ID}/tables/`;
  if (request.path.startsWith(tablePrefix)) {
    const tableNumber = Number(request.path.slice(tablePrefix.length).split('/')[0]);
    if (tableNumber > tableCount) {
      return apiError(404, 'TABLE_NOT_FOUND');
    }
    const match = state.matches.find(
      (candidate) => candidate.tableNumber === tableNumber && isOnTable(candidate),
    );
    return { status: 200, body: { tableNumber, match: match ?? null } };
  }
  const matchPrefix = `/api/t/${FAKE_TOURNAMENT_ID}/matches/`;
  if (!request.path.startsWith(matchPrefix)) {
    return null;
  }
  const [matchId, action] = request.path.slice(matchPrefix.length).split('/');
  const match = state.matches.find((candidate) => candidate.matchId === matchId);
  if (match === undefined) {
    return apiError(404, 'MATCH_NOT_FOUND');
  }
  return action === 'submit-score'
    ? submitScore(state, match, request)
    : { status: 200, body: match };
}

/** Simule l'API publique des matchs en plus de l'API des tournois. */
export function createFakePublicMatchApi(
  state: FakePublicMatchState,
  tournamentState: FakeTournamentApiState,
): FakeApiHandler {
  const tournamentApi = createFakeTournamentApi(tournamentState);
  return (request) => {
    if (tournamentState.isOffline) {
      return { status: 0 };
    }
    return (
      handlePublicMatchRequest(state, request, tournamentState.tableCount) ?? tournamentApi(request)
    );
  };
}
