import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { PublicMatchView } from '@tablo/contracts';
import type { SetScore } from '@tablo/domain';
import { vibrateLightly } from '../../../core/public-match/haptic.helper';
import { PublicMatchStore } from '../../../core/public-match/public-match.store';
import { Icon } from '../../../ui/icon/icon';
import { MatchHeader } from '../match-header/match-header';
import { InfoIcon } from '../match-icons';
import { MatchRecap } from '../match-recap/match-recap';
import { ScoreEntryForm } from '../score-entry-form/score-entry-form';
import { SubmittedNotice } from '../submitted-notice/submitted-notice';

/** Affiche un match selon son statut : saisie, confirmation d'envoi, récapitulatif ou information. */
@Component({
  selector: 'app-match-panel',
  imports: [Icon, MatchHeader, MatchRecap, ScoreEntryForm, SubmittedNotice],
  templateUrl: './match-panel.html',
  styleUrl: './match-panel.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchPanel {
  readonly match = input.required<PublicMatchView>();

  protected readonly matchStore = inject(PublicMatchStore);
  protected readonly infoIcon = InfoIcon;
  protected readonly infoMessage = computed(() => {
    const match = this.match();
    if (match.status === 'EN_COURS' && !match.isScoreEntryEnabled) {
      return 'Les scores sont saisis par le juge-arbitre.';
    }
    return match.status === 'EN_ATTENTE' || match.status === 'PRET'
      ? "Ce match n'est pas encore appelé sur une table."
      : null;
  });

  protected async submitScore(sets: readonly SetScore[]): Promise<void> {
    if (await this.matchStore.submitScore(sets)) {
      vibrateLightly();
    }
  }
}
