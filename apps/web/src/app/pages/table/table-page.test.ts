import { afterEach, describe, expect, it, vi } from 'vitest';
import { FAKE_TOURNAMENT_ID } from '../../core/api/fake-tournament-api.test-support';
import {
  FAKE_MATCH_ID,
  buildFakePublicMatch,
} from '../../core/public-match/fake-public-match-api.test-support';
import { TABLE_URL, usePublicRouteHarness } from '../../testing/public-route-harness.test-support';

const VALID_SETS = [
  { player1Points: 11, player2Points: 8 },
  { player1Points: 9, player2Points: 11 },
  { player1Points: 12, player2Points: 10 },
  { player1Points: 11, player2Points: 6 },
];

describe('table page', () => {
  const app = usePublicRouteHarness();

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function seedMatch(overrides: Parameters<typeof buildFakePublicMatch>[0] = {}): void {
    app.matchState.matches = [buildFakePublicMatch(overrides)];
  }

  async function enterValidScore(): Promise<void> {
    await app.enterSet(1, '11', '8');
    await app.enterSet(2, '9', '11');
    await app.enterSet(3, '12', '10');
    await app.enterSet(4, '11', '6');
  }

  function sendButton(): HTMLButtonElement {
    return app.query<HTMLButtonElement>('.button-primary');
  }

  function postedRequests(): readonly unknown[] {
    return app.requests.filter((request) => request.method === 'POST');
  }

  describe('waiting for a match', () => {
    it('shows the big table label and waits', async () => {
      const text = await app.render(TABLE_URL);

      expect(text).toContain('T02');
      expect(text).toContain("En attente d'un match");
      expect(text).toContain('Open de Printemps');
      expect(app.query('.table-label').textContent).toContain('T02');
      expect(app.queryAll('form')).toHaveLength(0);
      expect(document.documentElement.dataset['theme']).toBe('dark');
    });

    it('announces the waiting state to screen readers', async () => {
      await app.render(TABLE_URL);

      expect(app.query('.visually-hidden[role="status"]').textContent).toContain(
        "Table 2 libre, en attente d'un match.",
      );
    });

    it('shows the entry form as soon as a match is assigned to the table', async () => {
      await app.render(TABLE_URL);

      seedMatch();
      await app.announceTableChange(2);

      expect(app.pageText()).toContain('Lucas Martin');
      expect(app.queryAll('form')).toHaveLength(1);
      expect(app.pageText()).not.toContain("En attente d'un match");
    });

    it('ignores the changes of other tables', async () => {
      await app.render(TABLE_URL);
      const requestCount = app.requests.length;

      await app.announceTableChange(3);

      expect(app.requests).toHaveLength(requestCount);
    });

    it('shows a retryable error when the match cannot be loaded', async () => {
      app.tournamentState.isOffline = true;
      expect(await app.render(TABLE_URL)).toContain('Impossible de joindre le serveur. Réessayez.');

      app.tournamentState.isOffline = false;
      await app.clickButton('Réessayer');

      expect(app.pageText()).toContain("En attente d'un match");
    });
  });

  describe('score entry', () => {
    it('shows the table, the bracket, the phase, the players and the format', async () => {
      seedMatch();

      const text = await app.render(TABLE_URL);

      expect(app.query('h1').textContent).toContain('T02');
      expect(text).toContain('Tableau A · Demi-finale');
      expect(text).toContain('Lucas Martin');
      expect(text).toContain('Théo Gauthier');
      expect(text).toContain('3 manches gagnantes · 11 points');
      expect(text).toContain('En cours');
      expect(app.query('.summary-score').textContent).toContain('0 – 0');
    });

    it('offers one touch-friendly row with labelled numeric fields and a single primary action', async () => {
      seedMatch();
      await app.render(TABLE_URL);

      const fields = app.queryAll<HTMLInputElement>('input.points');
      expect(fields).toHaveLength(2);
      expect(fields.map((field) => field.getAttribute('inputmode'))).toEqual([
        'numeric',
        'numeric',
      ]);
      expect(fields.map((field) => field.getAttribute('aria-label'))).toEqual([
        'Manche 1, points de Lucas Martin',
        'Manche 1, points de Théo Gauthier',
      ]);
      expect(app.queryAll('.button-primary')).toHaveLength(1);
      expect(sendButton().textContent).toContain('Envoyer le score au juge-arbitre');
      expect(sendButton().disabled).toBe(true);
      expect(app.pageText()).toContain('Effacer la dernière manche');
    });

    it('flags 11-10 on the third set and keeps sending disabled', async () => {
      seedMatch();
      await app.render(TABLE_URL);

      await app.enterSet(1, '11', '8');
      await app.enterSet(2, '9', '11');
      await app.enterSet(3, '11', '10');

      expect(app.query('#set-3-error').textContent).toContain("2 points d'écart requis");
      expect(app.query('#set-3-player1').getAttribute('aria-invalid')).toBe('true');
      expect(app.query('#set-3-player1').getAttribute('aria-describedby')).toBe('set-3-error');
      expect(app.queryAll('.set')).toHaveLength(3);
      expect(app.query('.summary-score').textContent).toContain('1 – 1');
      expect(sendButton().disabled).toBe(true);
    });

    it('adds the sets one at a time and enables sending once the match is decided', async () => {
      seedMatch();
      await app.render(TABLE_URL);
      expect(app.queryAll('.set')).toHaveLength(1);

      await app.enterSet(1, '11', '8');
      expect(app.queryAll('.set')).toHaveLength(2);
      await app.enterSet(2, '9', '11');
      await app.enterSet(3, '12', '10');
      expect(app.queryAll('.set')).toHaveLength(4);
      expect(sendButton().disabled).toBe(true);

      await app.enterSet(4, '11', '6');

      expect(app.queryAll('.set')).toHaveLength(4);
      expect(app.query('.summary-score').textContent).toContain('3 – 1');
      expect(sendButton().disabled).toBe(false);
    });

    it('keeps only digits in the fields', async () => {
      seedMatch();
      await app.render(TABLE_URL);

      await app.typeInto('#set-1-player1', '1a-1');

      expect(app.query<HTMLInputElement>('#set-1-player1').value).toBe('11');
    });

    it('hides the error of a set while its fields have the focus', async () => {
      seedMatch();
      await app.render(TABLE_URL);
      await app.enterSet(1, '11', '8');
      await app.enterSet(2, '9', '11');
      app.query<HTMLInputElement>('#set-3-player1').focus();
      await app.enterSet(3, '11', '10');
      expect(document.querySelector('#set-3-error')).toBeNull();

      app.query<HTMLInputElement>('#set-3-player1').blur();
      await app.settle();

      expect(app.query('#set-3-error').textContent).toContain("2 points d'écart requis");
    });

    it('erases the last set on demand', async () => {
      seedMatch();
      await app.render(TABLE_URL);
      await app.enterSet(1, '11', '8');
      await app.enterSet(2, '9', '11');

      await app.clickButton('Effacer la dernière manche');

      expect(app.queryAll('.set')).toHaveLength(2);
      expect(app.query('.summary-score').textContent).toContain('1 – 0');
      expect(app.query<HTMLInputElement>('#set-2-player1').value).toBe('');
    });
  });

  describe('sending the score', () => {
    it('sends the sets, vibrates and shows the confirmation that locks the entry', async () => {
      const vibrate = vi.fn();
      vi.stubGlobal('navigator', { ...navigator, vibrate });
      seedMatch();
      await app.render(TABLE_URL);
      await enterValidScore();

      await app.clickButton('Envoyer le score au juge-arbitre');

      expect(app.requests.at(-1)?.path).toBe(
        `/api/t/${FAKE_TOURNAMENT_ID}/matches/${FAKE_MATCH_ID}/submit-score`,
      );
      expect(app.requests.at(-1)?.body).toEqual({ sets: VALID_SETS });
      expect(vibrate).toHaveBeenCalledWith(30);
      expect(app.pageText()).toContain('Score transmis, en attente de validation');
      expect(app.pageText()).toContain('3 – 1');
      expect(app.pageText()).toContain('À valider');
      expect(app.queryAll('form')).toHaveLength(0);
      expect(app.queryAll('input')).toHaveLength(0);
      expect(app.query('.visually-hidden[role="status"]').textContent).toContain(
        'Score transmis, en attente de validation.',
      );
    });

    it('does not send a second time', async () => {
      seedMatch();
      await app.render(TABLE_URL);
      await enterValidScore();
      await app.submitForm();

      expect(postedRequests()).toHaveLength(1);
      expect(app.queryAll('form')).toHaveLength(0);
    });

    it('does not send an invalid score even when the form is submitted', async () => {
      seedMatch();
      await app.render(TABLE_URL);
      await app.enterSet(1, '11', '10');

      await app.submitForm();

      expect(postedRequests()).toHaveLength(0);
    });

    it('goes back to waiting when the referee validates and frees the table', async () => {
      seedMatch();
      await app.render(TABLE_URL);
      await enterValidScore();
      await app.submitForm();

      app.matchState.matches = [];
      await app.announceTableChange(2);

      expect(app.pageText()).toContain("En attente d'un match");
      expect(app.pageText()).not.toContain('Score transmis');
    });

    it('goes back to an empty form when the referee rejects the score', async () => {
      seedMatch();
      await app.render(TABLE_URL);
      await enterValidScore();
      await app.submitForm();

      seedMatch({ status: 'EN_COURS', sets: null });
      await app.announceMatchChange(FAKE_MATCH_ID);

      expect(app.queryAll('form')).toHaveLength(1);
      expect(app.query<HTMLInputElement>('#set-1-player1').value).toBe('');
      expect(app.queryAll('.set')).toHaveLength(1);
      expect(sendButton().disabled).toBe(true);
    });

    it('shows the violations refused by the server and focuses the first invalid field', async () => {
      seedMatch();
      await app.render(TABLE_URL);
      await enterValidScore();
      app.matchState.forcedSubmitFailure = {
        status: 400,
        body: {
          error: 'INVALID_MATCH_SCORE',
          violations: ['INVALID_SET:2:TWO_POINT_LEAD_REQUIRED'],
        },
      };

      await app.submitForm();

      expect(app.pageText()).toContain('Le score est refusé. Corrigez les manches signalées.');
      expect(app.query('#set-2-error').textContent).toContain("2 points d'écart requis");
      expect(document.activeElement?.id).toBe('set-2-player1');
      expect(app.queryAll('form')).toHaveLength(1);
    });

    it('clears the server errors as soon as a field changes', async () => {
      seedMatch();
      await app.render(TABLE_URL);
      await enterValidScore();
      app.matchState.forcedSubmitFailure = {
        status: 400,
        body: {
          error: 'INVALID_MATCH_SCORE',
          violations: ['INVALID_SET:2:TWO_POINT_LEAD_REQUIRED'],
        },
      };
      await app.submitForm();

      await app.typeInto('#set-2-player1', '8');

      expect(document.querySelector('#set-2-error')).toBeNull();
    });

    it('explains that the QR code entry is disabled and focuses the message', async () => {
      seedMatch();
      await app.render(TABLE_URL);
      await enterValidScore();
      app.matchState.forcedSubmitFailure = { status: 403, body: { error: 'SCORE_ENTRY_DISABLED' } };

      await app.submitForm();

      expect(app.pageText()).toContain(
        'La saisie par QR code est désactivée. Donnez la feuille au juge-arbitre.',
      );
      expect(document.activeElement?.classList.contains('failure')).toBe(true);
    });

    it('shows the real state when the match was already submitted elsewhere', async () => {
      seedMatch();
      await app.render(TABLE_URL);
      await enterValidScore();
      seedMatch({ status: 'A_VALIDER', sets: VALID_SETS });

      await app.submitForm();

      expect(app.pageText()).toContain('Score transmis, en attente de validation');
      expect(app.queryAll('form')).toHaveLength(0);
    });

    it.each([
      [{ status: 429, body: { error: 'TOO_MANY_REQUESTS' } }, 'Trop de tentatives.'],
      [{ status: 0 }, 'Impossible de joindre le serveur. Réessayez.'],
    ])('keeps the score and explains %o', async (response, message) => {
      seedMatch();
      await app.render(TABLE_URL);
      await enterValidScore();
      app.matchState.forcedSubmitFailure = response;

      await app.submitForm();

      expect(app.pageText()).toContain(message);
      expect(app.query<HTMLInputElement>('#set-4-player1').value).toBe('11');
      expect(sendButton().disabled).toBe(false);
    });
  });

  describe('score entry disabled for the tournament', () => {
    it('tells the players that the referee enters the scores and offers no form', async () => {
      seedMatch({ isScoreEntryEnabled: false });

      const text = await app.render(TABLE_URL);

      expect(text).toContain('Les scores sont saisis par le juge-arbitre.');
      expect(text).toContain('Lucas Martin');
      expect(app.queryAll('form')).toHaveLength(0);
      expect(app.queryAll('input')).toHaveLength(0);
    });
  });

  describe('connection', () => {
    it('shows a banner while the connection is lost and reloads when it is back', async () => {
      await app.render(TABLE_URL);
      app.eventSource.open();
      await app.settle();
      expect(app.pageText()).not.toContain('Connexion perdue');

      app.eventSource.failAndKeepRetrying();
      await app.settle();
      expect(app.pageText()).toContain('Connexion perdue.');
      expect(app.query('app-alert [role="status"]').textContent).toContain('Reconnexion en cours');

      seedMatch();
      app.eventSource.open();
      await app.settle();

      expect(app.pageText()).not.toContain('Connexion perdue');
      expect(app.pageText()).toContain('Lucas Martin');
    });
  });
});
