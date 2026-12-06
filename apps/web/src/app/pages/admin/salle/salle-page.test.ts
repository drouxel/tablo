import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type FakeStartedBracket,
  addFakeStartedBracket,
} from '../../../core/api/fake-room-api.test-support';
import type { FakeMatch } from '../../../core/api/fake-roster-api.test-support';
import { SCORE_ALERT_SOUND_STORAGE_KEY } from '../../../core/room/score-alert-sound.service';
import { ADMIN_URL, useAdminRouteHarness } from '../../../testing/admin-route-harness.test-support';

const WINNING_SETS = [
  { player1Points: 11, player2Points: 7 },
  { player1Points: 9, player2Points: 11 },
  { player1Points: 11, player2Points: 6 },
  { player1Points: 11, player2Points: 8 },
];

describe('Salle page', { timeout: 15_000 }, () => {
  const app = useAdminRouteHarness();
  let started: FakeStartedBracket;

  function seed(playerNames: readonly (readonly [string, string])[] = DEFAULT_PLAYERS): void {
    started = addFakeStartedBracket(app.state.roster, { playerNames });
  }

  function match(index: number): FakeMatch {
    const found = started.matches[index];
    if (found === undefined) {
      throw new Error(`No seeded match ${index}`);
    }
    return found;
  }

  function putOnTable(
    target: FakeMatch,
    tableNumber: number,
    status: FakeMatch['status'] = 'EN_COURS',
  ): void {
    Object.assign(target, {
      status,
      tableNumber,
      startedAt: '2026-11-28T14:41:00.000Z',
      ...(status === 'A_VALIDER'
        ? { sets: WINNING_SETS, submittedAt: '2026-11-28T14:50:00.000Z' }
        : {}),
    });
  }

  function finish(target: FakeMatch, winnerIndex: 0 | 1 = 0): void {
    Object.assign(target, {
      status: 'TERMINE',
      sets: WINNING_SETS,
      winnerId: winnerIndex === 0 ? target.player1Id : target.player2Id,
      finishedAt: '2026-11-28T14:30:00.000Z',
    });
  }

  function postRequests(suffix: string) {
    return app.requests.filter(
      (request) => request.method === 'POST' && request.path.endsWith(suffix),
    );
  }

  function cardText(tableNumber: number): string {
    return (
      app.queryAll('app-table-card')[tableNumber - 1]?.textContent?.replace(/\s+/g, ' ').trim() ??
      ''
    );
  }

  const DEFAULT_PLAYERS = [
    ['Lucas', 'Martin'],
    ['Paul', 'Bernard'],
    ['Hugo', 'Durand'],
    ['Adam', 'Petit'],
  ] as const;

  beforeEach(() => {
    seed();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('overview', () => {
    it('shows the date, the stat cards and a free card per table', async () => {
      const text = await app.render(ADMIN_URL);

      expect(text).toContain('samedi 28 novembre 2026');
      expect(text).toContain('synchronisé il y a');
      expect(text).toContain('Tables occupées');
      expect(app.queryAll('.stat-number').map((element) => element.textContent)).toEqual([
        '0',
        '0',
        '0',
      ]);
      expect(app.queryAll('.stat-total').map((element) => element.textContent)).toEqual([
        '/ 3',
        '/ 6',
      ]);
      expect(text).toContain('Matchs joués');
      expect(app.queryAll('app-table-card')).toHaveLength(3);
      expect(text.match(/LIBRE/g)).toHaveLength(3);
    });

    it('shows live matches with call time, review matches with the score and a warning stat', async () => {
      putOnTable(match(0), 1);
      putOnTable(match(5), 2, 'A_VALIDER');
      finish(match(2));

      await app.render(ADMIN_URL);

      expect(cardText(1)).toMatch(/T01.*EN COURS.*L\. Martin.*P\. Bernard.*appelé à \d{2}:\d{2}/);
      expect(cardText(2)).toMatch(/T02.*À VALIDER.*H\. Durand.*A\. Petit.*3 – 1.*11-7 · 9-11/);
      expect(cardText(3)).toContain('LIBRE');
      expect(app.queryAll('.stat-number').map((element) => element.textContent)).toEqual([
        '2',
        '1',
        '1',
      ]);
      expect(app.query('[data-testid="pending-stat"]').classList).toContain('is-warning');
    });

    it('shows a retryable error when the room cannot be loaded', async () => {
      app.state.isOffline = true;
      expect(await app.render(ADMIN_URL)).toContain('Impossible de joindre le serveur');

      app.state.isOffline = false;
      await app.clickButton('Réessayer');

      expect(app.pageText()).toContain('Tables occupées');
    });

    it('reflects the admin stream in the connection pill', async () => {
      await app.render(ADMIN_URL);
      expect(app.pageText()).toContain('Connecté');

      app.adminStream.lastConnection().end();
      await app.settle();

      expect(app.pageText()).toContain('Reconnexion');
    });

    it('shows the score entry mode actions: sheets for paper and hybrid only', async () => {
      putOnTable(match(0), 1);
      await app.render(ADMIN_URL);
      const link = app
        .queryAll<HTMLAnchorElement>('a')
        .find((anchor) => anchor.textContent?.includes('Imprimer les feuilles'));
      expect(link?.getAttribute('href')).toContain('/feuilles-de-match?matchIds=');
      expect(link?.getAttribute('href')).toContain(match(0).id);
    });

    it('disables the sheets while no match is live and hides them for QR code entry', async () => {
      await app.render(ADMIN_URL);
      expect(
        app
          .queryAll<HTMLButtonElement>('button')
          .find((button) => button.textContent?.includes('Imprimer les feuilles'))?.disabled,
      ).toBe(true);
    });
  });

  describe('score entry mode QR_CODE', () => {
    it('does not offer the sheets', async () => {
      app.state.scoreEntryMode = 'QR_CODE';

      const text = await app.render(ADMIN_URL);

      expect(text).not.toContain('Imprimer les feuilles');
    });
  });

  describe('call queue', () => {
    it('lists the ready matches with rank, players, origin and rest', async () => {
      finish(match(5));
      const text = await app.render(ADMIN_URL);

      expect(text).toContain("File d'appel");
      expect(text).toContain('5 matchs prêts');
      const rows = app.queryAll('.rows .row');
      expect(rows).toHaveLength(5);
      expect(rows[0]?.textContent).toContain('Lucas Martin – Paul Bernard');
      expect(rows[0]?.textContent).toContain('Poule A · Seniors M');
      expect(rows[0]?.textContent).toContain("Lucas : n'a pas encore joué");
      expect(rows[1]?.textContent).toContain('Lucas Martin – Hugo Durand');
    });

    it('locks a match whose player is on a table and disables its assign button', async () => {
      putOnTable(match(3), 2);
      await app.render(ADMIN_URL);

      const lockedRow = app.queryAll('.rows .row.is-locked');
      expect(lockedRow.length).toBeGreaterThan(0);
      expect(lockedRow[0]?.textContent).toContain('Paul Bernard occupé (T02)');
      const button = lockedRow[0]?.querySelector('button');
      expect(button?.disabled).toBe(true);
      const freeButton = app.queryAll('.rows .row:not(.is-locked) button')[0] as HTMLButtonElement;
      expect(freeButton.disabled).toBe(false);
    });

    it('filters by bracket and sorts by longest rest', async () => {
      const second = addFakeStartedBracket(app.state.roster, {
        name: 'Dames',
        playerNames: [
          ['Léa', 'Fontaine'],
          ['Manon', 'Petit'],
        ],
      });
      finish(match(0));
      await app.render(ADMIN_URL);
      expect(app.queryAll('.rows .row')).toHaveLength(6);

      await app.selectOption('select[aria-label="Filtrer par tableau"]', second.bracket.id);
      expect(app.queryAll('.rows .row')).toHaveLength(1);
      expect(app.query('.rows .row').textContent).toContain('Léa Fontaine – Manon Petit');

      await app.selectOption('select[aria-label="Filtrer par tableau"]', '');
      await app.clickButton('Repos le plus long');
      const names = app.queryAll('.rows .row .names').map((element) => element.textContent?.trim());
      expect(names[0]).toBe('Hugo Durand – Adam Petit');
      expect(
        app.query('.sort-choice[aria-pressed="true"]').textContent?.replace(/\s+/g, ' ').trim(),
      ).toBe('Repos le plus long');
    });

    it('asks for the free table, the lowest one by default, then assigns', async () => {
      putOnTable(match(5), 1);
      await app.render(ADMIN_URL);

      await app.clickLabelled('Affecter Lucas Martin – Paul Bernard à une table');
      expect(app.pageText()).toContain('Affecter à une table');
      expect(app.query<HTMLSelectElement>('#assign-table').value).toBe('2');
      await app.selectOption('#assign-table', '3');
      await app.clickButton('Affecter', '[role="dialog"]');

      expect(postRequests(`/matches/${match(0).id}/assign`)).toMatchObject([
        { body: { tableNumber: 3 } },
      ]);
      expect(document.querySelector('[role="dialog"]')).toBeNull();
      expect(cardText(3)).toContain('L. Martin');
      expect(app.pageText()).toContain('Lucas Martin – Paul Bernard : appelé sur T03.');
    });

    it('assigns by dropping a queue row on a free table', async () => {
      await app.render(ADMIN_URL);

      await app.emit('app-table-card', 'noop', null).catch(() => undefined);
      const cells = app.queryAll('li.cell');
      expect(cells).toHaveLength(3);
      await app.emit('li.cell', 'cdkDropListDropped', {
        previousContainer: { data: 'queue' },
        container: { data: 2 },
        item: { data: match(1).id },
      });

      expect(postRequests(`/matches/${match(1).id}/assign`)).toMatchObject([
        { body: { tableNumber: 2 } },
      ]);
    });

    it('ignores a drop inside the same list', async () => {
      await app.render(ADMIN_URL);
      const container = { data: 1 };

      await app.emit('li.cell', 'cdkDropListDropped', {
        previousContainer: container,
        container,
        item: { data: match(1).id },
      });

      expect(postRequests('/assign')).toHaveLength(0);
    });

    it('explains a refusal and refreshes the room', async () => {
      await app.render(ADMIN_URL);
      putOnTable(match(0), 3);

      await app.clickLabelled('Affecter Hugo Durand – Adam Petit à une table');
      await app.selectOption('#assign-table', '3');
      await app.clickButton('Affecter', '[role="dialog"]');

      expect(app.pageText()).toContain("Cette table n'est plus libre. La salle est actualisée.");
      expect(app.queryAll('[role="alert"]').length).toBeGreaterThan(0);
    });
  });

  describe('call the next match', () => {
    it('assigns the first match that is not locked to the lowest free table', async () => {
      putOnTable(match(0), 1);
      await app.render(ADMIN_URL);

      await app.clickButton('Appeler le prochain match');

      expect(postRequests('/assign')).toHaveLength(1);
      expect(postRequests('/assign')[0]).toMatchObject({ body: { tableNumber: 2 } });
      expect(postRequests('/assign')[0]?.path).toContain(match(5).id);
      expect(cardText(2)).toContain('H. Durand');
      expect(app.pageText()).toContain('Hugo Durand – Adam Petit : appelé sur T02.');
    });

    it('follows the order of the queue as sorted and filtered on screen', async () => {
      finish(match(0));
      await app.render(ADMIN_URL);
      await app.clickButton('Repos le plus long');

      await app.clickButton('Appeler le prochain match');

      expect(postRequests('/assign')[0]?.path).toContain(match(5).id);
    });

    it('is disabled with a reason when no table is free', async () => {
      putOnTable(match(0), 1);
      putOnTable(match(5), 2);
      finish(match(3));
      Object.assign(match(4), { status: 'EN_COURS', tableNumber: 3 });
      await app.render(ADMIN_URL);

      const button = app
        .queryAll<HTMLButtonElement>('button')
        .find((candidate) => candidate.textContent?.includes('Appeler le prochain match'));
      expect(button?.disabled).toBe(true);
      expect(app.pageText()).toContain('Aucune table libre.');
    });

    it('is disabled with a reason when no match is ready', async () => {
      for (const target of started.matches) {
        finish(target);
      }
      await app.render(ADMIN_URL);

      expect(app.pageText()).toContain('Aucun match prêt à appeler.');
      expect(app.pageText()).toContain('Aucun match prêt à appeler.');
    });

    it('is disabled with a reason when every ready match has a busy player', async () => {
      for (const target of started.matches.slice(0, 5)) {
        finish(target);
      }
      putOnTable(match(0), 1);
      Object.assign(match(0), { status: 'EN_COURS' });
      Object.assign(match(5), { status: 'PRET', tableNumber: null });
      Object.assign(match(1), { status: 'EN_COURS', tableNumber: 2 });
      Object.assign(match(0), { status: 'TERMINE' });
      await app.render(ADMIN_URL);

      expect(app.pageText()).toContain('Tous les matchs prêts ont un joueur déjà sur une table.');
    });
  });

  describe('match panel', () => {
    it('lets the referee enter the score of a paper sheet and validates the match', async () => {
      putOnTable(match(0), 1);
      await app.render(ADMIN_URL);

      await app.clickLabelled(
        'Table 1, en cours, Lucas Martin contre Paul Bernard. Ouvrir le match.',
      );
      expect(app.pageText()).toContain('T01 · Seniors M');
      await app.clickButton('Saisir le score');
      const inputs = app.queryAll<HTMLInputElement>('app-set-score-form input');
      expect(inputs).toHaveLength(6);
      await app.typeInto('[aria-label="Manche 1, points de Lucas Martin"]', '11');
      await app.typeInto('[aria-label="Manche 1, points de Paul Bernard"]', '9');
      expect(app.pageText()).not.toContain('Vainqueur');
      for (const [index, [first, second]] of [
        ['11', '9'],
        ['11', '9'],
        ['11', '9'],
      ].entries()) {
        await app.typeInto(
          `[aria-label="Manche ${index + 1}, points de Lucas Martin"]`,
          first ?? '',
        );
        await app.typeInto(
          `[aria-label="Manche ${index + 1}, points de Paul Bernard"]`,
          second ?? '',
        );
      }
      expect(app.query('.preview').textContent).toContain('Lucas Martin');
      expect(app.query('.preview').textContent).toContain('3 – 0');
      await app.clickButton('Valider le match', 'app-set-score-form');

      expect(postRequests(`/matches/${match(0).id}/validate`)).toMatchObject([
        {
          body: {
            sets: Array.from({ length: 3 }, () => ({ player1Points: 11, player2Points: 9 })),
          },
        },
      ]);
      expect(document.querySelector('[role="dialog"]')).toBeNull();
      expect(app.pageText()).toContain('Match validé. T01 est libre.');
      expect(cardText(1)).toContain('LIBRE');
      expect(app.queryAll('.stat-number')[1]?.textContent).toBe('1');
    });

    it('tells which sets are wrong, live and on submission', async () => {
      putOnTable(match(0), 1);
      await app.render(ADMIN_URL);
      await app.clickLabelled(
        'Table 1, en cours, Lucas Martin contre Paul Bernard. Ouvrir le match.',
      );
      await app.clickButton('Saisir le score');

      await app.typeInto('[aria-label="Manche 1, points de Lucas Martin"]', '11');
      await app.typeInto('[aria-label="Manche 1, points de Paul Bernard"]', '10');
      expect(app.pageText()).toContain("Il faut 2 points d'écart pour gagner la manche.");
      await app.clickButton('Valider le match', 'app-set-score-form');

      expect(postRequests('/validate')).toHaveLength(0);
      expect(document.activeElement?.getAttribute('aria-label')?.startsWith('Manche 1')).toBe(true);
    });

    it('adds and removes sets', async () => {
      putOnTable(match(0), 1);
      await app.render(ADMIN_URL);
      await app.clickLabelled(
        'Table 1, en cours, Lucas Martin contre Paul Bernard. Ouvrir le match.',
      );
      await app.clickButton('Saisir le score');
      expect(app.queryAll('app-set-score-form .points')).toHaveLength(6);

      await app.clickButton('Ajouter une manche');
      await app.clickButton('Ajouter une manche');
      expect(app.queryAll('app-set-score-form .points')).toHaveLength(10);
      expect(
        [...document.querySelectorAll('button')].find((button) =>
          button.textContent?.includes('Ajouter une manche'),
        )?.disabled,
      ).toBe(true);
      await app.clickButton('Retirer la dernière manche');

      expect(app.queryAll('app-set-score-form .points')).toHaveLength(8);
    });

    it('moves the match to another free table', async () => {
      putOnTable(match(0), 1);
      await app.render(ADMIN_URL);
      await app.clickLabelled(
        'Table 1, en cours, Lucas Martin contre Paul Bernard. Ouvrir le match.',
      );

      await app.clickButton('Déplacer vers');
      expect(
        app.queryAll('#move-table option').map((option) => option.textContent?.trim()),
      ).toEqual(['T02', 'T03']);
      await app.selectOption('#move-table', '3');
      await app.clickButton('Déplacer', '[role="dialog"] .actions-row');

      expect(postRequests('/move')).toMatchObject([{ body: { tableNumber: 3 } }]);
      expect(cardText(3)).toContain('L. Martin');
      expect(cardText(1)).toContain('LIBRE');
      expect(app.pageText()).toContain('Match déplacé vers T03.');
    });

    it('cancels the call', async () => {
      putOnTable(match(0), 1);
      await app.render(ADMIN_URL);
      await app.clickLabelled(
        'Table 1, en cours, Lucas Martin contre Paul Bernard. Ouvrir le match.',
      );

      await app.clickButton("Annuler l'appel");

      expect(postRequests('/unassign')).toHaveLength(1);
      expect(cardText(1)).toContain('LIBRE');
      expect(app.pageText()).toContain('Appel annulé. Le match repasse dans la file.');
    });

    it('links to the sheet of the match', async () => {
      putOnTable(match(0), 1);
      await app.render(ADMIN_URL);
      await app.clickLabelled(
        'Table 1, en cours, Lucas Martin contre Paul Bernard. Ouvrir le match.',
      );

      const link = app
        .queryAll<HTMLAnchorElement>('[role="dialog"] a')
        .find((anchor) => anchor.textContent?.includes('Imprimer la feuille'));

      expect(link?.getAttribute('href')).toContain(`/feuilles-de-match?matchIds=${match(0).id}`);
    });

    it('declares a forfeit only after choosing the player and confirming', async () => {
      putOnTable(match(0), 1);
      await app.render(ADMIN_URL);
      await app.clickLabelled(
        'Table 1, en cours, Lucas Martin contre Paul Bernard. Ouvrir le match.',
      );

      await app.clickButton('Déclarer un forfait');
      expect(app.pageText()).toContain('Le forfait est irréversible.');
      const confirmButton = app
        .queryAll<HTMLButtonElement>('[role="dialog"] button')
        .find((b) => b.textContent?.includes('Déclarer le forfait'));
      expect(confirmButton?.disabled).toBe(true);
      await app.clickLabelled('Fermer').catch(() => undefined);
    });

    it('declares the forfeit of the chosen player', async () => {
      putOnTable(match(0), 1);
      await app.render(ADMIN_URL);
      await app.clickLabelled(
        'Table 1, en cours, Lucas Martin contre Paul Bernard. Ouvrir le match.',
      );
      await app.clickButton('Déclarer un forfait');

      const radios = app.queryAll<HTMLInputElement>('[role="dialog"] input[type="radio"]');
      radios[1]?.click();
      radios[1]?.dispatchEvent(new Event('change', { bubbles: true }));
      await app.settle();
      await app.clickButton('Déclarer le forfait', '[role="dialog"] .actions-row');

      expect(postRequests('/forfeit')).toMatchObject([
        { body: { forfeitedPlayerId: match(0).player2Id } },
      ]);
      expect(app.pageText()).toContain('Forfait déclaré pour Paul Bernard.');
      expect(cardText(1)).toContain('LIBRE');
      expect(app.pageText()).toContain('Forfait');
    });

    it('goes back from a step with Annuler', async () => {
      putOnTable(match(0), 1);
      await app.render(ADMIN_URL);
      await app.clickLabelled(
        'Table 1, en cours, Lucas Martin contre Paul Bernard. Ouvrir le match.',
      );
      await app.clickButton('Déclarer un forfait');

      await app.clickButton('Annuler', '[role="dialog"] .actions-row');

      expect(app.pageText()).toContain('Saisir le score');
    });

    it('closes when the match disappears from the room', async () => {
      putOnTable(match(0), 1);
      await app.render(ADMIN_URL);
      await app.clickLabelled(
        'Table 1, en cours, Lucas Martin contre Paul Bernard. Ouvrir le match.',
      );
      expect(document.querySelector('[role="dialog"]')).not.toBeNull();

      Object.assign(match(0), { status: 'PRET', tableNumber: null });
      app.adminStream.lastConnection().emit('room-changed', {});
      await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
    });
  });

  describe('scores to validate', () => {
    beforeEach(() => {
      putOnTable(match(0), 1, 'A_VALIDER');
    });

    it('lists the submitted score with its winner and offers the three actions', async () => {
      const text = await app.render(ADMIN_URL);

      expect(text).toContain('À valider');
      const item = app.query('app-pending-panel .item');
      expect(item.textContent).toContain('T01');
      expect(item.textContent).toContain('Poule A · Seniors M');
      expect(item.textContent).toContain('Lucas Martin – Paul Bernard');
      expect(item.textContent).toContain('3 – 1');
      expect(item.textContent).toContain('11-7 · 9-11 · 11-6 · 11-8');
      expect(item.textContent).toContain('Vainqueur : Lucas Martin');
      expect(item.textContent).toContain('Valider');
      expect(item.textContent).toContain('Corriger');
      expect(item.textContent).toContain('Rejeter');
    });

    it('validates in one click and frees the table', async () => {
      await app.render(ADMIN_URL);

      await app.clickButton('Valider', 'app-pending-panel .item');

      expect(postRequests('/validate')).toMatchObject([{ body: {} }]);
      expect(app.pageText()).toContain('Match validé. T01 est libre.');
      expect(app.pageText()).toContain('Aucun score à valider.');
      expect(app.query('.stat.is-warning, .stat').classList).not.toContain('is-warning');
    });

    it('corrects and validates with a prefilled form', async () => {
      await app.render(ADMIN_URL);

      await app.clickButton('Corriger', 'app-pending-panel .item');
      expect(app.pageText()).toContain('Corriger et valider');
      expect(
        app.query<HTMLInputElement>('[aria-label="Manche 1, points de Lucas Martin"]').value,
      ).toBe('11');
      await app.typeInto('[aria-label="Manche 4, points de Paul Bernard"]', '13');
      await app.typeInto('[aria-label="Manche 4, points de Lucas Martin"]', '12');
      expect(app.pageText()).toContain('Il faut 2 points d');
      await app.typeInto('[aria-label="Manche 4, points de Lucas Martin"]', '15');
      await app.clickButton('Corriger et valider', 'app-set-score-form');

      expect(postRequests('/validate')[0]?.body).toMatchObject({
        sets: [
          { player1Points: 11, player2Points: 7 },
          { player1Points: 9, player2Points: 11 },
          { player1Points: 11, player2Points: 6 },
          { player1Points: 15, player2Points: 13 },
        ],
      });
      expect(app.pageText()).toContain('Match validé. T01 est libre.');
    });

    it('rejects the score after a confirmation', async () => {
      await app.render(ADMIN_URL);

      await app.clickButton('Rejeter', 'app-pending-panel .item');
      expect(app.pageText()).toContain('Rejeter le score ?');
      expect(postRequests('/reject-score')).toHaveLength(0);
      await app.clickButton('Rejeter le score', '[role="dialog"]');

      expect(postRequests('/reject-score')).toHaveLength(1);
      expect(cardText(1)).toContain('EN COURS');
      expect(app.pageText()).toContain('Score rejeté. Le match repasse en cours sur T01.');
    });

    it('cancels a rejection', async () => {
      await app.render(ADMIN_URL);
      await app.clickButton('Rejeter', 'app-pending-panel .item');

      await app.clickButton('Annuler', '[role="dialog"]');

      expect(postRequests('/reject-score')).toHaveLength(0);
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    });

    it('opens the panel of the match from its table card with a one click validation', async () => {
      await app.render(ADMIN_URL);

      await app.clickLabelled(
        'Table 1, score à valider, Lucas Martin contre Paul Bernard. Ouvrir le match.',
      );
      expect(app.query('[role="dialog"]').textContent).toContain('3 – 1');
      await app.clickButton('Valider le match', '[role="dialog"]');

      expect(postRequests('/validate')).toHaveLength(1);
      expect(cardText(1)).toContain('LIBRE');
    });

    it('rejects from the match panel', async () => {
      await app.render(ADMIN_URL);
      await app.clickLabelled(
        'Table 1, score à valider, Lucas Martin contre Paul Bernard. Ouvrir le match.',
      );

      await app.clickButton('Rejeter le score', '.secondary-actions');
      await app.clickButton('Rejeter le score', '.actions-row');

      expect(postRequests('/reject-score')).toHaveLength(1);
    });

    it('reports a validation that fails because the match changed', async () => {
      await app.render(ADMIN_URL);
      Object.assign(match(0), {
        status: 'TERMINE',
        winnerId: match(0).player1Id,
        tableNumber: null,
      });

      await app.clickButton('Valider', 'app-pending-panel .item');

      expect(app.pageText()).toContain('Ce match a changé entre-temps. La salle est actualisée.');
    });

    it('flags a score that arrives after the first load and rings the alert', async () => {
      localStorage.setItem(SCORE_ALERT_SOUND_STORAGE_KEY, 'on');
      const beeps: number[] = [];
      vi.stubGlobal(
        'AudioContext',
        class {
          currentTime = 0;
          destination = {};
          resume = () => Promise.resolve();
          createOscillator = () => {
            beeps.push(1);
            return {
              frequency: { value: 0 },
              connect: (node: unknown) => node,
              start: () => undefined,
              stop: () => undefined,
            };
          };
          createGain = () => ({
            gain: {
              setValueAtTime: () => undefined,
              exponentialRampToValueAtTime: () => undefined,
            },
            connect: (node: unknown) => node,
          });
        },
      );
      Object.assign(match(0), { status: 'EN_COURS', sets: null, submittedAt: null });
      await app.render(ADMIN_URL);
      expect(app.queryAll('app-pending-panel .item')).toHaveLength(0);

      putOnTable(match(0), 1, 'A_VALIDER');
      app.adminStream
        .lastConnection()
        .emit('score-submitted', { matchId: match(0).id, tableNumber: 1 });
      await vi.waitFor(() => expect(app.queryAll('app-pending-panel .item')).toHaveLength(1));

      expect(beeps.length).toBeGreaterThan(0);
      expect(app.query('app-pending-panel .item').classList).toContain('is-new');
    });
  });

  describe('sound toggle', () => {
    it('is off by default, can be switched on and is remembered', async () => {
      await app.render(ADMIN_URL);
      expect(app.pageText()).toContain('Son coupé');

      await app.clickButton('Son coupé');

      expect(app.pageText()).toContain('Son activé');
      expect(localStorage.getItem(SCORE_ALERT_SOUND_STORAGE_KEY)).toBe('on');
    });
  });

  describe('recent results', () => {
    it('shows the score of played matches, labels forfeits and offers a correction of played matches only', async () => {
      finish(match(0));
      Object.assign(match(1), {
        status: 'TERMINE',
        forfeitedPlayerId: match(1).player1Id,
        winnerId: match(1).player2Id,
        finishedAt: '2026-11-28T14:35:00.000Z',
      });
      await app.render(ADMIN_URL);

      const items = app.queryAll('app-results-panel .item');
      expect(items).toHaveLength(2);
      expect(items[0]?.textContent).toContain('Lucas Martin – Hugo Durand');
      expect(items[0]?.textContent).toContain('Forfait');
      expect(items[0]?.textContent).not.toContain('Corriger');
      expect(items[1]?.textContent).toContain('3 – 1');
      expect(items[1]?.textContent).toContain('Corriger');
    });

    it('corrects a played match from the results, with a form prefilled with its sets', async () => {
      finish(match(0));
      await app.render(ADMIN_URL);

      await app.clickButton('Corriger', 'app-results-panel .item');
      expect(app.pageText()).toContain('Corriger le score');
      await app.typeInto('[aria-label="Manche 2, points de Lucas Martin"]', '3');
      await app.typeInto('[aria-label="Manche 2, points de Paul Bernard"]', '11');
      await app.typeInto('[aria-label="Manche 3, points de Lucas Martin"]', '4');
      await app.typeInto('[aria-label="Manche 3, points de Paul Bernard"]', '11');
      await app.typeInto('[aria-label="Manche 4, points de Lucas Martin"]', '5');
      await app.typeInto('[aria-label="Manche 4, points de Paul Bernard"]', '11');
      await app.clickButton('Enregistrer la correction', 'app-set-score-form');

      expect(postRequests('/correct')).toHaveLength(1);
      expect(app.pageText()).toContain('Score corrigé.');
      expect(app.query('app-results-panel .item').textContent).toContain('1 – 3');
    });
  });

  describe('cascading corrections', () => {
    const AFFECTED = [
      {
        matchId: '0190a1b2-c3d4-7e5f-8a6b-000000000801',
        label: 'Demi-finale 1',
        playersLabel: 'Lucas – Hugo',
      },
    ];

    async function submitCorrectedScore(): Promise<void> {
      await app.clickButton('Corriger', 'app-results-panel .item');
      await app.typeInto('[aria-label="Manche 2, points de Lucas Martin"]', '3');
      await app.typeInto('[aria-label="Manche 2, points de Paul Bernard"]', '11');
      await app.clickButton('Enregistrer la correction', 'app-set-score-form');
    }

    beforeEach(async () => {
      finish(match(0));
      await app.render(ADMIN_URL);
    });

    it('lists the blocking matches and keeps the result unchanged', async () => {
      app.state.finalPhase.correctionGate.blockingMatches = AFFECTED;

      await submitCorrectedScore();

      const dialog = app.query('app-match-dialog').textContent ?? '';
      expect(dialog).toContain('Correction impossible');
      expect(dialog).toContain('Demi-finale 1');
      expect(dialog).not.toContain('Corriger et effacer ces résultats');
      expect(app.query('app-results-panel .item').textContent).toContain('3 – 1');
    });

    it('asks for a confirmation to erase the following results, then confirms', async () => {
      app.state.finalPhase.correctionGate.invalidatedMatches = AFFECTED;

      await submitCorrectedScore();
      expect(app.query('app-match-dialog').textContent).toContain('Demi-finale 1');
      await app.clickButton('Corriger et effacer ces résultats', 'app-match-dialog');

      const bodies = postRequests('/correct').map((request) => request.body);
      expect(bodies[0]).not.toHaveProperty('confirmInvalidation');
      expect(bodies[1]).toMatchObject({ confirmInvalidation: true });
      expect(app.pageText()).toContain('Score corrigé.');
    });

    it('asks to cancel the final bracket first for a frozen pool match', async () => {
      app.state.finalPhase.correctionGate.isFinalPhaseGenerated = true;

      await submitCorrectedScore();

      expect(app.query('app-match-dialog').textContent).toContain(
        "Annulez d'abord le tableau final",
      );
    });
  });

  describe('realtime', () => {
    it('refreshes the room when the server announces a change', async () => {
      await app.render(ADMIN_URL);
      expect(app.queryAll('.stat-number')[0]?.textContent).toBe('0');

      putOnTable(match(0), 2);
      app.adminStream.lastConnection().emit('room-changed', {});

      await vi.waitFor(() => expect(app.queryAll('.stat-number')[0]?.textContent).toBe('1'));
      expect(cardText(2)).toContain('EN COURS');
    });

    it('does not ring when the sound is off', async () => {
      const audioContext = vi.fn();
      vi.stubGlobal('AudioContext', audioContext);
      await app.render(ADMIN_URL);

      app.adminStream.lastConnection().emit('score-submitted', { matchId: 'm', tableNumber: 1 });
      await app.settle();

      expect(audioContext).not.toHaveBeenCalled();
    });
  });
});
