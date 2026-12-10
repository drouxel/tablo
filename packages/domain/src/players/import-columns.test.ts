import { describe, expect, it } from 'vitest';
import { parseDelimitedText } from './delimited-text';
import { buildHeaderSignature, detectHeaderRow, suggestColumnRoles } from './import-columns';

function rolesOf(text: string, hasHeaderRow: boolean) {
  return suggestColumnRoles(parseDelimitedText(text), hasHeaderRow);
}

describe('detectHeaderRow', () => {
  it('recognises a known heading', () => {
    expect(detectHeaderRow(parseDelimitedText('Horodateur;Nom;Prénom\nx;Dupont;Jean'))).toBe(true);
  });

  it('recognises any heading containing the word tableau, catégorie or épreuve', () => {
    expect(detectHeaderRow(parseDelimitedText('Votre tableau préféré;Truc\na;b'))).toBe(true);
  });

  it('recognises a heading without numbers above a row with numbers', () => {
    expect(detectHeaderRow(parseDelimitedText('Alpha;Beta;Gamma\nDupont;Jean;1200'))).toBe(true);
  });

  it('rejects a file whose first row looks like data', () => {
    expect(detectHeaderRow(parseDelimitedText('Dupont;Jean'))).toBe(false);
    expect(detectHeaderRow(parseDelimitedText('Dupont;Jean;1200\nMartin;Léa;650'))).toBe(false);
    expect(detectHeaderRow(parseDelimitedText('Dupont;Jean\nMartin;Léa'))).toBe(false);
  });

  it('rejects an empty file', () => {
    expect(detectHeaderRow(parseDelimitedText(''))).toBe(false);
  });
});

describe('suggestColumnRoles', () => {
  it('maps known headings and ignores the others', () => {
    expect(
      rolesOf('Horodateur;Nom;Prénom;Téléphone;Niveau;Tableaux;Présent\n1;2;3;4;5;6;7', true),
    ).toEqual(['IGNORED', 'LAST_NAME', 'FIRST_NAME', 'IGNORED', 'RATING', 'BRACKETS', 'IGNORED']);
  });

  it('offers a full name column only when no last or first name column exists', () => {
    expect(rolesOf('Joueur;Classement;Epreuve\na;b;c', true)).toEqual([
      'FULL_NAME',
      'RATING',
      'BRACKETS',
    ]);
    expect(rolesOf('Nom;Joueur\na;b', true)).toEqual(['LAST_NAME', 'IGNORED']);
  });

  it('gives a role to the first claiming column only', () => {
    expect(rolesOf('Nom;Nom de famille;Prénom\na;b;c', true)).toEqual([
      'LAST_NAME',
      'IGNORED',
      'FIRST_NAME',
    ]);
  });

  it('covers the longest row, with empty headings ignored', () => {
    expect(rolesOf('Nom;Prénom;;\na;b;c;d;e', true)).toEqual([
      'LAST_NAME',
      'FIRST_NAME',
      'IGNORED',
      'IGNORED',
      'IGNORED',
    ]);
  });

  it('applies the canonical layout without a heading', () => {
    expect(rolesOf('Dupont;Jean;1200;Open,Loisirs\nMartin;Léa;;Dames', false)).toEqual([
      'LAST_NAME',
      'FIRST_NAME',
      'RATING',
      'BRACKETS',
    ]);
  });

  it('reads a non-numeric third column as brackets without a heading', () => {
    expect(rolesOf('Dupont;Jean;Open\nMartin;Léa;Dames;x', false)).toEqual([
      'LAST_NAME',
      'FIRST_NAME',
      'BRACKETS',
      'IGNORED',
    ]);
  });

  it('gives no role to an empty file', () => {
    expect(rolesOf('', false)).toEqual([]);
  });
});

describe('buildHeaderSignature', () => {
  it('joins the normalised non-empty headings', () => {
    expect(buildHeaderSignature(['Horodateur', ' Prénom ', '', 'Tableau'])).toBe(
      'horodateur|prenom|tableau',
    );
  });
});
