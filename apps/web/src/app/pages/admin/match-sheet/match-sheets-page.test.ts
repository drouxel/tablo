import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type FakeStartedBracket,
  addFakeStartedBracket,
} from '../../../core/api/fake-room-api.test-support';
import { FAKE_TOURNAMENT_ID } from '../../../core/api/fake-tournament-api.test-support';
import { RefereeSessionStore } from '../../../core/auth/referee-session.store';
import { ADMIN_URL, useAdminRouteHarness } from '../../../testing/admin-route-harness.test-support';

const SHEETS_URL = `${ADMIN_URL}/feuilles-de-match`;

describe('Match sheets page', () => {
  const app = useAdminRouteHarness();
  let started: FakeStartedBracket;

  function seed(): void {
    app.state.tableCount = 4;
    started = addFakeStartedBracket(app.state.roster, {
      name: 'Seniors M',
      setsToWin: 3,
      playerNames: [
        ['Lucas', 'Martin'],
        ['Marie', 'Le Gall'],
        ['Hugo', 'Durand'],
      ],
    });
    Object.assign(started.matches[0] ?? {}, {
      status: 'EN_COURS',
      tableNumber: 4,
      startedAt: '2026-11-28T14:41:00.000Z',
    });
  }

  function matchId(index: number): string {
    return started.matches[index]?.id ?? '';
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks a visitor without session to log in', async () => {
    TestBed.inject(RefereeSessionStore).clear();

    await app.render(SHEETS_URL);

    expect(app.currentUrl()).toBe(`/t/${FAKE_TOURNAMENT_ID}/admin/login`);
  });

  it('sets its title and forces the light theme', async () => {
    seed();
    localStorage.setItem('tablo.theme', 'dark');

    await app.render(`${SHEETS_URL}?matchIds=${matchId(0)}`);

    expect(document.title).toBe('Feuilles de match – Tablo');
    expect(document.documentElement.dataset['theme']).toBe('light');
  });

  it('prints one sheet per requested match with table, players and a blank sets grid', async () => {
    seed();

    await app.render(`${SHEETS_URL}?matchIds=${matchId(0)},${matchId(1)}`);

    const sheets = app.queryAll('article.sheet');
    expect(sheets).toHaveLength(2);
    const first = app.query('article.sheet').textContent.replace(/\s+/g, ' ');
    expect(first).toContain('Open de Printemps');
    expect(first).toContain('Seniors M · Poule A');
    expect(app.query('.table-title').textContent.replace(/\s+/g, ' ').trim()).toBe('TABLE 4');
    expect(first).toContain('Lucas MARTIN');
    expect(first).toContain('Marie LE GALL');
    expect(first).toContain('Score final en manches');
    expect(first).toContain('Vainqueur');
    expect(first).toContain('Signature du juge-arbitre');
    expect(sheets[0]?.querySelectorAll('tbody tr')).toHaveLength(5);
    expect(sheets[0]?.querySelectorAll('.tick-box')).toHaveLength(10);
    expect(sheets[1]?.querySelector('.table-number')).toBeNull();
    expect(sheets[1]?.querySelector('.table-blank')).not.toBeNull();
  });

  it('adds the individual QR code and its address in hybrid mode', async () => {
    seed();
    app.state.publicBaseUrl = 'http://192.168.1.50:3000';

    await app.render(`${SHEETS_URL}?matchIds=${matchId(0)}`);

    expect(app.query('article.sheet svg.qr path.qr-modules').getAttribute('d')).toMatch(/^M/);
    expect(app.query('article.sheet .url').textContent).toBe(
      `http://192.168.1.50:3000/t/${FAKE_TOURNAMENT_ID}/match/${matchId(0)}`,
    );
  });

  it('has no QR code on a paper only tournament', async () => {
    seed();
    app.state.scoreEntryMode = 'PAPER_SHEET';

    await app.render(`${SHEETS_URL}?matchIds=${matchId(0)}`);

    expect(document.querySelector('svg.qr')).toBeNull();
    expect(app.queryAll('article.sheet')).toHaveLength(1);
  });

  it('prints the sheet of a match that is only ready, with the rows of its bracket', async () => {
    seed();
    started.bracket.setsToWin = 2;

    await app.render(`${SHEETS_URL}?matchIds=${matchId(1)}`);

    expect(app.queryAll('article.sheet tbody tr')).toHaveLength(3);
    expect(document.querySelector('article.sheet .table-number')).toBeNull();
  });

  it('prints the matches in progress when no match is requested', async () => {
    seed();

    await app.render(SHEETS_URL);

    expect(app.queryAll('article.sheet')).toHaveLength(1);
    expect(app.query('.table-title').textContent?.replace(/\s+/g, ' ').trim()).toBe('TABLE 4');
  });

  it('tells when a requested match cannot be found', async () => {
    seed();

    await app.render(`${SHEETS_URL}?matchIds=${matchId(0)},unknown-match`);

    expect(app.pageText()).toContain(
      "1 match demandé est introuvable : il n'est plus à appeler ni sur une table.",
    );
    expect(app.queryAll('article.sheet')).toHaveLength(1);
  });

  it('explains there is nothing to print and keeps the print button disabled', async () => {
    seed();

    await app.render(`${SHEETS_URL}?matchIds=unknown-match`);

    expect(app.pageText()).toContain('Aucune feuille à imprimer.');
    expect(
      app
        .queryAll<HTMLButtonElement>('button')
        .find((button) => button.textContent?.includes('Imprimer'))?.disabled,
    ).toBe(true);
  });

  it('offers to go back to the room', async () => {
    seed();

    await app.render(`${SHEETS_URL}?matchIds=${matchId(0)}`);

    const link = app
      .queryAll<HTMLAnchorElement>('a')
      .find((anchor) => anchor.textContent?.includes('Retour à la salle'));
    expect(link?.getAttribute('href')).toBe(ADMIN_URL);
  });

  it('opens the print dialog of the browser', async () => {
    seed();
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    await app.render(`${SHEETS_URL}?matchIds=${matchId(0)}`);

    await app.clickButton('Imprimer');

    expect(print).toHaveBeenCalledTimes(1);
  });

  it('shows a retryable error when the room cannot be loaded', async () => {
    seed();
    app.state.isOffline = true;
    expect(await app.render(`${SHEETS_URL}?matchIds=${matchId(0)}`)).toContain(
      'Impossible de charger les feuilles de match.',
    );

    app.state.isOffline = false;
    await app.clickButton('Réessayer');

    expect(app.queryAll('article.sheet')).toHaveLength(1);
  });
});
