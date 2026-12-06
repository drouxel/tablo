import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appConfig } from './app.config';
import { type FakeApiRequest, installFakeFetch } from './core/api/fake-fetch.test-support';
import {
  FAKE_ACCESS_TOKEN,
  FAKE_CREATION_KEY,
  FAKE_PIN,
  FAKE_TOURNAMENT_ID,
  FAKE_UNKNOWN_TOURNAMENT_ID,
  type FakeTournamentApiState,
  SERVER_REFUSED_NAME,
  createFakeTournamentApiState,
} from './core/api/fake-tournament-api.test-support';
import { RefereeSessionStore } from './core/auth/referee-session.store';
import {
  buildFakeLiveMatch,
  buildFakeLiveTable,
  createFakeLiveApi,
  createFakeLiveState,
} from './core/live/fake-live-api.test-support';
import {
  FAKE_MATCH_ID,
  FAKE_UNKNOWN_MATCH_ID,
  buildFakePublicMatch,
  createFakePublicMatchApi,
  type FakePublicMatchState,
  createFakePublicMatchState,
} from './core/public-match/fake-public-match-api.test-support';
import { EVENT_SOURCE_FACTORY } from './core/realtime/event-source-factory.token';
import { createFakeEventSourceFactory } from './core/realtime/fake-event-source.test-support';
import { ADMIN_STREAM_OPENER } from './core/realtime/admin-stream-opener.token';
import {
  type FakeAdminStream,
  createFakeAdminStream,
} from './core/realtime/fake-admin-stream.test-support';
import { THEME_STORAGE_KEY, ThemeService } from './core/theme/theme.service';

const ADMIN_URL = `/t/${FAKE_TOURNAMENT_ID}/admin`;
const NETWORK_MESSAGE = 'Impossible de joindre le serveur. Réessayez.';

describe('application routes', () => {
  let harness: RouterTestingHarness;
  let state: FakeTournamentApiState;
  let matchState: FakePublicMatchState;
  let requests: FakeApiRequest[];
  let eventSourceUrls: string[];
  let adminStream: FakeAdminStream;

  async function settle(): Promise<void> {
    for (let pass = 0; pass < 4; pass += 1) {
      TestBed.tick();
      await harness.fixture.whenStable();
    }
  }

  async function renderRoute(url: string): Promise<string> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await settle();
    return pageText();
  }

  function pageText(): string {
    return (document.body.textContent ?? '').replace(/\s+/g, ' ');
  }

  function currentUrl(): string {
    return TestBed.inject(Router).url;
  }

  function startRefereeSession(): void {
    TestBed.inject(RefereeSessionStore).start({
      tournamentId: FAKE_TOURNAMENT_ID,
      accessToken: FAKE_ACCESS_TOKEN,
      expiresAt: '2099-01-01T00:00:00.000Z',
    });
  }

  function query<TElement extends HTMLElement>(selector: string): TElement {
    const element = document.querySelector<TElement>(selector);
    if (element === null) {
      throw new Error(`Element not found: ${selector}`);
    }
    return element;
  }

  async function typeInto(selector: string, value: string): Promise<void> {
    const input = query<HTMLInputElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  }

  async function submitForm(): Promise<void> {
    query<HTMLFormElement>('form').requestSubmit();
    await settle();
  }

  async function clickButton(label: string): Promise<void> {
    const button = [...document.querySelectorAll('button')].find((candidate) =>
      candidate.textContent?.includes(label),
    );
    if (button === undefined) {
      throw new Error(`Button not found: ${label}`);
    }
    button.click();
    await settle();
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    state = createFakeTournamentApiState();
    matchState = createFakePublicMatchState();
    requests = installFakeFetch(
      createFakeLiveApi(
        createFakeLiveState({
          tables: [buildFakeLiveTable(1, buildFakeLiveMatch()), buildFakeLiveTable(2)],
        }),
        state,
        createFakePublicMatchApi(matchState, state),
      ),
    );
    eventSourceUrls = [];
    const fakeFactory = createFakeEventSourceFactory();
    adminStream = createFakeAdminStream();
    TestBed.configureTestingModule({
      providers: [
        ...appConfig.providers,
        {
          provide: EVENT_SOURCE_FACTORY,
          useValue: (url: string) => {
            eventSourceUrls.push(url);
            return fakeFactory.factory(url);
          },
        },
        { provide: ADMIN_STREAM_OPENER, useValue: adminStream.opener },
      ],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('tournament creation page', () => {
    async function fillValidForm(): Promise<void> {
      await typeInto('#create-name', 'Open de Printemps');
      await typeInto('#create-pin', FAKE_PIN);
      await typeInto('#create-pinConfirmation', FAKE_PIN);
    }

    it('shows the creation form with its defaults and a single primary action', async () => {
      const text = await renderRoute('/');

      expect(text).toContain('Créer un tournoi');
      expect(text).toContain('Code PIN du juge-arbitre');
      expect(query<HTMLInputElement>('#create-tableCount').value).toBe('12');
      expect(query<HTMLInputElement>('#create-pin').type).toBe('password');
      expect(query<HTMLInputElement>('#create-pinConfirmation').type).toBe('password');
      expect(document.querySelector('#create-creationKey')).toBeNull();
      expect(document.querySelectorAll('.button-primary')).toHaveLength(1);
      expect(query('.button-primary').textContent).toContain('Créer le tournoi');
    });

    it('shows the creation key field when the instance requires one', async () => {
      state.isCreationKeyRequired = true;

      await renderRoute('/');

      expect(document.querySelector('#create-creationKey')).not.toBeNull();
    });

    it('shows a retryable error when the instance cannot be reached', async () => {
      state.isOffline = true;
      expect(await renderRoute('/')).toContain(NETWORK_MESSAGE);

      state.isOffline = false;
      await clickButton('Réessayer');

      expect(pageText()).toContain('Nom du tournoi');
    });

    it('explains every invalid field and focuses the first one', async () => {
      await renderRoute('/');
      await typeInto('#create-tableCount', '65');

      await submitForm();

      const text = pageText();
      expect(text).toContain('Saisissez le nom du tournoi.');
      expect(text).toContain('Saisissez un nombre de tables entre 1 et 64.');
      expect(text).toContain('Le code PIN doit contenir au moins 4 caractères.');
      expect(query('#create-name').getAttribute('aria-invalid')).toBe('true');
      expect(query('#create-name').getAttribute('aria-describedby')).toBe('create-name-error');
      expect(document.activeElement?.id).toBe('create-name');
      expect(requests.filter((request) => request.method === 'POST')).toHaveLength(0);
    });

    it('rejects a PIN confirmation that differs', async () => {
      await renderRoute('/');
      await fillValidForm();
      await typeInto('#create-pinConfirmation', '1357');

      await submitForm();

      expect(pageText()).toContain('Les deux codes PIN sont différents.');
      expect(document.activeElement?.id).toBe('create-pinConfirmation');
    });

    it('requires the creation key when the instance asks for it', async () => {
      state.isCreationKeyRequired = true;
      await renderRoute('/');
      await fillValidForm();

      await submitForm();

      expect(pageText()).toContain("Saisissez la clé de création de l'instance.");
    });

    it('creates the tournament and opens the referee room', async () => {
      await renderRoute('/');
      await fillValidForm();
      await typeInto('#create-tableCount', '3');

      await submitForm();

      const creation = requests.find((request) => request.path === '/api/tournaments');
      expect(creation?.body).toMatchObject({
        name: 'Open de Printemps',
        tableCount: 3,
        multiBracketPolicy: { kind: 'UNLIMITED' },
        scoreEntryMode: 'QR_CODE',
        pin: FAKE_PIN,
      });
      expect(currentUrl()).toBe(ADMIN_URL);
      expect(TestBed.inject(RefereeSessionStore).isAuthenticatedFor(FAKE_TOURNAMENT_ID)).toBe(true);
      expect(pageText()).toContain('Tables occupées');
    });

    it('sends the maximum number of brackets for the MAX_N policy', async () => {
      await renderRoute('/');
      await fillValidForm();
      query<HTMLInputElement>('input[value="MAX_N"]').click();
      await settle();
      await typeInto('#create-maximumBracketsPerPlayer', '2');

      await submitForm();

      const creation = requests.find((request) => request.path === '/api/tournaments');
      expect(creation?.body).toMatchObject({
        multiBracketPolicy: { kind: 'MAX_N', maximumBracketsPerPlayer: 2 },
      });
    });

    it('sends the creation key header', async () => {
      state.isCreationKeyRequired = true;
      await renderRoute('/');
      await fillValidForm();
      await typeInto('#create-creationKey', FAKE_CREATION_KEY);

      await submitForm();

      const creation = requests.find((request) => request.path === '/api/tournaments');
      expect(creation?.creationKey).toBe(FAKE_CREATION_KEY);
      expect(currentUrl()).toBe(ADMIN_URL);
    });

    it('flags a wrong creation key on its field', async () => {
      state.isCreationKeyRequired = true;
      await renderRoute('/');
      await fillValidForm();
      await typeInto('#create-creationKey', 'mauvaise-cle');

      await submitForm();

      expect(pageText()).toContain('Cette clé de création est incorrecte.');
      expect(document.activeElement?.id).toBe('create-creationKey');
      expect(currentUrl()).toBe('/');
    });

    it('maps the violations returned by the server to the same messages', async () => {
      await renderRoute('/');
      await fillValidForm();
      await typeInto('#create-name', SERVER_REFUSED_NAME);

      await submitForm();

      expect(pageText()).toContain('Le nom ne doit pas dépasser 120 caractères.');
      expect(document.activeElement?.id).toBe('create-name');
    });

    it('reports a network failure on submit and lets the user retry', async () => {
      await renderRoute('/');
      await fillValidForm();
      state.isOffline = true;

      await submitForm();

      expect(pageText()).toContain(NETWORK_MESSAGE);
      expect(query<HTMLButtonElement>('.button-primary').disabled).toBe(false);
    });
  });

  describe('referee login page', () => {
    it('shows the tournament name and asks for the PIN', async () => {
      const text = await renderRoute(`${ADMIN_URL}/login`);

      expect(text).toContain('Open de Printemps');
      expect(text).toContain("Ouvrir l'espace juge-arbitre");
      expect(query<HTMLInputElement>('#login-pin').type).toBe('password');
    });

    it('opens the referee room with the right PIN', async () => {
      await renderRoute(`${ADMIN_URL}/login`);
      await typeInto('#login-pin', FAKE_PIN);

      await submitForm();

      expect(currentUrl()).toBe(ADMIN_URL);
      expect(pageText()).toContain('Tables occupées');
    });

    it('explains a wrong PIN on the field and focuses it', async () => {
      await renderRoute(`${ADMIN_URL}/login`);
      await typeInto('#login-pin', '0000');

      await submitForm();

      expect(pageText()).toContain('Code PIN incorrect. Vérifiez-le et réessayez.');
      expect(query('#login-pin').getAttribute('aria-invalid')).toBe('true');
      expect(query('#login-pin').getAttribute('aria-describedby')).toBe('login-pin-error');
      expect(document.activeElement?.id).toBe('login-pin');
      expect(currentUrl()).toBe(`${ADMIN_URL}/login`);
    });

    it('asks for the PIN before calling the server', async () => {
      await renderRoute(`${ADMIN_URL}/login`);

      await submitForm();

      expect(pageText()).toContain('Saisissez le code PIN du juge-arbitre.');
      expect(requests.some((request) => request.path.endsWith('/login'))).toBe(false);
    });

    it('explains that too many attempts were made', async () => {
      state.isRateLimited = true;
      await renderRoute(`${ADMIN_URL}/login`);
      await typeInto('#login-pin', FAKE_PIN);

      await submitForm();

      expect(pageText()).toContain('Trop de tentatives.');
    });

    it('reports a network failure', async () => {
      await renderRoute(`${ADMIN_URL}/login`);
      await typeInto('#login-pin', FAKE_PIN);
      state.isOffline = true;

      await submitForm();

      expect(pageText()).toContain(NETWORK_MESSAGE);
    });

    it('shows the not-found page for an unknown tournament', async () => {
      expect(await renderRoute(`/t/${FAKE_UNKNOWN_TOURNAMENT_ID}/admin/login`)).toContain(
        'Page introuvable',
      );
    });

    it('offers to retry when the tournament cannot be loaded', async () => {
      state.isOffline = true;
      expect(await renderRoute(`${ADMIN_URL}/login`)).toContain(NETWORK_MESSAGE);

      state.isOffline = false;
      await clickButton('Réessayer');

      expect(pageText()).toContain('Open de Printemps');
    });
  });

  describe('referee area', () => {
    it.each([ADMIN_URL, `${ADMIN_URL}/reglages`, `${ADMIN_URL}/qr-codes`])(
      'redirects %s to the login page without session',
      async (url) => {
        await renderRoute(url);

        expect(currentUrl()).toBe(`${ADMIN_URL}/login`);
      },
    );

    it('shows the room with the tournament card and the navigation entries', async () => {
      startRefereeSession();

      const text = await renderRoute(ADMIN_URL);

      expect(text).toContain('Salle');
      expect(text).toContain('samedi 28 novembre 2026');
      expect(text).toContain('28 novembre 2026 · 3 tables');
      expect(text).toContain('Juge-arbitre');
      expect(text).toContain('Se déconnecter');
      expect(text).toContain('Connecté');
      expect(eventSourceUrls).toEqual([]);
      expect(adminStream.connections.map((connection) => connection.request.url)).toEqual([
        `/api/t/${FAKE_TOURNAMENT_ID}/events/admin`,
      ]);
      expect(document.documentElement.dataset['theme']).toBe('light');
      const navigationLabels = [...document.querySelectorAll('nav a')].map((link) =>
        link.querySelector('span')?.textContent?.trim(),
      );
      expect(navigationLabels).toEqual(['Salle', 'Tableaux', 'Joueurs', 'Classements', 'Réglages']);
      expect(query('nav a[aria-current="page"]').textContent).toContain('Salle');
      const adminRequest = requests.find((request) => request.path.endsWith('/admin/tournament'));
      expect(adminRequest?.authorization).toBe(`Bearer ${FAKE_ACCESS_TOKEN}`);
    });

    it('shows the occupied-table counter and one free card per table', async () => {
      startRefereeSession();

      const text = await renderRoute(ADMIN_URL);

      expect(text).toContain('Tables occupées');
      expect(query('.stat-number').textContent).toBe('0');
      expect(query('.stat-total').textContent).toBe('/ 3');
      expect(document.querySelectorAll('app-table-card')).toHaveLength(3);
      const labels = [...document.querySelectorAll('app-table-card .number')].map((label) =>
        label.textContent?.trim(),
      );
      expect(labels).toEqual(['T01', 'T02', 'T03']);
      expect(text.match(/LIBRE/g)).toHaveLength(3);
      expect(document.querySelectorAll('app-table-card .empty')).toHaveLength(3);
      expect(query('app-table-card .card').getAttribute('data-tone')).toBe('free');
    });

    it('does not offer features outside the tournament setup', async () => {
      startRefereeSession();

      const text = await renderRoute(ADMIN_URL);

      for (const forbidden of ['Appels', 'Litiges', 'Alertes', 'licence']) {
        expect(text).not.toContain(forbidden);
      }
    });

    it('shows a retryable error when the room cannot be loaded', async () => {
      startRefereeSession();
      state.isOffline = true;
      expect(await renderRoute(ADMIN_URL)).toContain(NETWORK_MESSAGE);

      state.isOffline = false;
      await clickButton('Réessayer');

      expect(pageText()).toContain('Tables occupées');
    });

    it('goes back to the login page when the server refuses the token', async () => {
      startRefereeSession();
      state.isAdminTokenAccepted = false;

      await renderRoute(ADMIN_URL);

      expect(currentUrl()).toBe(`${ADMIN_URL}/login`);
      expect(TestBed.inject(RefereeSessionStore).session()).toBeNull();
    });

    it('logs out and returns to the login page', async () => {
      startRefereeSession();
      await renderRoute(ADMIN_URL);

      await clickButton('Se déconnecter');

      expect(currentUrl()).toBe(`${ADMIN_URL}/login`);
      expect(TestBed.inject(RefereeSessionStore).session()).toBeNull();
    });

    it('shows the not-found page when the tournament has no administration view', async () => {
      TestBed.inject(RefereeSessionStore).start({
        tournamentId: FAKE_UNKNOWN_TOURNAMENT_ID,
        accessToken: FAKE_ACCESS_TOKEN,
        expiresAt: '2099-01-01T00:00:00.000Z',
      });

      expect(await renderRoute(`/t/${FAKE_UNKNOWN_TOURNAMENT_ID}/admin`)).toContain(
        'Page introuvable',
      );
    });
  });

  describe('settings page', () => {
    beforeEach(() => {
      startRefereeSession();
    });

    it('recaps the configuration in French', async () => {
      const text = await renderRoute(`${ADMIN_URL}/reglages`);

      expect(text).toContain('Open de Printemps');
      expect(text).toContain('28 novembre 2026');
      expect(text).toContain('Maximum 2 tableaux par joueur');
      expect(text).toContain('Code QR et feuille papier');
      expect(query('nav a[aria-current="page"]').textContent).toContain('Réglages');
    });

    it('prefills the base URL with the origin of the page when none is configured', async () => {
      await renderRoute(`${ADMIN_URL}/reglages`);

      expect(query<HTMLInputElement>('#settings-public-base-url').value).toBe(
        window.location.origin,
      );
      expect(document.body.textContent).not.toContain("Rétablir l'URL par défaut");
    });

    it('prefills the effective base URL of the tournament', async () => {
      state.publicBaseUrl = 'http://192.168.1.50:3000';

      await renderRoute(`${ADMIN_URL}/reglages`);

      expect(query<HTMLInputElement>('#settings-public-base-url').value).toBe(
        'http://192.168.1.50:3000',
      );
      expect(pageText()).toContain("Rétablir l'URL par défaut");
    });

    it('makes the print link the only primary action', async () => {
      await renderRoute(`${ADMIN_URL}/reglages`);

      const primaryActions = document.querySelectorAll('.button-primary');
      expect(primaryActions).toHaveLength(1);
      expect(primaryActions[0]?.textContent).toContain('Imprimer les QR codes des tables');
      expect(primaryActions[0]?.getAttribute('href')).toBe(`${ADMIN_URL}/qr-codes`);
      expect(query('button[type="submit"]').className).toContain('button-secondary');
    });

    it('saves the normalized base URL', async () => {
      await renderRoute(`${ADMIN_URL}/reglages`);
      await typeInto('#settings-public-base-url', ' http://192.168.1.50:3000/ ');

      await submitForm();

      const update = requests.find((request) => request.method === 'PATCH');
      expect(update?.body).toEqual({ publicBaseUrl: 'http://192.168.1.50:3000' });
      expect(update?.authorization).toBe(`Bearer ${FAKE_ACCESS_TOKEN}`);
      expect(pageText()).toContain('URL enregistrée.');
      expect(query<HTMLInputElement>('#settings-public-base-url').value).toBe(
        'http://192.168.1.50:3000',
      );
      expect(pageText()).toContain("Rétablir l'URL par défaut");
    });

    it('rejects an invalid base URL without calling the server', async () => {
      await renderRoute(`${ADMIN_URL}/reglages`);
      await typeInto('#settings-public-base-url', 'tablo.local');

      await submitForm();

      expect(pageText()).toContain('Saisissez une adresse http ou https valide');
      expect(query('#settings-public-base-url').getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement?.id).toBe('settings-public-base-url');
      expect(requests.some((request) => request.method === 'PATCH')).toBe(false);
    });

    it('shows the server refusal of a base URL', async () => {
      await renderRoute(`${ADMIN_URL}/reglages`);
      await typeInto('#settings-public-base-url', 'http://refused.example');

      await submitForm();

      expect(pageText()).toContain('Saisissez une adresse http ou https valide');
    });

    it('resets the base URL to the instance default', async () => {
      state.publicBaseUrl = 'http://192.168.1.50:3000';
      await renderRoute(`${ADMIN_URL}/reglages`);

      await clickButton("Rétablir l'URL par défaut");

      const update = requests.find((request) => request.method === 'PATCH');
      expect(update?.body).toEqual({ publicBaseUrl: null });
      expect(pageText()).toContain('URL par défaut rétablie.');
      expect(query<HTMLInputElement>('#settings-public-base-url').value).toBe(
        window.location.origin,
      );
      expect(pageText()).not.toContain("Rétablir l'URL par défaut");
    });

    it('reports a network failure when saving', async () => {
      await renderRoute(`${ADMIN_URL}/reglages`);
      state.isOffline = true;

      await submitForm();

      expect(pageText()).toContain(NETWORK_MESSAGE);
    });
  });

  describe('QR codes print page', () => {
    beforeEach(() => {
      startRefereeSession();
    });

    it('shows one label per table with the exact access URL in clear', async () => {
      await renderRoute(`${ADMIN_URL}/qr-codes`);

      const labels = [...document.querySelectorAll('.label')];
      expect(labels).toHaveLength(3);
      expect(labels[1]?.textContent).toContain('TABLE');
      expect(labels[1]?.querySelector('.table-number')?.textContent?.trim()).toBe('2');
      expect(labels[1]?.querySelector('.url')?.textContent).toBe(
        `${window.location.origin}/t/${FAKE_TOURNAMENT_ID}/table/2`,
      );
      expect(labels[1]?.textContent).toContain('Open de Printemps');
      expect(labels[1]?.querySelector('svg[role="img"] path')?.getAttribute('d')).toMatch(/^M/);
      expect(document.querySelectorAll('.sheet')).toHaveLength(1);
    });

    it('uses the base URL configured for the tournament', async () => {
      state.publicBaseUrl = 'http://192.168.1.50:3000';

      await renderRoute(`${ADMIN_URL}/qr-codes`);

      expect(query('.label .url').textContent).toBe(
        `http://192.168.1.50:3000/t/${FAKE_TOURNAMENT_ID}/table/1`,
      );
    });

    it('breaks the labels into pages of six', async () => {
      state.tableCount = 14;

      await renderRoute(`${ADMIN_URL}/qr-codes`);

      const labelCounts = [...document.querySelectorAll('.sheet')].map(
        (sheet) => sheet.querySelectorAll('.label').length,
      );
      expect(labelCounts).toEqual([6, 6, 2]);
    });

    it('forces the light theme while it is displayed', async () => {
      TestBed.inject(ThemeService).chooseTheme('dark');

      await renderRoute(`${ADMIN_URL}/qr-codes`);
      expect(document.documentElement.dataset['theme']).toBe('light');

      await harness.navigateByUrl(`${ADMIN_URL}/reglages`);
      await settle();
      expect(document.documentElement.dataset['theme']).toBe('dark');
    });

    it('prints the page on demand and links back to the settings', async () => {
      const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
      await renderRoute(`${ADMIN_URL}/qr-codes`);

      await clickButton('Imprimer');

      expect(print).toHaveBeenCalledOnce();
      expect(query('.toolbar a').getAttribute('href')).toBe(`${ADMIN_URL}/reglages`);
      print.mockRestore();
    });

    it('shows a retryable error when the tournament cannot be loaded', async () => {
      state.isOffline = true;
      expect(await renderRoute(`${ADMIN_URL}/qr-codes`)).toContain(NETWORK_MESSAGE);

      state.isOffline = false;
      await clickButton('Réessayer');

      expect(document.querySelectorAll('.label')).toHaveLength(3);
    });

    it('shows the not-found page for a tournament without administration view', async () => {
      TestBed.inject(RefereeSessionStore).start({
        tournamentId: FAKE_UNKNOWN_TOURNAMENT_ID,
        accessToken: FAKE_ACCESS_TOKEN,
        expiresAt: '2099-01-01T00:00:00.000Z',
      });

      expect(await renderRoute(`/t/${FAKE_UNKNOWN_TOURNAMENT_ID}/admin/qr-codes`)).toContain(
        'Page introuvable',
      );
    });
  });

  describe('public pages', () => {
    it('shows the table page in dark theme with the tournament name under the label', async () => {
      const text = await renderRoute(`/t/${FAKE_TOURNAMENT_ID}/table/2`);

      expect(text).toContain('T02');
      expect(text).toContain('Open de Printemps');
      expect(text).toContain("En attente d'un match");
      expect(document.documentElement.dataset['theme']).toBe('dark');
      expect(eventSourceUrls).toEqual([`/api/t/${FAKE_TOURNAMENT_ID}/events/public`]);
      expect(requests.map((request) => request.path)).toEqual([
        `/api/t/${FAKE_TOURNAMENT_ID}`,
        `/api/t/${FAKE_TOURNAMENT_ID}/tables/2/active-match`,
      ]);
    });

    it('lets the stored theme win on the table page', async () => {
      localStorage.setItem(THEME_STORAGE_KEY, 'light');

      await renderRoute(`/t/${FAKE_TOURNAMENT_ID}/table/2`);

      expect(document.documentElement.dataset['theme']).toBe('light');
    });

    it('shows the last table of the tournament', async () => {
      expect(await renderRoute(`/t/${FAKE_TOURNAMENT_ID}/table/3`)).toContain('T03');
    });

    it('shows the not-found page when the table number exceeds the table count', async () => {
      const text = await renderRoute(`/t/${FAKE_TOURNAMENT_ID}/table/4`);

      expect(text).toContain('Page introuvable');
      expect(text).not.toContain('T04');
    });

    it('shows the not-found page when the tournament does not exist', async () => {
      expect(await renderRoute(`/t/${FAKE_UNKNOWN_TOURNAMENT_ID}/table/1`)).toContain(
        'Page introuvable',
      );
    });

    it('shows a retryable error on the table page when the server is unreachable', async () => {
      state.isOffline = true;
      expect(await renderRoute(`/t/${FAKE_TOURNAMENT_ID}/table/1`)).toContain(NETWORK_MESSAGE);

      state.isOffline = false;
      await clickButton('Réessayer');

      expect(pageText()).toContain('T01');
    });

    it('shows the match page of a match in progress in dark theme', async () => {
      matchState.matches = [buildFakePublicMatch()];

      const text = await renderRoute(`/t/${FAKE_TOURNAMENT_ID}/match/${FAKE_MATCH_ID}`);

      expect(text).toContain('Tableau A · Demi-finale');
      expect(text).toContain('Envoyer le score au juge-arbitre');
      expect(document.documentElement.dataset['theme']).toBe('dark');
    });

    it('shows the not-found page for an unknown match', async () => {
      expect(
        await renderRoute(`/t/${FAKE_TOURNAMENT_ID}/match/${FAKE_UNKNOWN_MATCH_ID}`),
      ).toContain('Page introuvable');
    });

    it('shows the live page with the tournament name and the tables', async () => {
      const text = await renderRoute(`/t/${FAKE_TOURNAMENT_ID}/live`);

      expect(text).toContain('Open de Printemps');
      expect(text).toContain('Alice Durand');
      expect(text).toContain('Libre');
    });

    it('shows the not-found page on the live page of an unknown tournament', async () => {
      expect(await renderRoute(`/t/${FAKE_UNKNOWN_TOURNAMENT_ID}/live`)).toContain(
        'Page introuvable',
      );
    });

    it('shows a retryable error on the live page when the server is unreachable', async () => {
      state.isOffline = true;
      expect(await renderRoute(`/t/${FAKE_TOURNAMENT_ID}/live`)).toContain(NETWORK_MESSAGE);

      state.isOffline = false;
      await clickButton('Réessayer');

      expect(pageText()).toContain('Open de Printemps');
    });
  });

  it.each([
    '/t/not-a-uuid/admin',
    '/t/not-a-uuid/live',
    `/t/${FAKE_TOURNAMENT_ID}/table/0`,
    `/t/${FAKE_TOURNAMENT_ID}/table/65`,
    `/t/${FAKE_TOURNAMENT_ID}/table/abc`,
    `/t/${FAKE_TOURNAMENT_ID}/match/not-an-id`,
    `/t/${FAKE_TOURNAMENT_ID}/unknown`,
    `/t/${FAKE_TOURNAMENT_ID}/admin/unknown`,
    `/t/${FAKE_TOURNAMENT_ID}`,
    '/elsewhere',
  ])('shows the not-found page for %s', async (url) => {
    expect(await renderRoute(url)).toContain('Page introuvable');
  });
});
