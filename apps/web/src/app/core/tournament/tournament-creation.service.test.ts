import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { CreateTournamentRequest } from '@tablo/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { RefereeSessionStore } from '../auth/referee-session.store';
import { TournamentCreationService } from './tournament-creation.service';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const REQUEST: CreateTournamentRequest = {
  name: 'Open',
  date: '2026-11-28',
  tableCount: 12,
  multiBracketPolicy: { kind: 'UNLIMITED' },
  scoreEntryMode: 'QR_CODE',
  pin: '2468',
};

describe('TournamentCreationService', () => {
  let service: TournamentCreationService;
  let backend: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), TournamentCreationService],
    });
    service = TestBed.inject(TournamentCreationService);
    backend = TestBed.inject(HttpTestingController);
  });

  it('reads whether the instance requires a creation key', async () => {
    const pendingResult = service.fetchInstanceInfo();
    backend.expectOne('/api/instance').flush({ isCreationKeyRequired: true });

    expect(await pendingResult).toEqual({ isOk: true, value: { isCreationKeyRequired: true } });
  });

  it('creates the tournament, sends the creation key and opens the referee session', async () => {
    const pendingResult = service.createTournament(REQUEST, 'secret');
    const request = backend.expectOne('/api/tournaments');
    request.flush(
      { tournamentId: TOURNAMENT_ID, accessToken: 'jwt', expiresAt: '2099-01-01T00:00:00.000Z' },
      { status: 201, statusText: 'Created' },
    );
    const result = await pendingResult;

    expect(request.request.headers.get('x-creation-key')).toBe('secret');
    expect(request.request.body).toEqual(REQUEST);
    expect(result.isOk).toBe(true);
    expect(TestBed.inject(RefereeSessionStore).isAuthenticatedFor(TOURNAMENT_ID)).toBe(true);
  });

  it('omits the creation key header when the instance does not require one', async () => {
    const pendingResult = service.createTournament(REQUEST, null);
    const request = backend.expectOne('/api/tournaments');
    request.flush({ error: 'CREATION_KEY_INVALID' }, { status: 403, statusText: 'Forbidden' });
    const result = await pendingResult;

    expect(request.request.headers.has('x-creation-key')).toBe(false);
    expect(result).toEqual({
      isOk: false,
      failure: {
        kind: 'api',
        code: 'CREATION_KEY_INVALID',
        violations: [],
        body: { error: 'CREATION_KEY_INVALID' },
      },
    });
    expect(TestBed.inject(RefereeSessionStore).session()).toBeNull();
  });
});
