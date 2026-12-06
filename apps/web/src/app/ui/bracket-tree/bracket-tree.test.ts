import { TestBed } from '@angular/core/testing';
import type { BracketTree, BracketTreeNode } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import { BracketTreeView } from './bracket-tree';
import {
  buildFakeBracketTree,
  buildFakePlayer,
  buildFakeRankingGroup,
  buildFakeTreeMatch,
} from './fake-bracket-tree.test-support';

function buildFullRankingTree(): BracketTree {
  const tree = buildFakeBracketTree(11, { hasFullRanking: true });
  return {
    ...tree,
    nodes: [
      ...tree.nodes,
      ...buildFakeRankingGroup('MAIN', 'P3', 'Match pour la 3e place', 1, 3),
      ...buildFakeRankingGroup('MAIN', 'L8', 'Places 5 à 8', 2, 5),
    ],
  };
}

function render(trees: readonly BracketTree[], isSelectable = false) {
  const fixture = TestBed.createComponent(BracketTreeView);
  fixture.componentRef.setInput('trees', trees);
  fixture.componentRef.setInput('isSelectable', isSelectable);
  fixture.detectChanges();
  const selections: { tree: string; node: BracketTreeNode }[] = [];
  fixture.componentInstance.nodeSelected.subscribe((selection) => selections.push(selection));
  return { element: fixture.nativeElement as HTMLElement, selections };
}

describe('BracketTreeView', () => {
  it('renders a section per tree with its entrants and its full ranking mention', () => {
    const { element } = render([
      buildFullRankingTree(),
      buildFakeBracketTree(4, { tree: 'CONSOLATION' }),
    ]);

    const sections = [...element.querySelectorAll('.tree')];
    expect(sections.map((section) => section.querySelector('.tree-title')?.textContent)).toEqual([
      'Tableau principal',
      'Consolante',
    ]);
    expect(sections[0]?.textContent).toContain('11 engagés');
    expect(sections[0]?.textContent).toContain('Tableau intégral');
    expect(sections[1]?.textContent).not.toContain('Tableau intégral');
  });

  it('lays the chain in columns, barrage first, and the ranking groups below', () => {
    const { element } = render([buildFullRankingTree()]);

    expect([...element.querySelectorAll('.round-title')].map((title) => title.textContent)).toEqual(
      ['Barrage', 'Quarts de finale', 'Demi-finales', 'Finale'],
    );
    expect([...element.querySelectorAll('.group-title')].map((title) => title.textContent)).toEqual(
      ['Match pour la 3e place', 'Places 5 à 8'],
    );
    expect(element.querySelectorAll('.group .match')).toHaveLength(3);
    expect(element.querySelector('.group .stake')?.textContent).toBe('pour la 3e place');
  });

  it('shows the replacement label of an unknown player in the round', () => {
    const { element } = render([buildFakeBracketTree(8)]);

    expect(element.querySelector('.player.is-unknown')?.textContent).toContain(
      'Vainqueur Demi-finales 1',
    );
  });

  it('shows the winner, the forfeit and the score of a finished match', () => {
    const tree = buildFakeBracketTree(2);
    const [alice, bob] = [buildFakePlayer(1), buildFakePlayer(2)];
    const [finale] = tree.nodes;
    const finished = {
      ...tree,
      nodes: [
        {
          ...(finale as BracketTreeNode),
          match: buildFakeTreeMatch({
            status: 'TERMINE',
            player1: alice,
            player2: bob,
            sets: [{ player1Points: 11, player2Points: 4 }],
            winnerId: alice.id,
            forfeitedPlayerId: bob.id,
          }),
        },
      ],
    };

    const { element } = render([finished]);

    expect(element.querySelector('.player.is-winner')?.textContent).toContain('Joueur 1');
    expect(element.querySelector('.player.is-forfeited')?.textContent).toContain('forfait');
    expect(element.querySelector('.score')?.textContent).toBe('1 – 0');
  });

  it('is read-only by default', () => {
    const { element } = render([buildFakeBracketTree(4)]);

    expect(element.querySelectorAll('button.match')).toHaveLength(0);
    expect(element.querySelector('.match')?.getAttribute('role')).toBe('group');
    expect(element.querySelector('.match')?.getAttribute('aria-label')).toContain('contre');
  });

  it('emits the selected node with its tree when selectable', () => {
    const { element, selections } = render(
      [buildFakeBracketTree(4, { tree: 'CONSOLATION' })],
      true,
    );

    const matches = element.querySelectorAll<HTMLButtonElement>('button.match');
    matches[1]?.click();

    expect(matches).toHaveLength(3);
    expect(selections).toHaveLength(1);
    expect(selections[0]?.tree).toBe('CONSOLATION');
    expect(selections[0]?.node.key).toBe('CONSOLATION-1-2');
  });
});
