import { describe, expect, it } from 'vitest';
import { addFakeBracket, addFakePlayer } from '../../../core/api/fake-roster-api.test-support';
import { ADMIN_URL, useAdminRouteHarness } from '../../../testing/admin-route-harness.test-support';

const NEW_URL = `${ADMIN_URL}/tableaux/nouveau`;

describe('bracket form page', () => {
  const app = useAdminRouteHarness();

  function lastBracketRequest() {
    return app.requests.filter((request) => ['POST', 'PATCH'].includes(request.method)).at(-1);
  }

  describe('creation', () => {
    it('proposes the defaults with the pool settings and no exclusive group', async () => {
      const text = await app.render(NEW_URL);

      expect(text).toContain('Créer un tableau');
      expect(app.query<HTMLInputElement>('input[value="POULES_PUIS_TABLEAU"]').checked).toBe(true);
      expect(app.query<HTMLSelectElement>('#bracket-setsToWin').value).toBe('3');
      expect(app.query<HTMLSelectElement>('#bracket-pointsPerSet').value).toBe('11');
      expect(app.query<HTMLSelectElement>('#bracket-poolSize').value).toBe('4');
      expect(text).toContain('Phase de poules');
      expect(text).toContain('Consolante');
      expect(text).toContain('Tableau intégral du principal');
      expect(text).toContain('Tableau intégral de la consolante');
      expect(document.querySelector('#bracket-exclusiveGroup')).toBeNull();
      expect(app.query<HTMLInputElement>('#bracket-hasConsolationFullRanking').disabled).toBe(true);
      expect(document.querySelectorAll('.button-primary')).toHaveLength(1);
    });

    it('shows the exclusive group only with the exclusive groups policy', async () => {
      app.state.multiBracketPolicyKind = 'EXCLUSIVE_GROUPS';

      const text = await app.render(NEW_URL);

      expect(text).toContain("Groupe d'incompatibilité");
      expect(document.querySelector('#bracket-exclusiveGroup')).not.toBeNull();
    });

    it('requires a name and focuses it', async () => {
      await app.render(NEW_URL);

      await app.clickButton('Créer le tableau');

      expect(app.pageText()).toContain('Saisissez le nom du tableau.');
      expect(document.activeElement?.id).toBe('bracket-name');
      expect(lastBracketRequest()).toBeUndefined();
    });

    it('hides the pool settings for the other formats', async () => {
      await app.render(NEW_URL);

      app.query<HTMLInputElement>('input[value="TABLEAU_DIRECT"]').click();
      await app.settle();

      expect(document.querySelector('#bracket-poolSize')).toBeNull();
    });

    it('creates a bracket with the pool settings then opens it', async () => {
      await app.render(NEW_URL);
      await app.typeInto('#bracket-name', 'Seniors M');
      await app.selectOption('#bracket-setsToWin', '2');
      await app.selectOption('#bracket-poolSize', '3');
      app.query<HTMLInputElement>('#bracket-hasConsolationFullRanking').click();
      app.queryAll<HTMLInputElement>('input[type="checkbox"]')[0]?.click();
      await app.settle();
      expect(app.query<HTMLInputElement>('#bracket-hasConsolationFullRanking').disabled).toBe(
        false,
      );

      await app.clickButton('Créer le tableau');

      expect(lastBracketRequest()?.body).toEqual({
        name: 'Seniors M',
        format: 'POULES_PUIS_TABLEAU',
        setsToWin: 2,
        pointsPerSet: 11,
        exclusiveGroup: null,
        poolPhase: {
          poolSize: 3,
          qualifiersPerPool: 2,
          hasConsolation: true,
          hasMainFullRanking: false,
          hasConsolationFullRanking: false,
        },
      });
      const created = app.state.roster.brackets[0];
      expect(app.currentUrl()).toBe(`${ADMIN_URL}/tableaux/${created?.id}`);
    });

    it('sends the exclusive group under the exclusive groups policy', async () => {
      app.state.multiBracketPolicyKind = 'EXCLUSIVE_GROUPS';
      await app.render(NEW_URL);
      await app.typeInto('#bracket-name', 'Dames');
      await app.typeInto('#bracket-exclusiveGroup', ' Féminin ');

      await app.clickButton('Créer le tableau');

      expect(lastBracketRequest()?.body).toMatchObject({ exclusiveGroup: 'Féminin' });
    });

    it('lowers the qualifiers when the pools get smaller', async () => {
      await app.render(NEW_URL);
      await app.selectOption('#bracket-poolSize', '3');
      await app.selectOption('#bracket-qualifiersPerPool', '2');
      await app.selectOption('#bracket-poolSize', '4');
      await app.selectOption('#bracket-qualifiersPerPool', '3');

      await app.selectOption('#bracket-poolSize', '3');

      expect(app.query<HTMLSelectElement>('#bracket-qualifiersPerPool').value).toBe('2');
    });

    it('reports a name already used on the name field', async () => {
      addFakeBracket(app.state.roster, { name: 'Seniors M' });
      await app.render(NEW_URL);
      await app.typeInto('#bracket-name', 'seniors m');

      await app.clickButton('Créer le tableau');

      expect(app.pageText()).toContain('Un tableau porte déjà ce nom.');
      expect(document.activeElement?.id).toBe('bracket-name');
      expect(app.currentUrl()).toBe(NEW_URL);
    });

    it('reports a failure of the server', async () => {
      await app.render(NEW_URL);
      await app.typeInto('#bracket-name', 'Seniors M');
      app.state.isOffline = true;

      await app.clickButton('Créer le tableau');

      expect(app.pageText()).toContain('Impossible de joindre le serveur');
    });
  });

  describe('edition', () => {
    it('fills the form with the bracket and saves the changes', async () => {
      const bracket = addFakeBracket(app.state.roster, { name: 'Seniors M', pointsPerSet: 15 });
      await app.render(`${ADMIN_URL}/tableaux/${bracket.id}/modifier`);

      expect(app.pageText()).toContain('Modifier le tableau');
      expect(app.query<HTMLInputElement>('#bracket-name').value).toBe('Seniors M');
      expect(app.query<HTMLSelectElement>('#bracket-pointsPerSet').value).toBe('15');

      await app.typeInto('#bracket-name', 'Seniors Messieurs');
      await app.clickButton('Enregistrer');

      expect(lastBracketRequest()).toMatchObject({
        method: 'PATCH',
        body: { name: 'Seniors Messieurs' },
      });
      expect(app.currentUrl()).toBe(`${ADMIN_URL}/tableaux/${bracket.id}`);
    });

    it('warns that saving discards the pools of a bracket with registered players', async () => {
      const bracket = addFakeBracket(app.state.roster);
      addFakePlayer(app.state.roster, { bracketIds: [bracket.id] });

      await app.render(`${ADMIN_URL}/tableaux/${bracket.id}/modifier`);

      expect(app.pageText()).toContain(
        '1 joueur inscrit. Enregistrer supprime les poules déjà générées.',
      );
    });

    it('shows a read-only notice for a started bracket', async () => {
      const bracket = addFakeBracket(app.state.roster, { status: 'ACTIF' });

      const text = await app.render(`${ADMIN_URL}/tableaux/${bracket.id}/modifier`);

      expect(text).toContain(
        'Ce tableau est démarré : sa configuration ne peut plus être modifiée.',
      );
      expect(document.querySelector('form')).toBeNull();
    });

    it('reports an unknown bracket', async () => {
      const text = await app.render(
        `${ADMIN_URL}/tableaux/0190a1b2-c3d4-7e5f-8a6b-000000009999/modifier`,
      );

      expect(text).toContain("Ce tableau n'existe plus.");
    });

    it('redirects an invalid bracket identifier to the not found page', async () => {
      await app.render(`${ADMIN_URL}/tableaux/inconnu/modifier`);

      expect(app.pageText()).not.toContain('Modifier le tableau');
      expect(app.currentUrl()).toBe('/not-found');
    });
  });

  it('shows a retryable error when the brackets cannot be loaded', async () => {
    app.state.isOffline = true;
    expect(await app.render(NEW_URL)).toContain('Impossible de joindre le serveur');

    app.state.isOffline = false;
    await app.clickButton('Réessayer');

    expect(app.pageText()).toContain('Nom du tableau');
  });
});
