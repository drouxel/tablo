import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { LiveBracket } from '@tablo/contracts';
import { describeBracketFormat } from '../../../core/brackets/bracket-labels.helper';
import {
  computeBracketProgressPercent,
  describeLiveBracketStatus,
} from '../../../core/live/live-presentation.helper';
import { BracketTreeView } from '../../../ui/bracket-tree/bracket-tree';
import { LiveChip } from '../live-chip/live-chip';

@Component({
  selector: 'app-live-brackets-view',
  imports: [BracketTreeView, LiveChip],
  templateUrl: './live-brackets-view.html',
  styleUrl: './live-brackets-view.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LiveBracketsView {
  readonly brackets = input.required<readonly LiveBracket[]>();
  readonly pageLabel = input<string | null>(null);
  readonly treeVariant = input<'screen' | 'compact'>('compact');

  protected readonly cards = computed(() =>
    this.brackets().map((bracket) => ({
      bracket,
      formatLabel: describeBracketFormat(bracket.format),
      status: describeLiveBracketStatus(bracket.status),
      progressPercent: computeBracketProgressPercent(bracket),
    })),
  );
}
