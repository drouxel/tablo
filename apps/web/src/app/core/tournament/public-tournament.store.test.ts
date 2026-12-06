import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { PublicTournamentStore } from './public-tournament.store';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const OTHER_TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';
const PUBLIC_INFO = {
  id: TOURNAMENT_ID,
  name: 'Open de Printemps',
  date: '2026-03-14',
  tableCount: 12,
  scoreEntryMode: 'HYBRID',
};

describe('PublicTournamentStore', () => {
  let store: PublicTournamentStore;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), PublicTournamentStore],
    });
    store = TestBed.inject(PublicTournamentStore);
    backend = TestBed.inject(HttpTestingController);
  });

  it('starts idle', () => {
    expect(store.status()).toBe('idle');
    expect(store.tournament()).toBeNull();
  });

  it('loads the public information of the tournament', async () => {
    const pendingLoad = store.load(TOURNAMENT_ID);
    expect(store.status()).toBe('loading');
    backend.expectOne(`/api/t/${TOURNAMENT_ID}`).flush(PUBLIC_INFO);
    await pendingLoad;

    expect(store.status()).toBe('ready');
    expect(store.tournament()).toEqual(PUBLIC_INFO);
  });

  it('does not request the same tournament twice', async () => {
    const pendingLoad = store.load(TOURNAMENT_ID);
    await store.load(TOURNAMENT_ID);
    backend.expectOne(`/api/t/${TOURNAMENT_ID}`).flush(PUBLIC_INFO);
    await pendingLoad;
    await store.load(TOURNAMENT_ID);

    backend.verify();
  });

  it('reports an unknown tournament', async () => {
    const pendingLoad = store.load(TOURNAMENT_ID);
    backend
      .expectOne(`/api/t/${TOURNAMENT_ID}`)
      .flush({ error: 'TOURNAMENT_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await pendingLoad;

    expect(store.status()).toBe('not-found');
    expect(store.tournament()).toBeNull();
  });

  it('reports a technical error and loads again on retry', async () => {
    const pendingLoad = store.load(TOURNAMENT_ID);
    backend.expectOne(`/api/t/${TOURNAMENT_ID}`).error(new ProgressEvent('error'));
    await pendingLoad;
    expect(store.status()).toBe('error');
    expect(store.failureMessage()).toBe('Impossible de joindre le serveur. Réessayez.');

    const pendingRetry = store.retry();
    expect(store.status()).toBe('loading');
    backend.expectOne(`/api/t/${TOURNAMENT_ID}`).flush(PUBLIC_INFO);
    await pendingRetry;

    expect(store.status()).toBe('ready');
  });

  it('does nothing on retry before any load', async () => {
    await store.retry();

    expect(store.status()).toBe('idle');
  });

  it('reports a response outside the contract as a technical error', async () => {
    const pendingLoad = store.load(TOURNAMENT_ID);
    backend.expectOne(`/api/t/${TOURNAMENT_ID}`).flush({ name: 'Open' });
    await pendingLoad;

    expect(store.status()).toBe('error');
    expect(store.failureMessage()).toBe('Une erreur inattendue est survenue. Réessayez.');
  });

  it('ignores the late answer of a tournament that is no longer followed', async () => {
    const firstLoad = store.load(TOURNAMENT_ID);
    const firstRequest = backend.expectOne(`/api/t/${TOURNAMENT_ID}`);
    const secondLoad = store.load(OTHER_TOURNAMENT_ID);
    backend
      .expectOne(`/api/t/${OTHER_TOURNAMENT_ID}`)
      .flush({ ...PUBLIC_INFO, id: OTHER_TOURNAMENT_ID, name: 'Autre' });
    await secondLoad;
    firstRequest.flush(PUBLIC_INFO);
    await firstLoad;

    expect(store.tournament()?.name).toBe('Autre');
  });
});
