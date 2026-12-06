import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { FAKE_TOURNAMENT_ID } from '../../core/api/fake-tournament-api.test-support';
import { RefereeSessionStore } from '../../core/auth/referee-session.store';
import { ADMIN_URL, useAdminRouteHarness } from '../../testing/admin-route-harness.test-support';

const BRACKET_ID = '0190a1b2-c3d4-7e5f-8a6b-000000000001';

describe('players and brackets routes', () => {
  const app = useAdminRouteHarness();

  it.each([
    `${ADMIN_URL}/joueurs`,
    `${ADMIN_URL}/tableaux`,
    `${ADMIN_URL}/tableaux/nouveau`,
    `${ADMIN_URL}/classements`,
    `${ADMIN_URL}/tableaux/${BRACKET_ID}`,
    `${ADMIN_URL}/tableaux/${BRACKET_ID}/modifier`,
  ])('asks a visitor without session to log in before %s', async (url) => {
    TestBed.inject(RefereeSessionStore).clear();

    await app.render(url);

    expect(app.currentUrl()).toBe(`/t/${FAKE_TOURNAMENT_ID}/admin/login`);
    expect(app.pageText()).not.toContain('Joueurs');
  });

  it.each([
    ['/joueurs', 'Joueurs – Tablo'],
    ['/tableaux', 'Tableaux – Tablo'],
    ['/tableaux/nouveau', 'Créer un tableau – Tablo'],
    ['/classements', 'Classements – Tablo'],
  ])('sets the title of %s', async (path, title) => {
    await app.render(`${ADMIN_URL}${path}`);

    expect(document.title).toBe(title);
  });

  it('keeps the players count in the menu on every admin page', async () => {
    app.state.roster.players.push({
      id: BRACKET_ID,
      firstName: 'Léa',
      lastName: 'Fontaine',
      rating: 0,
      globalStatus: 'PRESENT',
      bracketIds: [],
    });

    await app.render(`${ADMIN_URL}/reglages`);

    expect(app.query('.nav-count').textContent).toBe('1');
  });

  it('hides the count while the players cannot be loaded', async () => {
    app.state.isAdminTokenAccepted = true;
    app.state.isOffline = true;

    await app.render(`${ADMIN_URL}/reglages`);

    expect(document.querySelector('.nav-count')).toBeNull();
  });
});
