import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { PublicMatchView } from '@tablo/contracts';
import { Icon } from '../../../ui/icon/icon';
import {
  MATCH_STATUS_PRESENTATIONS,
  describeMatchContext,
  describeMatchFormat,
  formatMatchTableLabel,
} from '../match-presentation.helper';

/** En-tête d'un match : numéro de table, statut, tableau, phase et format. */
@Component({
  selector: 'app-match-header',
  imports: [Icon],
  templateUrl: './match-header.html',
  styleUrl: './match-header.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchHeader {
  readonly match = input.required<PublicMatchView>();
  readonly showPlayers = input(false);

  protected readonly tableLabel = computed(() => formatMatchTableLabel(this.match()));
  protected readonly status = computed(() => MATCH_STATUS_PRESENTATIONS[this.match().status]);
  protected readonly context = computed(() =>
    describeMatchContext(this.match(), this.tableLabel() !== null),
  );
  protected readonly format = computed(() => describeMatchFormat(this.match()));
}
