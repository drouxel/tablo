import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AdminTournamentStore } from './admin-tournament.store';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const ADMIN_URL = `/api/t/${TOURNAMENT_ID}/admin/tournament`;
const SETTINGS_URL = `/api/t/${TOURNAMENT_ID}/admin/settings`;
const ADMIN_VIEW = {
  id: TOURNAMENT_ID,
  name: 'Open de Printemps',
  date: '2026-03-14',
  tableCount: 2,
  scoreEntryMode: 'QR_CODE',
  multiBracketPolicy: { kind: 'UNLIMITED' },
  publicBaseUrl: null,
  isPublicBaseUrlCustomized: false,
  tables: [
    { number: 1, status: 'LIBRE' },
    { number: 2, status: 'LIBRE' },
  ],
};

describe('AdminTournamentStore', () => {
  let store: AdminTournamentStore;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), AdminTournamentStore],
    });
    store = TestBed.inject(AdminTournamentStore);
    backend = TestBed.inject(HttpTestingController);
  });

  async function loadView(): Promise<void> {
    const pendingLoad = store.load(TOURNAMENT_ID);
    backend.expectOne(ADMIN_URL).flush(ADMIN_VIEW);
    await pendingLoad;
  }

  it('loads the administration view once', async () => {
    await loadView();
    await store.load(TOURNAMENT_ID);

    expect(store.status()).toBe('ready');
    expect(store.view()).toEqual(ADMIN_VIEW);
    backend.verify();
  });

  it('reports an unknown tournament', async () => {
    const pendingLoad = store.load(TOURNAMENT_ID);
    backend
      .expectOne(ADMIN_URL)
      .flush({ error: 'TOURNAMENT_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await pendingLoad;

    expect(store.status()).toBe('not-found');
  });

  it('reports a technical error then loads again on retry', async () => {
    const pendingLoad = store.load(TOURNAMENT_ID);
    backend.expectOne(ADMIN_URL).error(new ProgressEvent('error'));
    await pendingLoad;
    expect(store.status()).toBe('error');
    expect(store.failureMessage()).toBe('Impossible de joindre le serveur. Réessayez.');

    const pendingRetry = store.retry();
    backend.expectOne(ADMIN_URL).flush(ADMIN_VIEW);
    await pendingRetry;

    expect(store.status()).toBe('ready');
  });

  it('does nothing on retry before any load', async () => {
    await store.retry();

    expect(store.status()).toBe('idle');
  });

  it('replaces the view with the one returned after a base URL update', async () => {
    await loadView();
    const updatedView = {
      ...ADMIN_VIEW,
      publicBaseUrl: 'http://192.168.1.50:3000',
      isPublicBaseUrlCustomized: true,
    };

    const pendingUpdate = store.updatePublicBaseUrl(TOURNAMENT_ID, 'http://192.168.1.50:3000');
    const request = backend.expectOne(SETTINGS_URL);
    request.flush(updatedView);
    const result = await pendingUpdate;

    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ publicBaseUrl: 'http://192.168.1.50:3000' });
    expect(result.isOk).toBe(true);
    expect(store.view()).toEqual(updatedView);
  });

  it('keeps the view when the update is refused', async () => {
    await loadView();

    const pendingUpdate = store.updatePublicBaseUrl(TOURNAMENT_ID, null);
    backend
      .expectOne(SETTINGS_URL)
      .flush({ error: 'INVALID_PUBLIC_BASE_URL' }, { status: 400, statusText: 'Bad Request' });
    const result = await pendingUpdate;

    expect(result).toEqual({
      isOk: false,
      failure: {
        kind: 'api',
        code: 'INVALID_PUBLIC_BASE_URL',
        violations: [],
        body: { error: 'INVALID_PUBLIC_BASE_URL' },
      },
    });
    expect(store.view()).toEqual(ADMIN_VIEW);
  });
});
