import type { KnockoutStructure, SlotSource } from './knockout-types';

const ROUND_NAMES: ReadonlyMap<number, readonly [string, string]> = new Map([
  [4, ['Demi-finales', 'Demi-finale']],
  [8, ['Quarts de finale', 'Quart de finale']],
  [16, ['Huitièmes de finale', 'Huitième de finale']],
  [32, ['Seizièmes de finale', 'Seizième de finale']],
]);

export function roundNameOf(playerCount: number): string {
  return ROUND_NAMES.get(playerCount)?.[0] ?? `Tour de ${playerCount}`;
}

export function matchLabelOf(playerCount: number, position: number): string {
  const singular = ROUND_NAMES.get(playerCount)?.[1];
  return singular === undefined
    ? `Tour de ${playerCount} · match ${position}`
    : `${singular} ${position}`;
}

export function pairLabelOf(startRank: number): string {
  return startRank === 1 ? 'Finale' : `Match pour la ${startRank}e place`;
}

export function withGroupTitle(groupTitle: string | null, label: string): string {
  return groupTitle === null ? label : `${groupTitle} · ${label}`;
}

export function placesTitleOf(from: number, to: number): string {
  return `Places ${from} à ${to}`;
}

/** Libellé lisible de la provenance d'un joueur ; `null` pour une tête de série. */
export function describeSlotSource(
  structure: KnockoutStructure,
  source: SlotSource,
): string | null {
  if (source.kind === 'SEED') {
    return null;
  }
  const node = structure.nodes.find((candidate) => candidate.key === source.nodeKey);
  if (node === undefined) {
    throw new Error(`Unknown knockout node ${source.nodeKey}`);
  }
  return `${source.kind === 'WINNER_OF' ? 'Vainqueur' : 'Perdant'} ${node.matchLabel}`;
}
