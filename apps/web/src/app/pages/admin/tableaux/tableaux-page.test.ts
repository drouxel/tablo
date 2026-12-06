import { describe, expect, it } from 'vitest';
import { addFakeBracket, addFakePlayer } from '../../../core/api/fake-roster-api.test-support';
import { ADMIN_URL, useAdminRouteHarness } from '../../../testing/admin-route-harness.test-support';

const BRACKETS_URL = `${ADMIN_URL}/tableaux`;

describe('brackets page', () => {
  const app = useAdminRouteHarness();

  it('shows an empty state with a single primary action', async () => {
    const text = await app.render(BRACKETS_URL);

    expect(text).toContain('Aucun tableau');
    expect(document.querySelectorAll('.button-primary')).toHaveLength(1);
    expect(app.query('.button-primary').textContent).toContain('Créer un tableau');
    expect(app.query('nav a[aria-current="page"]').textContent).toContain('Tableaux');
  });

  it('shows one card per bracket with format, status, registrations and rules', async () => {
    const roster = app.state.roster;
    const bracket = addFakeBracket(roster, { name: 'Seniors M' });
    addFakeBracket(roster, {
      name: 'Dames',
      format: 'TABLEAU_DIRECT',
      poolPhase: null,
      status: 'ACTIF',
      setsToWin: 2,
      pointsPerSet: 15,
    });
    addFakePlayer(roster, { bracketIds: [bracket.id] });
    addFakePlayer(roster, { bracketIds: [bracket.id] });

    await app.render(BRACKETS_URL);

    const cards = app.queryAll('.grid > li').map((card) => card.textContent?.replace(/\s+/g, ' '));
    expect(cards).toHaveLength(2);
    expect(cards[0]).toContain('Seniors M');
    expect(cards[0]).toContain('Poules puis tableau');
    expect(cards[0]).toContain('Brouillon');
    expect(cards[0]).toContain('2 inscrits');
    expect(cards[0]).toContain('3 manches gagnantes · 11 points');
    expect(cards[0]).toContain('Poules de 4 · 2 qualifiés par poule');
    expect(cards[1]).toContain('Tableau direct');
    expect(cards[1]).toContain('Actif');
    expect(cards[1]).toContain('0 inscrit');
    expect(cards[1]).toContain('2 manches gagnantes · 15 points');
  });

  it('links each card to the bracket page', async () => {
    const bracket = addFakeBracket(app.state.roster, { name: 'Seniors M' });
    await app.render(BRACKETS_URL);

    await app.clickButton('Seniors M');

    expect(app.currentUrl()).toBe(`${BRACKETS_URL}/${bracket.id}`);
  });

  it('shows a retryable error when the brackets cannot be loaded', async () => {
    app.state.isOffline = true;
    expect(await app.render(BRACKETS_URL)).toContain('Impossible de joindre le serveur');

    app.state.isOffline = false;
    await app.clickButton('Réessayer');

    expect(app.pageText()).toContain('Aucun tableau');
  });
});
