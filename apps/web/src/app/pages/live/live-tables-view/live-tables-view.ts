import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import type { LiveMatch, LiveTable } from '@tablo/contracts';
import { formatTableLabel } from '@tablo/domain';
import {
  computeNextHighlightExpiryDelay,
  findRecentCallMatchIds,
} from '../../../core/live/live-recency.helper';
import { describeMatchOrigin } from '../../../core/live/live-presentation.helper';
import { ClockIcon, PlayIcon, SparklesIcon } from '../../../ui/icon/icons';
import { LiveChip } from '../live-chip/live-chip';

type TableCardState = 'free' | 'playing' | 'validating';

interface TableCard {
  readonly number: number;
  readonly label: string;
  readonly state: TableCardState;
  readonly isRecent: boolean;
  readonly match: LiveMatch | null;
  readonly origin: string;
}

function resolveCardState(table: LiveTable): TableCardState {
  if (table.match === null) {
    return 'free';
  }
  return table.match.status === 'A_VALIDER' ? 'validating' : 'playing';
}

@Component({
  selector: 'app-live-tables-view',
  imports: [LiveChip],
  templateUrl: './live-tables-view.html',
  styleUrl: './live-tables-view.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LiveTablesView {
  protected readonly clockIcon = ClockIcon;
  protected readonly playIcon = PlayIcon;
  protected readonly sparklesIcon = SparklesIcon;

  readonly tables = input.required<readonly LiveTable[]>();
  readonly serverClockOffsetMilliseconds = input.required<number>();

  private readonly highlightRevision = signal(0);

  protected readonly cards = computed<readonly TableCard[]>(() => {
    this.highlightRevision();
    const recentMatchIds = findRecentCallMatchIds(
      this.tables(),
      Date.now() + this.serverClockOffsetMilliseconds(),
    );
    return this.tables().map((table) => ({
      number: table.number,
      label: formatTableLabel(table.number),
      state: resolveCardState(table),
      isRecent: table.match !== null && recentMatchIds.has(table.match.matchId),
      match: table.match,
      origin: table.match === null ? '' : describeMatchOrigin(table.match),
    }));
  });

  constructor() {
    effect((onCleanup) => {
      this.highlightRevision();
      const delay = computeNextHighlightExpiryDelay(
        this.tables(),
        Date.now() + this.serverClockOffsetMilliseconds(),
      );
      if (delay !== null) {
        const timeoutHandle = setTimeout(() => this.highlightRevision.update((n) => n + 1), delay);
        onCleanup(() => clearTimeout(timeoutHandle));
      }
    });
  }
}
