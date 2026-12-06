import { describe, expect, it } from 'vitest';
import {
  type FakeRosterState,
  addFakeBracket,
  addFakePlayer,
} from '../../../core/api/fake-roster-api.test-support';
import { ADMIN_URL, useAdminRouteHarness } from '../../../testing/admin-route-harness.test-support';

describe('bracket page', () => {
  const app = useAdminRouteHarness();

  function seedBracket(playerCount: number, overrides = {}): string {
    const roster: FakeRosterState = app.state.roster;
    const bracket = addFakeBracket(roster, { name: 'Seniors M', ...overrides });
    for (let index = 0; index < playerCount; index += 1) {
      addFakePlayer(roster, {
        firstName: 'Prénom',
        lastName: `Joueur${String.fromCharCode(65 + index)}`,
        rating: 1000 + index,
        bracketIds: [bracket.id],
      });
    }
    return `${ADMIN_URL}/tableaux/${bracket.id}`;
  }

  function poolTitles(): string[] {
    return app.queryAll('.pool-title').map((title) => title.textContent?.trim() ?? '');
  }

  function poolTexts(poolIndex: number, selector: string): string[] {
    const pool = app.queryAll('.pool')[poolIndex];
    return [...(pool?.querySelectorAll(selector) ?? [])].map(
      (element) => element.textContent?.trim() ?? '',
    );
  }

  function poolPlayerNames(poolIndex: number): string[] {
    return poolTexts(poolIndex, '.player-name');
  }

  it('shows the bracket header, rules, badges and its actions', async () => {
    const text = await app.render(seedBracket(0));

    expect(text).toContain('Seniors M');
    expect(text).toContain('3 manches gagnantes · 11 points');
    expect(text).toContain('Brouillon');
    expect(text).toContain('Poules puis tableau');
    expect(text).toContain('Poules de 4 · 2 qualifiés par poule');
    expect(text).toContain('Modifier');
    expect(text).toContain('Supprimer');
    expect(text).toContain('Tableaux›Seniors M');
    expect(app.query('nav a[aria-current="page"]').textContent).toContain('Tableaux');
  });

  it('summarises the registered and present players and offers to generate the pools', async () => {
    const url = seedBracket(4);
    addFakePlayer(app.state.roster, {
      lastName: 'Absent',
      globalStatus: 'ABSENT',
      bracketIds: [app.state.roster.brackets[0]?.id ?? ''],
    });

    const text = await app.render(url);

    expect(text).toContain('5 joueurs inscrits · 4 présents');
    expect(text).toContain(
      'Aucune poule générée. Elles sont supprimées à chaque changement d’inscription : générez-les à nouveau si besoin.',
    );
    expect(app.queryAll('.button-primary')).toHaveLength(1);
    expect(app.query('.button-primary').textContent).toContain('Générer les poules');
  });

  it('generates the pools with their matches in schedule order', async () => {
    await app.render(seedBracket(6));

    await app.clickButton('Générer les poules');

    expect(poolTitles()).toEqual(['Poule A', 'Poule B']);
    expect(app.pageText()).toContain('Poules générées.');
    expect(app.pageText()).toContain('P. JoueurA – P. JoueurC');
    expect(poolTexts(0, '.match-position')).toEqual(['1', '2', '3']);
    expect(app.query('.button-primary').textContent).toContain('Valider les poules');
    expect(app.pageText()).toContain('Régénérer les poules');
    expect(app.pageText()).not.toContain('Aucune poule.');
  });

  it('explains why the pools cannot be generated', async () => {
    await app.render(seedBracket(2));

    await app.clickButton('Générer les poules');

    expect(app.pageText()).toContain('Pas assez de joueurs présents pour former des poules.');
    expect(poolTitles()).toEqual([]);
  });

  it('explains a player count that cannot be split in pools', async () => {
    await app.render(seedBracket(5));

    await app.clickButton('Générer les poules');

    expect(app.pageText()).toContain('ne permet pas de former des poules de 3 ou 4 joueurs');
  });

  it('asks for a confirmation before regenerating the pools', async () => {
    await app.render(seedBracket(6));
    await app.clickButton('Générer les poules');
    const generationCount = () =>
      app.requests.filter((request) => request.path.endsWith('/pools/generate')).length;

    await app.clickButton('Régénérer les poules');
    expect(app.pageText()).toContain('vos ajustements manuels seront perdus');
    expect(generationCount()).toBe(1);
    await app.clickButton('Annuler', '[role="dialog"]');
    expect(generationCount()).toBe(1);

    await app.clickButton('Régénérer les poules');
    await app.clickButton('Régénérer les poules', '[role="dialog"]');
    expect(generationCount()).toBe(2);
  });

  describe('moving a player', () => {
    async function openGeneratedPools(): Promise<void> {
      await app.render(seedBracket(8));
      await app.clickButton('Générer les poules');
    }

    it('moves a player with the keyboard accessible menu', async () => {
      await openGeneratedPools();
      const movedPlayer = poolPlayerNames(0)[0] ?? '';
      const [, secondPoolId] =
        app.state.roster.poolsByBracketId
          .get(app.state.roster.brackets[0]?.id ?? '')
          ?.map((pool) => pool.id) ?? [];

      await app.selectOption(
        '.pool:first-child .pool-player:first-child select',
        secondPoolId ?? '',
      );

      expect(poolPlayerNames(1)).toContain(movedPlayer);
      expect(poolPlayerNames(0)).not.toContain(movedPlayer);
      expect(app.pageText()).toContain(`${movedPlayer} déplacé vers la poule B.`);
      const moveRequest = app.requests.find((request) => request.path.endsWith('/pools/move'));
      expect(moveRequest?.body).toMatchObject({ targetPoolId: secondPoolId });
    });

    it('labels each menu with the player name', async () => {
      await openGeneratedPools();

      const labels = app
        .queryAll('.pool-player select')
        .map((select) => select.getAttribute('aria-label'));

      expect(labels[0]).toMatch(/^Déplacer P\. ?.* vers…$|^Déplacer Prénom Joueur[A-Z] vers…$/);
    });

    it('moves a player dropped on another pool', async () => {
      await openGeneratedPools();
      const movedPlayer = poolPlayerNames(0)[0] ?? '';
      const playerId = app.queryAll('.pool-player')[0]?.getAttribute('data-player-id');
      const secondPoolId = app.state.roster.poolsByBracketId.get(
        app.state.roster.brackets[0]?.id ?? '',
      )?.[1]?.id;

      await app.emit('.pool:nth-child(2) ul', 'cdkDropListDropped', {
        previousContainer: {},
        container: { data: secondPoolId },
        item: { data: playerId },
      });

      expect(poolPlayerNames(1)).toContain(movedPlayer);
    });

    it('ignores a drop inside the same pool', async () => {
      await openGeneratedPools();
      const sameContainer = { data: 'x' };

      await app.emit('.pool:first-child ul', 'cdkDropListDropped', {
        previousContainer: sameContainer,
        container: sameContainer,
        item: { data: 'y' },
      });

      expect(app.requests.some((request) => request.path.endsWith('/pools/move'))).toBe(false);
    });

    it('explains that a pool must keep two players and restores the pools', async () => {
      await app.render(seedBracket(6));
      await app.clickButton('Générer les poules');
      const [firstPoolId, secondPoolId] = (
        app.state.roster.poolsByBracketId.get(app.state.roster.brackets[0]?.id ?? '') ?? []
      ).map((pool) => pool.id);
      const firstPoolPlayers = poolPlayerNames(0);
      expect(firstPoolPlayers).toHaveLength(3);
      await app.selectOption(
        '.pool:first-child .pool-player:first-child select',
        secondPoolId ?? '',
      );
      expect(poolPlayerNames(0)).toHaveLength(2);

      await app.selectOption(
        '.pool:first-child .pool-player:first-child select',
        secondPoolId ?? '',
      );

      expect(app.pageText()).toContain('Une poule doit garder au moins 2 joueurs.');
      expect(poolPlayerNames(0)).toHaveLength(2);
      expect(firstPoolId).toBeDefined();
    });
  });

  describe('validating the pools', () => {
    it('asks for a confirmation then makes the bracket read only', async () => {
      await app.render(seedBracket(6));
      await app.clickButton('Générer les poules');

      await app.clickButton('Valider les poules');
      expect(app.pageText()).toContain('les poules ne peuvent plus être modifiées');
      expect(app.requests.some((request) => request.path.endsWith('/start'))).toBe(false);
      await app.clickButton('Valider les poules', '[role="dialog"]');

      const text = app.pageText();
      expect(text).toContain('Actif');
      expect(text).toContain('Les poules sont validées');
      expect(text).not.toContain('Régénérer les poules');
      expect(text).not.toContain('Modifier');
      expect(text).not.toContain('Supprimer');
      expect(document.querySelector('.pool-player select')).toBeNull();
      expect(document.querySelector('.handle')).toBeNull();
      expect(poolTitles()).toHaveLength(2);
    });

    it('shows the started bracket as read only when it is opened', async () => {
      const url = seedBracket(6, { status: 'ACTIF' });

      const text = await app.render(url);

      expect(text).toContain('Actif');
      expect(text).toContain('Les poules sont validées');
      expect(document.querySelector('.button-primary')).toBeNull();
    });
  });

  describe('deleting', () => {
    it('asks for a confirmation, unregisters the players and goes back to the list', async () => {
      await app.render(seedBracket(3));

      await app.clickButton('Supprimer');
      expect(app.pageText()).toContain('Supprimer ce tableau ?');
      await app.clickButton('Supprimer le tableau', '[role="dialog"]');

      expect(app.state.roster.brackets).toEqual([]);
      expect(app.currentUrl()).toBe(`${ADMIN_URL}/tableaux`);
    });

    it('keeps the bracket when the confirmation is cancelled', async () => {
      await app.render(seedBracket(3));
      await app.clickButton('Supprimer');

      await app.clickButton('Annuler', '[role="dialog"]');

      expect(app.state.roster.brackets).toHaveLength(1);
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    });
  });

  it('explains that a bracket without pools is generated later', async () => {
    const url = seedBracket(3, { format: 'TABLEAU_DIRECT', poolPhase: null });

    const text = await app.render(url);

    expect(text).toContain('Tableau direct');
    expect(text).toContain('Il sera généré à une étape ultérieure.');
    expect(text).not.toContain('Générer les poules');
    expect(text).not.toContain('Valider les poules');
  });

  it('reports an unknown bracket', async () => {
    const text = await app.render(`${ADMIN_URL}/tableaux/0190a1b2-c3d4-7e5f-8a6b-000000009999`);

    expect(text).toContain("Ce tableau n'existe plus.");
  });

  it('shows a retryable error when the bracket cannot be loaded', async () => {
    const url = seedBracket(0);
    app.state.isOffline = true;
    expect(await app.render(url)).toContain('Impossible de joindre le serveur');

    app.state.isOffline = false;
    await app.clickButton('Réessayer');

    expect(app.pageText()).toContain('Seniors M');
  });
});
