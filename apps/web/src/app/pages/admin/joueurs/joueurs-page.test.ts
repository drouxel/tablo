import { describe, expect, it } from 'vitest';
import { addFakeBracket, addFakePlayer } from '../../../core/api/fake-roster-api.test-support';
import { ADMIN_URL, useAdminRouteHarness } from '../../../testing/admin-route-harness.test-support';

const PLAYERS_URL = `${ADMIN_URL}/joueurs`;

describe('players page', () => {
  const app = useAdminRouteHarness();

  function seedPlayers(): void {
    const roster = app.state.roster;
    const bracket = addFakeBracket(roster, { name: 'Seniors M' });
    addFakePlayer(roster, {
      firstName: 'Lucas',
      lastName: 'Martin',
      rating: 1500,
      bracketIds: [bracket.id],
    });
    addFakePlayer(roster, { firstName: 'Léa', lastName: 'Fontaine', globalStatus: 'ABSENT' });
    addFakePlayer(roster, { firstName: 'Nathan', lastName: 'Colin', globalStatus: 'FORFAIT' });
  }

  function rowTexts(): string[] {
    return app
      .queryAll('tbody tr')
      .map((row) => row.textContent?.replace(/\s+/g, ' ').trim() ?? '');
  }

  it('shows an empty state with the two actions and an empty badge', async () => {
    const text = await app.render(PLAYERS_URL);

    expect(text).toContain('Aucun joueur');
    expect(text).toContain('Ajouter un joueur');
    expect(text).toContain('Importer un CSV');
    expect(document.querySelectorAll('.button-primary')).toHaveLength(1);
    expect(app.query('nav a[aria-current="page"]').textContent).toContain('Joueurs');
  });

  it('lists the players by name with level, status, brackets and the count in the menu', async () => {
    seedPlayers();

    const text = await app.render(PLAYERS_URL);

    expect(rowTexts()).toEqual([
      expect.stringContaining('Nathan Colin'),
      expect.stringContaining('Léa Fontaine'),
      expect.stringContaining('Lucas Martin'),
    ]);
    expect(rowTexts()[2]).toContain('1500');
    expect(rowTexts()[2]).toContain('Présent');
    expect(rowTexts()[2]).toContain('Seniors M');
    expect(rowTexts()[0]).toContain('Forfait');
    expect(rowTexts()[1]).toContain('Absent');
    expect(text).toContain('3 joueurs · 1 présent');
    expect(app.query('.nav-count').textContent).toBe('3');
  });

  it('filters by name and by status', async () => {
    seedPlayers();
    await app.render(PLAYERS_URL);

    await app.typeInto('#players-search', 'lea');
    expect(rowTexts()).toHaveLength(1);
    expect(rowTexts()[0]).toContain('Léa Fontaine');

    await app.typeInto('#players-search', 'zzz');
    expect(app.pageText()).toContain('Aucun joueur ne correspond');

    await app.typeInto('#players-search', '');
    await app.selectOption('#players-status', 'FORFAIT');
    expect(rowTexts()).toHaveLength(1);
    expect(rowTexts()[0]).toContain('Nathan Colin');
  });

  it('shows a retryable error when the players cannot be loaded', async () => {
    app.state.isOffline = true;
    expect(await app.render(PLAYERS_URL)).toContain('Impossible de joindre le serveur');

    app.state.isOffline = false;
    await app.clickButton('Réessayer');

    expect(app.pageText()).toContain('Aucun joueur');
  });

  describe('adding and editing', () => {
    it('refuses an invalid player and focuses the first invalid field', async () => {
      await app.render(PLAYERS_URL);
      await app.clickButton('Ajouter un joueur');

      await app.clickButton('Ajouter', 'form');

      expect(app.pageText()).toContain('Saisissez le prénom.');
      expect(app.pageText()).toContain('Saisissez le nom.');
      expect(document.activeElement?.id).toBe('player-form-firstName');
      expect(app.requests.some((request) => request.method === 'POST')).toBe(false);
    });

    it('adds a player with the default level and updates the count', async () => {
      await app.render(PLAYERS_URL);
      await app.clickButton('Ajouter un joueur');
      await app.typeInto('#player-form-firstName', 'Léa');
      await app.typeInto('#player-form-lastName', 'Fontaine');

      await app.clickButton('Ajouter', 'form');

      const creation = app.requests.find((request) => request.method === 'POST');
      expect(creation?.body).toEqual({ firstName: 'Léa', lastName: 'Fontaine', rating: 0 });
      expect(document.querySelector('form')).toBeNull();
      expect(rowTexts()).toEqual([expect.stringContaining('Léa Fontaine')]);
      expect(app.query('.nav-count').textContent).toBe('1');
    });

    it('refuses a level that is not a whole number', async () => {
      await app.render(PLAYERS_URL);
      await app.clickButton('Ajouter un joueur');
      await app.typeInto('#player-form-firstName', 'Léa');
      await app.typeInto('#player-form-lastName', 'Fontaine');
      await app.typeInto('#player-form-rating', '12,5');

      await app.clickButton('Ajouter', 'form');

      expect(app.pageText()).toContain('Saisissez un niveau entier supérieur ou égal à 0.');
      expect(document.activeElement?.id).toBe('player-form-rating');
    });

    it('edits a player', async () => {
      seedPlayers();
      await app.render(PLAYERS_URL);

      await app.clickLabelled('Modifier Léa Fontaine');
      expect(app.query<HTMLInputElement>('#player-form-firstName').value).toBe('Léa');
      await app.typeInto('#player-form-rating', '900');
      await app.clickButton('Enregistrer', 'form');

      const update = app.requests.find((request) => request.method === 'PATCH');
      expect(update?.body).toEqual({ firstName: 'Léa', lastName: 'Fontaine', rating: 900 });
      expect(rowTexts()[1]).toContain('900');
    });

    it('closes the form with Escape and gives the focus back to the button', async () => {
      await app.render(PLAYERS_URL);
      const addButton = [...document.querySelectorAll('button')].find((button) =>
        button.textContent?.includes('Ajouter un joueur'),
      );
      addButton?.focus();
      await app.clickButton('Ajouter un joueur');
      expect(document.activeElement?.id).toBe('player-form-firstName');

      await app.pressKey('[role="dialog"]', 'Escape');

      expect(document.querySelector('[role="dialog"]')).toBeNull();
      expect(document.activeElement).toBe(addButton);
    });
  });

  describe('status', () => {
    it('marks a player absent without confirmation', async () => {
      seedPlayers();
      await app.render(PLAYERS_URL);

      await app.clickLabelled('Changer le statut de Lucas Martin');
      await app.clickButton('Absent');

      expect(document.querySelector('[role="dialog"]')).toBeNull();
      expect(rowTexts()[2]).toContain('Absent');
    });

    it('asks for an explicit confirmation before a forfeit', async () => {
      seedPlayers();
      await app.render(PLAYERS_URL);
      await app.clickLabelled('Changer le statut de Lucas Martin');

      await app.clickButton('Forfait');
      expect(app.pageText()).toContain('Déclarer le forfait ?');
      expect(app.pageText()).toContain('irréversible');
      expect(app.requests.some((request) => request.path.endsWith('/status'))).toBe(false);

      await app.clickButton('Annuler', '[role="dialog"]');
      expect(app.pageText()).toContain('Statut de Lucas Martin');
    });

    it('declares the forfeit and reports the matches awarded', async () => {
      seedPlayers();
      app.state.roster.forfeitAwardedMatchCount = 2;
      await app.render(PLAYERS_URL);
      await app.clickLabelled('Changer le statut de Lucas Martin');
      await app.clickButton('Forfait');

      await app.clickButton('Déclarer le forfait', '[role="dialog"]');

      expect(document.querySelector('[role="dialog"]')).toBeNull();
      const text = app.pageText();
      expect(text).toContain('Forfait déclaré pour Lucas Martin.');
      expect(text).toContain('2 matchs attribués par forfait');
      expect(text).not.toContain('à traiter');
      expect(rowTexts()[2]).toContain('Forfait');
      expect(
        app.query<HTMLButtonElement>('[aria-label="Changer le statut de Lucas Martin"]').disabled,
      ).toBe(true);
    });

    it('does not offer to change the status of a player who forfeited', async () => {
      seedPlayers();
      await app.render(PLAYERS_URL);

      expect(
        app.query<HTMLButtonElement>('[aria-label="Changer le statut de Nathan Colin"]').disabled,
      ).toBe(true);
    });
  });

  describe('registrations', () => {
    it('registers and unregisters a player and warns about the discarded pools', async () => {
      seedPlayers();
      addFakeBracket(app.state.roster, { name: 'Dames' });
      await app.render(PLAYERS_URL);
      await app.clickLabelled('Gérer les tableaux de Léa Fontaine');
      expect(app.pageText()).toContain('supprime les poules déjà générées');

      await app.clickButton('Inscrire', '[role="dialog"] .rows li:last-child');
      expect(rowTexts()[1]).toContain('Dames');

      await app.clickButton('Retirer', '[role="dialog"] .rows li:last-child');
      expect(rowTexts()[1]).not.toContain('Dames');
    });

    it('warns when the limit is reached and registers when forced', async () => {
      seedPlayers();
      app.state.roster.maximumBracketsPerPlayer = 1;
      addFakeBracket(app.state.roster, { name: 'Dames' });
      await app.render(PLAYERS_URL);
      await app.clickLabelled('Gérer les tableaux de Lucas Martin');

      await app.clickButton('Inscrire', '[role="dialog"] .rows');
      expect(app.pageText()).toContain('Limite de 1 tableau atteinte pour ce joueur.');

      await app.clickButton('Annuler', '[role="dialog"] app-alert');
      expect(app.pageText()).not.toContain('Limite de 1 tableau');

      await app.clickButton('Inscrire', '[role="dialog"] .rows');
      await app.clickButton("Forcer l'inscription");

      const forcedRequest = app.requests
        .filter((request) => request.path.endsWith('/registrations'))
        .at(-1);
      expect(forcedRequest?.body).toMatchObject({ shouldForce: true });
      expect(rowTexts()[2]).toContain('Dames');
    });

    it('names the incompatible brackets of an exclusive group conflict', async () => {
      app.state.roster.maximumBracketsPerPlayer = null;
      const first = addFakeBracket(app.state.roster, { name: 'Dames', exclusiveGroup: 'G' });
      addFakeBracket(app.state.roster, { name: 'Vétérans', exclusiveGroup: 'G' });
      addFakePlayer(app.state.roster, {
        lastName: 'Roux',
        firstName: 'Nathan',
        bracketIds: [first.id],
      });
      await app.render(PLAYERS_URL);
      await app.clickLabelled('Gérer les tableaux de Nathan Roux');

      await app.clickButton('Inscrire', '[role="dialog"]');

      expect(app.pageText()).toContain('Ce tableau est incompatible avec : Dames.');
    });

    it('locks the registrations of a started bracket and explains why', async () => {
      seedPlayers();
      addFakeBracket(app.state.roster, { name: 'Dames', status: 'ACTIF' });
      await app.render(PLAYERS_URL);

      await app.clickLabelled('Gérer les tableaux de Léa Fontaine');

      expect(app.pageText()).toContain(
        'Tableau démarré : les inscriptions ne peuvent plus changer.',
      );
      const lockedButton = app.query<HTMLButtonElement>(
        '[role="dialog"] .rows li:last-child button',
      );
      expect(lockedButton.disabled).toBe(true);
    });

    it('explains that there is no bracket yet', async () => {
      addFakePlayer(app.state.roster, { firstName: 'Léa', lastName: 'Fontaine' });
      await app.render(PLAYERS_URL);

      await app.clickLabelled('Gérer les tableaux de Léa Fontaine');

      expect(app.pageText()).toContain('Aucun tableau.');
    });
  });

  describe('deleting', () => {
    it('asks for a confirmation then removes the player', async () => {
      seedPlayers();
      await app.render(PLAYERS_URL);

      await app.clickLabelled('Supprimer Léa Fontaine');
      expect(app.pageText()).toContain('Supprimer Léa Fontaine ?');
      expect(app.requests.some((request) => request.method === 'DELETE')).toBe(false);
      await app.clickButton('Supprimer', '[role="dialog"] .actions');

      expect(rowTexts()).toHaveLength(2);
      expect(app.query('.nav-count').textContent).toBe('2');
      expect(document.activeElement?.id).toBe('players-search');
    });

    it('keeps the player when the dialog is cancelled', async () => {
      seedPlayers();
      await app.render(PLAYERS_URL);
      await app.clickLabelled('Supprimer Léa Fontaine');

      await app.clickButton('Annuler', '[role="dialog"]');

      expect(rowTexts()).toHaveLength(3);
    });

    it('explains that a player of a started bracket cannot be deleted', async () => {
      const bracket = addFakeBracket(app.state.roster, { status: 'ACTIF' });
      addFakePlayer(app.state.roster, {
        firstName: 'Léa',
        lastName: 'Fontaine',
        bracketIds: [bracket.id],
      });
      await app.render(PLAYERS_URL);
      await app.clickLabelled('Supprimer Léa Fontaine');

      await app.clickButton('Supprimer', '[role="dialog"] .actions');

      expect(app.pageText()).toContain(
        'Ce joueur est inscrit à un tableau démarré. Il ne peut pas être supprimé.',
      );
      expect(rowTexts()).toHaveLength(1);
    });
  });

  describe('CSV import', () => {
    const CSV = 'Nom;Prenom;Niveau;Tableaux\nMartin;Lucas;1200;Dames\nRoux;Nathan;800;Dames';

    async function openImport(): Promise<void> {
      addFakeBracket(app.state.roster, { name: 'Dames' });
      await app.render(PLAYERS_URL);
      await app.clickButton('Importer un CSV');
    }

    it('previews the file then reports the created players and registrations', async () => {
      await openImport();
      expect(app.query<HTMLButtonElement>('[role="dialog"] .button-primary').disabled).toBe(true);

      await app.chooseFile('#import-file', new File([CSV], 'joueurs.csv', { type: 'text/csv' }));
      expect(app.pageText()).toContain('joueurs.csv · 2 lignes · en-tête ignoré');
      await app.clickButton('Importer', '[role="dialog"] .actions');

      expect(app.pageText()).toContain('2 joueurs créés, 2 inscriptions');
      await app.clickButton('Fermer', '[role="dialog"]');
      expect(rowTexts()).toHaveLength(2);
      expect(app.query('.nav-count').textContent).toBe('2');
    });

    it('lists the rejected lines in French and creates nothing', async () => {
      await openImport();
      await app.chooseFile(
        '#import-file',
        new File(['Martin;Lucas;12;Inconnu\nRoux;Nathan;1;Dames;extra'], 'j.csv'),
      );

      await app.clickButton('Importer', '[role="dialog"] .actions');

      const text = app.pageText();
      expect(text).toContain("Import refusé : aucun joueur n'a été créé. 2 erreurs.");
      expect(text).toContain("Ligne 1Le tableau « Inconnu » n'existe pas.");
      expect(text).toContain('Ligne 2Nombre de colonnes incorrect');
      expect(text).not.toContain('Importer malgré les conflits');
      expect(rowTexts()).toHaveLength(0);
    });

    it('offers to import despite policy conflicts and forces them', async () => {
      app.state.roster.importPolicyConflictLineNumber = 2;
      await openImport();
      await app.chooseFile('#import-file', new File([CSV], 'joueurs.csv'));
      await app.clickButton('Importer', '[role="dialog"] .actions');
      expect(app.pageText()).toContain(
        'Ligne 2Le joueur dépasse le nombre maximal de tableaux autorisé.',
      );

      await app.clickButton('Importer malgré les conflits');

      const lastImport = app.requests.filter((request) => request.path.endsWith('/import')).at(-1);
      expect(lastImport?.body).toMatchObject({ shouldForcePolicyConflicts: true });
      expect(app.pageText()).toContain('2 joueurs créés, 2 inscriptions');
    });

    it('reports a failure of the server', async () => {
      await openImport();
      await app.chooseFile('#import-file', new File([CSV], 'joueurs.csv'));
      app.state.isOffline = true;

      await app.clickButton('Importer', '[role="dialog"] .actions');

      expect(app.pageText()).toContain('Impossible de joindre le serveur');
    });
  });
});
