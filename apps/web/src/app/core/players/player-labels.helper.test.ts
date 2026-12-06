import { describe, expect, it } from 'vitest';
import {
  PLAYER_STATUS_PRESENTATIONS,
  describeForfeitOutcome,
  describeImportLineError,
  describeImportSummary,
  describeRegistrationConflict,
} from './player-labels.helper';

const BRACKET_NAMES = new Map([
  ['b1', 'Dames'],
  ['b2', 'Vétérans'],
]);

describe('PLAYER_STATUS_PRESENTATIONS', () => {
  it('gives each status a distinct label, tone and icon', () => {
    const presentations = Object.values(PLAYER_STATUS_PRESENTATIONS);

    expect(presentations.map(({ label }) => label)).toEqual(['Présent', 'Absent', 'Forfait']);
    expect(new Set(presentations.map(({ tone }) => tone)).size).toBe(3);
    expect(new Set(presentations.map(({ icon }) => icon)).size).toBe(3);
  });
});

describe('describeRegistrationConflict', () => {
  it('states the limit of brackets per player', () => {
    expect(
      describeRegistrationConflict(
        { kind: 'MAX_BRACKETS_REACHED', maximumBracketsPerPlayer: 2 },
        BRACKET_NAMES,
      ),
    ).toBe('Limite de 2 tableaux atteinte pour ce joueur.');
    expect(
      describeRegistrationConflict(
        { kind: 'MAX_BRACKETS_REACHED', maximumBracketsPerPlayer: 1 },
        BRACKET_NAMES,
      ),
    ).toBe('Limite de 1 tableau atteinte pour ce joueur.');
  });

  it('names the incompatible brackets', () => {
    expect(
      describeRegistrationConflict(
        { kind: 'EXCLUSIVE_GROUP_CONFLICT', conflictingBracketIds: ['b1', 'b2', 'b3'] },
        BRACKET_NAMES,
      ),
    ).toBe('Ce tableau est incompatible avec : Dames, Vétérans, tableau inconnu.');
  });
});

describe('describeForfeitOutcome', () => {
  it('counts the matches awarded', () => {
    expect(describeForfeitOutcome('Léa Fontaine', { awardedMatchCount: 3 })).toEqual({
      headline: 'Forfait déclaré pour Léa Fontaine.',
      details: ['3 matchs attribués par forfait'],
    });
  });

  it('uses the singular', () => {
    expect(describeForfeitOutcome('Léa Fontaine', { awardedMatchCount: 1 }).details).toEqual([
      '1 match attribué par forfait',
    ]);
  });

  it('has no detail when no match is concerned', () => {
    expect(describeForfeitOutcome('Léa Fontaine', { awardedMatchCount: 0 }).details).toEqual([]);
  });
});

describe('describeImportLineError', () => {
  it.each([
    ['COLUMN_COUNT_INVALID', null, 'Nombre de colonnes incorrect : 2 à 4 colonnes sont attendues.'],
    ['LAST_NAME_REQUIRED', null, 'Le nom est manquant.'],
    ['FIRST_NAME_REQUIRED', null, 'Le prénom est manquant.'],
    ['RATING_INVALID', null, 'Le niveau doit être un entier supérieur ou égal à 0.'],
    ['UNKNOWN_BRACKET', 'Dames', "Le tableau « Dames » n'existe pas."],
    ['BRACKET_NOT_OPEN', 'Seniors', 'Le tableau « Seniors » est déjà démarré.'],
    ['DUPLICATE_IN_FILE', null, 'Ce joueur apparaît plusieurs fois dans le fichier.'],
    ['PLAYER_ALREADY_EXISTS', null, 'Ce joueur existe déjà.'],
    [
      'POLICY_CONFLICT',
      'MAX_BRACKETS_REACHED',
      'Le joueur dépasse le nombre maximal de tableaux autorisé.',
    ],
    [
      'POLICY_CONFLICT',
      'EXCLUSIVE_GROUP_CONFLICT',
      'Le joueur est inscrit à des tableaux incompatibles entre eux.',
    ],
    ['POLICY_CONFLICT', null, 'Une inscription est refusée par la politique multi-tableaux.'],
    ['AUTRE', null, 'Cette ligne est invalide.'],
  ])('describes %s (%s)', (code, detail, expected) => {
    expect(describeImportLineError({ lineNumber: 4, code, detail })).toBe(expected);
  });

  it('does not print a missing bracket name', () => {
    expect(describeImportLineError({ lineNumber: 4, code: 'UNKNOWN_BRACKET', detail: null })).toBe(
      "Le tableau «  » n'existe pas.",
    );
  });
});

describe('describeImportSummary', () => {
  it('summarises the created players and registrations', () => {
    expect(describeImportSummary({ createdPlayerCount: 24, registrationCount: 31 })).toBe(
      '24 joueurs créés, 31 inscriptions',
    );
    expect(describeImportSummary({ createdPlayerCount: 1, registrationCount: 0 })).toBe(
      '1 joueur créé, 0 inscription',
    );
  });
});
