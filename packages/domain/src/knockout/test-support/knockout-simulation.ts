import { resolveKnockout } from '../knockout-resolution';
import type { KnockoutNodeState, KnockoutStructure, ResolvedKnockoutNode } from '../knockout-types';

export function createRandomSource(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function createPlayerIds(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `p${index}`);
}

export function playNextReadyNode(
  structure: KnockoutStructure,
  playerIds: readonly string[],
  states: Map<string, KnockoutNodeState>,
  random: () => number,
): ResolvedKnockoutNode | undefined {
  const next = resolveKnockout(structure, playerIds, states).find((node) => node.status === 'PRET');
  if (next === undefined) {
    return undefined;
  }
  const isFirstWinner = random() < 0.5;
  const winnerId = (isFirstWinner ? next.player1Id : next.player2Id) as string;
  const loserId = (isFirstWinner ? next.player2Id : next.player1Id) as string;
  states.set(next.key, { status: 'TERMINE', outcome: { winnerId, loserId } });
  return next;
}

export function simulateTournament(
  structure: KnockoutStructure,
  playerIds: readonly string[],
  random: () => number,
): Map<string, KnockoutNodeState> {
  const states = new Map<string, KnockoutNodeState>();
  while (playNextReadyNode(structure, playerIds, states, random) !== undefined) {
    // chaque itération termine un match
  }
  return states;
}
