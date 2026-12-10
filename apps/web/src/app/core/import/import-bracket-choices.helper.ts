import type { BracketValueGroup } from '@tablo/domain';

/** Choix par clé de groupe : un nom de tableau, `null` pour « Ne pas inscrire » ; clé absente : pas encore choisi. */
export type BracketSelection = ReadonlyMap<string, string | null>;

/** Choix mémorisés par valeur normalisée de cellule. */
export type StoredBracketChoices = Readonly<Record<string, string | null>>;

/** Complète la sélection : choix déjà faits, sinon choix mémorisé (tableau encore ouvert), sinon suggestion. */
export function resolveBracketSelection(
  groups: readonly BracketValueGroup[],
  previous: BracketSelection,
  storedChoices: StoredBracketChoices,
  availableNames: ReadonlySet<string>,
): BracketSelection {
  const selection = new Map<string, string | null>();
  for (const group of groups) {
    const choice = previous.has(group.key)
      ? previous.get(group.key)
      : pickInitialChoice(group, storedChoices, availableNames);
    if (choice !== undefined) {
      selection.set(group.key, choice);
    }
  }
  return selection;
}

function pickInitialChoice(
  group: BracketValueGroup,
  storedChoices: StoredBracketChoices,
  availableNames: ReadonlySet<string>,
): string | null | undefined {
  const storedChoice = findStoredChoice(group, storedChoices, availableNames);
  return storedChoice === undefined ? (group.suggestedBracketName ?? undefined) : storedChoice;
}

function findStoredChoice(
  group: BracketValueGroup,
  storedChoices: StoredBracketChoices,
  availableNames: ReadonlySet<string>,
): string | null | undefined {
  for (const memberKey of group.memberKeys) {
    const choice = storedChoices[memberKey];
    if (choice === null || (choice !== undefined && availableNames.has(choice))) {
      return choice;
    }
  }
  return undefined;
}

export function areAllGroupsChosen(
  groups: readonly BracketValueGroup[],
  selection: BracketSelection,
): boolean {
  return groups.every((group) => selection.has(group.key));
}

/** Associe chaque valeur normalisée d'un groupe au tableau choisi, comme attendu par `buildFormImport`. */
export function buildBracketChoices(
  groups: readonly BracketValueGroup[],
  selection: BracketSelection,
): Map<string, string | null> {
  const choices = new Map<string, string | null>();
  for (const group of groups) {
    for (const memberKey of group.memberKeys) {
      choices.set(memberKey, selection.get(group.key) ?? null);
    }
  }
  return choices;
}

export function toStoredChoices(choices: ReadonlyMap<string, string | null>): StoredBracketChoices {
  return Object.fromEntries(choices);
}
