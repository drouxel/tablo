import { describe, expect, it } from 'vitest';
import {
  FAKE_MATCH_ID,
  FAKE_PLAYER_ONE_ID,
  FAKE_PLAYER_TWO_ID,
  FAKE_UNKNOWN_MATCH_ID,
  buildFakePublicMatch,
} from '../../core/public-match/fake-public-match-api.test-support';
import { FAKE_TOURNAMENT_ID } from '../../core/api/fake-tournament-api.test-support';
import { usePublicRouteHarness } from '../../testing/public-route-harness.test-support';

const MATCH_URL = `/t/${FAKE_TOURNAMENT_ID}/match/${FAKE_MATCH_ID}`;
const FINAL_SETS = [
  { player1Points: 11, player2Points: 7 },
  { player1Points: 9, player2Points: 11 },
  { player1Points: 11, player2Points: 8 },
  { player1Points: 11, player2Points: 6 },
];

describe('match page', () => {
  const app = usePublicRouteHarness();

  function seedMatch(overrides: Parameters<typeof buildFakePublicMatch>[0] = {}): void {
    app.matchState.matches = [buildFakePublicMatch(overrides)];
  }

  it('shows the entry form of a match in progress in the dark theme', async () => {
    seedMatch();

    const text = await app.render(MATCH_URL);

    expect(text).toContain('T02');
    expect(text).toContain('Tableau A · Demi-finale');
    expect(app.queryAll('form')).toHaveLength(1);
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(app.requests.map((request) => request.path)).toEqual([
      `/api/t/${FAKE_TOURNAMENT_ID}/matches/${FAKE_MATCH_ID}`,
    ]);
    expect(app.eventSource.url).toBe(`/api/t/${FAKE_TOURNAMENT_ID}/events/public`);
  });

  it.each(['EN_ATTENTE', 'PRET'] as const)(
    'explains that a %s match is not called yet and shows the players and the format',
    async (status) => {
      seedMatch({ status, tableNumber: null });

      const text = await app.render(MATCH_URL);

      expect(text).toContain("Ce match n'est pas encore appelé sur une table.");
      expect(text).toContain('Lucas Martin');
      expect(text).toContain('Théo Gauthier');
      expect(text).toContain('3 manches gagnantes · 11 points');
      expect(app.query('h1').textContent).toContain('Tableau A');
      expect(app.queryAll('form')).toHaveLength(0);
    },
  );

  it('tells the players that the referee enters the scores of a paper sheet tournament', async () => {
    seedMatch({ isScoreEntryEnabled: false });

    const text = await app.render(MATCH_URL);

    expect(text).toContain('Les scores sont saisis par le juge-arbitre.');
    expect(app.queryAll('form')).toHaveLength(0);
  });

  it('shows the submitted score waiting for the referee with its sets', async () => {
    seedMatch({ status: 'A_VALIDER', sets: FINAL_SETS });

    const text = await app.render(MATCH_URL);

    expect(text).toContain('Score transmis, en attente de validation');
    expect(text).toContain('3 – 1');
    expect(app.queryAll('.cell.is-won').map((cell) => cell.textContent)).toEqual([
      '11',
      '11',
      '11',
      '11',
    ]);
    expect(app.queryAll('input')).toHaveLength(0);
  });

  it('recaps a finished match with its winner, score and sets and no validation control', async () => {
    seedMatch({
      status: 'TERMINE',
      tableNumber: null,
      sets: FINAL_SETS,
      winnerId: FAKE_PLAYER_ONE_ID,
    });

    const text = await app.render(MATCH_URL);

    expect(text).toContain('Lucas Martin gagne');
    expect(text).toContain('3 – 1');
    expect(text).toContain('Terminé');
    const rows = app
      .queryAll('tbody tr')
      .map((row) => [...row.children].map((cell) => cell.textContent?.trim()));
    expect(rows).toEqual([
      ['Lucas Martin', '11', '9', '11', '11'],
      ['Théo Gauthier', '7', '11', '8', '6'],
    ]);
    expect(text).not.toContain('Contester');
    expect(text).not.toContain('Je valide');
    expect(
      app.queryAll('button').filter((button) => !button.getAttribute('aria-label')),
    ).toHaveLength(0);
  });

  it('shows a forfeit victory without a score table', async () => {
    seedMatch({ status: 'TERMINE', tableNumber: null, sets: null, winnerId: FAKE_PLAYER_TWO_ID });

    const text = await app.render(MATCH_URL);

    expect(text).toContain('Théo Gauthier gagne');
    expect(text).toContain('Victoire par forfait de Lucas Martin.');
    expect(app.queryAll('table')).toHaveLength(0);
  });

  it('follows the match in real time', async () => {
    seedMatch({ status: 'PRET', tableNumber: null });
    await app.render(MATCH_URL);

    seedMatch();
    await app.announceMatchChange(FAKE_MATCH_ID);

    expect(app.queryAll('form')).toHaveLength(1);
    expect(app.pageText()).toContain('T02');
  });

  it('shows a retryable error when the server is unreachable', async () => {
    seedMatch();
    app.tournamentState.isOffline = true;
    expect(await app.render(MATCH_URL)).toContain('Impossible de joindre le serveur. Réessayez.');

    app.tournamentState.isOffline = false;
    await app.clickButton('Réessayer');

    expect(app.queryAll('form')).toHaveLength(1);
  });

  it('shows the not-found page for an unknown match', async () => {
    expect(await app.render(`/t/${FAKE_TOURNAMENT_ID}/match/${FAKE_UNKNOWN_MATCH_ID}`)).toContain(
      'Page introuvable',
    );
  });

  it('shows the not-found page for an invalid match identifier', async () => {
    expect(await app.render(`/t/${FAKE_TOURNAMENT_ID}/match/not-an-id`)).toContain(
      'Page introuvable',
    );
  });
});
