import type { ElementRef } from '@angular/core';
import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  input,
  viewChild,
} from '@angular/core';
import type { PublicMatchView } from '@tablo/contracts';
import { countSetsWon } from '@tablo/domain';
import { Icon } from '../../../ui/icon/icon';
import { ClipboardCheckIcon } from '../match-icons';
import { formatSetsScore } from '../match-presentation.helper';
import { SetScoresTable } from '../set-scores-table/set-scores-table';

/** Confirmation d'envoi : le score attend la validation du juge-arbitre et ne peut plus être ressaisi. */
@Component({
  selector: 'app-submitted-notice',
  imports: [Icon, SetScoresTable],
  templateUrl: './submitted-notice.html',
  styleUrl: './submitted-notice.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubmittedNotice {
  readonly match = input.required<PublicMatchView>();

  protected readonly icon = ClipboardCheckIcon;
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  protected readonly scoreText = computed(() => {
    const { player1, player2 } = countSetsWon(this.match().sets ?? []);
    return formatSetsScore(player1, player2);
  });

  constructor() {
    afterNextRender(() => this.title().nativeElement.focus());
  }
}
