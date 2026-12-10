import { describe, expect, it } from 'vitest';
import { addFakeBracket } from '../../../core/api/fake-roster-api.test-support';
import {
  SYNTHETIC_EMAIL_MARKER,
  SYNTHETIC_EXISTING_BRACKETS,
  SYNTHETIC_PHONE_MARKER,
  buildSyntheticFormExport,
} from '../../../core/import/synthetic-form-export.test-support';
import { ADMIN_URL, useAdminRouteHarness } from '../../../testing/admin-route-harness.test-support';

const PLAYERS_URL = `${ADMIN_URL}/joueurs`;
const DIALOG_ACTIONS = '[role="dialog"] .actions';
const CANONICAL_CSV = 'Nom;Prenom;Niveau;Tableaux\nMartin;Lucas;1200;Dames\nRoux;Nathan;800;Dames';
const PROFILE_KEY = 'tablo.import-profile.horodateur|nom|prenom|telephone|courriel|tableau|present';

interface ImportedRow {
  lineNumber: number;
  lastName: string;
  firstName: string;
  rating: number;
  bracketNames: string[];
}

describe('players import wizard', () => {
  const app = useAdminRouteHarness();

  async function openImport(bracketNames: readonly string[] = ['Dames']): Promise<void> {
    bracketNames.forEach((name) => addFakeBracket(app.state.roster, { name }));
    await app.render(PLAYERS_URL);
    await app.clickButton('Importer un CSV');
  }

  async function chooseText(text: string, name = 'joueurs.csv'): Promise<void> {
    await app.chooseFile('#import-file', new File([text], name, { type: 'text/csv' }));
  }

  async function goNext(): Promise<void> {
    await app.clickButton('Suivant', DIALOG_ACTIONS);
  }

  function importRequests(): {
    body: { rows: ImportedRow[]; shouldForcePolicyConflicts?: boolean };
  }[] {
    return app.requests.filter((request) => request.path.endsWith('/import')) as never;
  }

  function dialogText(): string {
    return app.query('[role="dialog"]').textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  function sendButton(): HTMLButtonElement {
    return app.query<HTMLButtonElement>(`${DIALOG_ACTIONS} .button-primary`);
  }

  it('imports a form export: contact columns left out, duplicate ignored, spellings grouped', async () => {
    const { text, playerCount } = buildSyntheticFormExport();
    await openImport(SYNTHETIC_EXISTING_BRACKETS);

    await chooseText(text);
    expect(dialogText()).toContain('Étape 1 sur 4');
    expect(dialogText()).toContain('séparateur : virgule');
    expect(dialogText()).toContain('28 lignes de données');
    expect(app.query<HTMLInputElement>('#import-has-header').checked).toBe(true);
    await goNext();

    expect(dialogText()).toContain('Étape 2 sur 4');
    expect(dialogText()).toContain('les coordonnées ne sont jamais importées');
    expect(app.queryAll<HTMLSelectElement>('select').map((select) => select.value)).toEqual([
      'IGNORED',
      'LAST_NAME',
      'FIRST_NAME',
      'IGNORED',
      'IGNORED',
      'BRACKETS',
      'IGNORED',
      'IGNORED',
      'IGNORED',
    ]);
    await goNext();

    expect(dialogText()).toContain('Étape 3 sur 4');
    expect(app.queryAll('.groups tbody tr')).toHaveLength(3);
    expect(dialogText()).toContain('Graphies regroupées');
    await goNext();

    expect(dialogText()).toContain('Étape 4 sur 4');
    expect(dialogText()).toContain(`${playerCount} joueurs à importer`);
    expect(dialogText()).toContain('1 ligne vide ignorée');
    expect(dialogText()).toContain('1 doublon ignoré');
    expect(dialogText()).toContain('Doublon de la ligne 6 — ignoré (tableaux différents)');
    expect(sendButton().textContent).toContain(`Importer ${playerCount} joueurs`);
    await app.clickButton(`Importer ${playerCount} joueurs`, DIALOG_ACTIONS);

    const [request] = importRequests();
    expect(request?.body.rows).toHaveLength(playerCount);
    const serialized = JSON.stringify(request?.body);
    expect(serialized).not.toContain(SYNTHETIC_PHONE_MARKER);
    expect(serialized).not.toContain(SYNTHETIC_EMAIL_MARKER);
    expect(Object.keys(request?.body.rows[0] ?? {}).sort()).toEqual([
      'bracketNames',
      'firstName',
      'lastName',
      'lineNumber',
      'rating',
    ]);
    const bracketNames = new Set(request?.body.rows.flatMap((row) => row.bracketNames));
    expect([...bracketNames].sort()).toEqual(['Compétition', 'Jeune', 'Loisir']);
    expect(app.state.roster.players).toHaveLength(playerCount);
    expect(dialogText()).toContain(`${playerCount} joueurs créés`);
    await app.clickButton('Fermer', '[role="dialog"]');
    expect(app.queryAll('[role="dialog"]')).toHaveLength(0);
    expect(app.query('.nav-count').textContent).toBe(String(playerCount));
  });

  it('jumps to the preview for the canonical file without changing the mapping', async () => {
    await openImport();

    await chooseText(CANONICAL_CSV);
    await goNext();

    expect(dialogText()).toContain('Étape 4 sur 4');
    expect(dialogText()).toContain('2 joueurs à importer');
    expect(dialogText()).toContain('Modifier la correspondance');
    await app.clickButton('Importer 2 joueurs', DIALOG_ACTIONS);
    expect(importRequests()[0]?.body.rows).toEqual([
      {
        lineNumber: 2,
        lastName: 'Martin',
        firstName: 'Lucas',
        rating: 1200,
        bracketNames: ['Dames'],
      },
      {
        lineNumber: 3,
        lastName: 'Roux',
        firstName: 'Nathan',
        rating: 800,
        bracketNames: ['Dames'],
      },
    ]);
    expect(dialogText()).toContain('2 joueurs créés, 2 inscriptions');
  });

  it('goes back to the columns from the preview', async () => {
    await openImport();
    await chooseText(CANONICAL_CSV);
    await goNext();

    await app.clickButton('Modifier la correspondance', '[role="dialog"]');

    expect(dialogText()).toContain('Étape 2 sur 4');
  });

  it('reads a tab-separated table pasted from a spreadsheet', async () => {
    await openImport();

    await app.typeInto(
      '#import-paste',
      'Nom\tPrénom\tTableau\nMartin\tLucas\tDames\nRoux\tNathan\tDames',
    );
    expect(dialogText()).toContain('Texte collé · séparateur : tabulation · 2 lignes de données');
    await goNext();
    expect(dialogText()).toContain('Étape 2 sur 4');
    await goNext();
    await goNext();
    await app.clickButton('Importer 2 joueurs', DIALOG_ACTIONS);

    expect(importRequests()[0]?.body.rows.map((row) => row.lastName)).toEqual(['Martin', 'Roux']);
    expect(importRequests()[0]?.body.rows[0]?.bracketNames).toEqual(['Dames']);
  });

  it('remembers the mapping and the bracket choices for the next file of the same format', async () => {
    const { text } = buildSyntheticFormExport();
    await openImport(SYNTHETIC_EXISTING_BRACKETS);
    await chooseText(text);
    await goNext();
    await goNext();
    await app.selectOption('#import-bracket-2', '__none__');
    await goNext();
    await app.clickButton('Importer', DIALOG_ACTIONS);
    expect(localStorage.getItem(PROFILE_KEY)).toContain('"jeune":null');
    await app.clickButton('Fermer', '[role="dialog"]');

    await app.clickButton('Importer un CSV');
    await chooseText(text);
    await goNext();

    expect(dialogText()).toContain('Étape 4 sur 4');
    expect(dialogText()).toContain('Modifier la correspondance');
    expect(dialogText()).not.toContain('Jeune');
  });

  it('ignores a corrupted stored profile', async () => {
    localStorage.setItem(PROFILE_KEY, '{broken');
    await openImport(SYNTHETIC_EXISTING_BRACKETS);

    await chooseText(buildSyntheticFormExport().text);
    await goNext();

    expect(dialogText()).toContain('Étape 2 sur 4');
  });

  it('lets the referee set a line aside and put it back', async () => {
    await openImport();
    await chooseText(CANONICAL_CSV);
    await goNext();

    app.query<HTMLInputElement>('input[aria-label="Écarter la ligne 2"]').click();
    await app.settle();
    expect(dialogText()).toContain('1 joueur à importer');
    expect(dialogText()).toContain('1 ligne écartée');
    expect(dialogText()).toContain('Écartée');
    app.query<HTMLInputElement>('input[aria-label="Écarter la ligne 2"]').click();
    await app.settle();
    expect(dialogText()).toContain('2 joueurs à importer');
    app.query<HTMLInputElement>('input[aria-label="Écarter la ligne 3"]').click();
    await app.settle();

    await app.clickButton('Importer 1 joueur', DIALOG_ACTIONS);

    expect(importRequests()[0]?.body.rows.map((row) => row.lineNumber)).toEqual([2]);
  });

  it('blocks the import while a line is in error until it is set aside', async () => {
    await openImport();
    await chooseText('Nom;Prenom;Niveau;Tableaux\n;Lucas;12;Dames\nRoux;Nathan;1;Dames');
    await goNext();

    expect(dialogText()).toContain('Erreur : Le nom est manquant.');
    expect(dialogText()).toContain('1 erreur');
    expect(dialogText()).toContain('écartez-les');
    expect(sendButton().disabled).toBe(true);
    app.query<HTMLInputElement>('input[aria-label="Écarter la ligne 2"]').click();
    await app.settle();

    expect(sendButton().disabled).toBe(false);
    expect(dialogText()).toContain('Importer 1 joueur');
  });

  it('filters the preview on anomalies and hides blank lines by default', async () => {
    await openImport();
    await chooseText(
      'Nom;Prenom;Niveau;Tableaux\nMartin;Lucas;12;Dames\n;;;\nMartin;Lucas;12;Dames',
    );
    await goNext();
    expect(app.queryAll('.lines tbody tr')).toHaveLength(2);

    app.query<HTMLInputElement>('#import-anomalies-only').click();
    await app.settle();

    expect(app.queryAll('.lines tbody tr')).toHaveLength(1);
    expect(dialogText()).toContain('Doublon de la ligne 2 — ignoré');
  });

  it('shows the server errors by file line and forces policy conflicts', async () => {
    app.state.roster.importPolicyConflictLineNumber = 3;
    await openImport();
    await chooseText(CANONICAL_CSV);
    await goNext();
    await app.clickButton('Importer 2 joueurs', DIALOG_ACTIONS);

    expect(dialogText()).toContain('Import refusé par le serveur');
    expect(dialogText()).toContain(
      'Ligne 3Nathan Roux · Le joueur dépasse le nombre maximal de tableaux autorisé.',
    );
    expect(app.state.roster.players).toHaveLength(0);

    await app.clickButton("Forcer l'import", DIALOG_ACTIONS);

    expect(importRequests().at(-1)?.body.shouldForcePolicyConflicts).toBe(true);
    expect(dialogText()).toContain('2 joueurs créés, 2 inscriptions');
  });

  it('shows a server rejection that cannot be forced without the force button', async () => {
    await openImport(['Dames']);
    await chooseText(CANONICAL_CSV.replace(/Dames/g, 'Dames'));
    await goNext();
    app.state.roster.brackets.length = 0;

    await app.clickButton('Importer 2 joueurs', DIALOG_ACTIONS);

    expect(dialogText()).toContain("Le tableau « Dames » n'existe pas.");
    expect(dialogText()).not.toContain("Forcer l'import");
  });

  it('reports a failure of the server', async () => {
    await openImport();
    await chooseText(CANONICAL_CSV);
    await goNext();
    app.state.isOffline = true;

    await app.clickButton('Importer 2 joueurs', DIALOG_ACTIONS);

    expect(dialogText()).toContain('Impossible de joindre le serveur');
  });

  it('asks for a name and a first name column before continuing', async () => {
    await openImport();
    await app.typeInto('#import-paste', 'Martin\tLucas\nRoux\tNathan');
    await goNext();
    await app.selectOption('#import-role-0', 'IGNORED');
    await app.selectOption('#import-role-1', 'IGNORED');

    expect(dialogText()).toContain('Indiquez la colonne du nom et celle du prénom');
    expect(app.query<HTMLButtonElement>(`${DIALOG_ACTIONS} .button-primary`).disabled).toBe(true);

    await app.selectOption('#import-role-0', 'LAST_NAME');
    await app.selectOption('#import-role-1', 'LAST_NAME');
    expect(dialogText()).toContain('Une seule colonne peut être « Nom »');

    await app.selectOption('#import-role-1', 'FIRST_NAME');
    await goNext();
    expect(dialogText()).toContain('Étape 3 sur 3');
    expect(dialogText()).toContain('2 joueurs à importer');
  });

  it('offers the order of a full name column', async () => {
    await openImport();
    await app.typeInto('#import-paste', 'Joueur\nMartin Lucas\nRoux Nathan');
    await goNext();
    await app.selectOption('#import-role-0', 'FULL_NAME');
    app.query<HTMLInputElement>('#import-order-last-first').click();
    await app.settle();
    await goNext();

    expect(app.queryAll('.lines tbody tr')[0]?.textContent).toMatch(/Martin\s*Lucas/);
  });

  it('warns when no bracket exists and links to the bracket creation', async () => {
    await openImport([]);
    await chooseText(CANONICAL_CSV);
    await goNext();

    expect(dialogText()).toContain('Étape 3 sur 4');
    expect(dialogText()).toContain("Aucun tableau n'est ouvert aux inscriptions");
    expect(app.query<HTMLAnchorElement>('a.create-link').getAttribute('href')).toContain(
      '/admin/tableaux/nouveau',
    );
    expect(app.query<HTMLButtonElement>(`${DIALOG_ACTIONS} .button-primary`).disabled).toBe(true);

    await app.selectOption('#import-bracket-0', '__none__');
    await goNext();

    expect(dialogText()).toContain('0 inscription');
    expect(dialogText()).toContain('2 joueurs à importer');
  });

  it('explains an empty source and a header-only file', async () => {
    await openImport();

    await app.typeInto('#import-paste', '   \n  ');
    expect(dialogText()).toContain('Aucune ligne n’a été trouvée');
    expect(app.query<HTMLButtonElement>(`${DIALOG_ACTIONS} .button-primary`).disabled).toBe(true);

    await chooseText('Nom;Prenom;Niveau;Tableaux');
    expect(dialogText()).toContain('Il n’y a que la ligne de titres');
    expect(app.query<HTMLButtonElement>(`${DIALOG_ACTIONS} .button-primary`).disabled).toBe(true);
  });

  it('closes with Escape and moves the focus to the step title', async () => {
    await openImport();
    await chooseText(CANONICAL_CSV);
    await goNext();

    expect(document.activeElement?.hasAttribute('data-step-heading')).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await app.settle();

    expect(app.queryAll('[role="dialog"]')).toHaveLength(0);
  });

  it('announces the step to assistive technologies', async () => {
    await openImport();
    await chooseText(CANONICAL_CSV);
    await goNext();

    expect(app.query('[role="dialog"] [aria-live="polite"]').textContent).toContain(
      'Étape 4 sur 4 : Aperçu',
    );
  });
});
