import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { BracketTree, BracketTreeNode, KnockoutTreeNameResponse } from '@tablo/contracts';
import { Icon } from '../icon/icon';
import { CircleCheckIcon } from '../icon/icons';
import {
  buildMatchCard,
  countTallestColumn,
  describeTreeTitle,
  groupRankingGroups,
  groupTreeColumns,
  type MatchCard,
} from './bracket-tree.helper';

const DENSE_MINIMUM_ROWS = 5;
const TIGHT_MINIMUM_ROWS = 9;

interface TreeSectionView {
  readonly tree: BracketTree;
  readonly title: string;
  readonly density: 'roomy' | 'dense' | 'tight';
  readonly columns: readonly {
    readonly title: string;
    readonly isPairedWithNextColumn: boolean;
    readonly cards: readonly MatchCard[];
  }[];
  readonly groups: readonly {
    readonly groupKey: string;
    readonly title: string;
    readonly cards: readonly MatchCard[];
  }[];
}

function resolveDensity(rowCount: number): TreeSectionView['density'] {
  if (rowCount >= TIGHT_MINIMUM_ROWS) {
    return 'tight';
  }
  return rowCount >= DENSE_MINIMUM_ROWS ? 'dense' : 'roomy';
}

function buildSection(tree: BracketTree): TreeSectionView {
  const columns = groupTreeColumns(tree);
  return {
    tree,
    title: describeTreeTitle(tree),
    density: resolveDensity(countTallestColumn(columns)),
    columns: columns.map((column) => ({
      title: column.title,
      isPairedWithNextColumn: column.isPairedWithNextColumn,
      cards: column.nodes.map(buildMatchCard),
    })),
    groups: groupRankingGroups(tree).map((group) => ({
      groupKey: group.groupKey,
      title: group.title,
      cards: group.nodes.map(buildMatchCard),
    })),
  };
}

@Component({
  selector: 'app-bracket-tree',
  imports: [Icon, NgTemplateOutlet],
  templateUrl: './bracket-tree.html',
  styleUrl: './bracket-tree.css',
  host: { '[attr.data-variant]': 'variant()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BracketTreeView {
  readonly trees = input.required<readonly BracketTree[]>();
  readonly variant = input<'screen' | 'compact'>('compact');
  readonly isSelectable = input(false);
  readonly nodeSelected = output<{ tree: KnockoutTreeNameResponse; node: BracketTreeNode }>();

  protected readonly checkIcon = CircleCheckIcon;
  protected readonly sections = computed(() => this.trees().map(buildSection));

  protected select(tree: BracketTree, card: MatchCard): void {
    this.nodeSelected.emit({ tree: tree.tree, node: card.node });
  }
}
