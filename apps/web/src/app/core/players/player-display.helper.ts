import type { Player } from '@tablo/contracts';

export type PlayerGlobalStatus = Player['globalStatus'];
export type PlayerStatusFilter = 'ALL' | PlayerGlobalStatus;

export interface PlayerFilterCriteria {
  readonly searchText: string;
  readonly status: PlayerStatusFilter;
}

type PlayerName = Pick<Player, 'firstName' | 'lastName'>;

const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

/** Écrit le nom d'un joueur « Prénom Nom ». */
export function formatPlayerName(player: PlayerName): string {
  return `${player.firstName} ${player.lastName}`;
}

/** Écrit le nom d'un joueur avec l'initiale du prénom : « T. Fourier ». */
export function formatAbbreviatedPlayerName(player: PlayerName): string {
  const initial = player.firstName.trim().charAt(0).toUpperCase();
  return initial === '' ? player.lastName : `${initial}. ${player.lastName}`;
}

/** Trie les joueurs par nom puis prénom, sans tenir compte de la casse ni des accents. */
export function sortPlayersByName(players: readonly Player[]): Player[] {
  return [...players].sort(
    (left, right) =>
      collator.compare(left.lastName, right.lastName) ||
      collator.compare(left.firstName, right.firstName),
  );
}

/** Filtre les joueurs par statut et par texte ; chaque mot saisi doit figurer dans le nom complet. */
export function filterPlayers(
  players: readonly Player[],
  criteria: PlayerFilterCriteria,
): Player[] {
  const searchTerms = foldText(criteria.searchText).split(' ').filter(isNotEmpty);
  return players.filter(
    (player) =>
      (criteria.status === 'ALL' || player.globalStatus === criteria.status) &&
      matchesSearchTerms(player, searchTerms),
  );
}

/** Compte les joueurs de chaque statut. */
export function countPlayersByStatus(
  players: readonly Player[],
): Record<PlayerGlobalStatus, number> {
  const counts: Record<PlayerGlobalStatus, number> = { PRESENT: 0, ABSENT: 0, FORFAIT: 0 };
  for (const player of players) {
    counts[player.globalStatus] += 1;
  }
  return counts;
}

function matchesSearchTerms(player: PlayerName, searchTerms: readonly string[]): boolean {
  const searchableName = foldText(`${player.firstName} ${player.lastName}`);
  return searchTerms.every((term) => searchableName.includes(term));
}

function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function isNotEmpty(text: string): boolean {
  return text.length > 0;
}
