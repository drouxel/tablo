import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import type { BracketRanking } from '@tablo/contracts';
import {
  type RankingExportFormat,
  RankingDownloadService,
} from '../../../core/export/ranking-download.service';
import { buildRankingExportContext } from '../../../core/export/ranking-export-context.helper';
import { RankingApiService } from '../../../core/rankings/ranking-api.service';
import { RankingStore } from '../../../core/rankings/ranking.store';
import { RoomStore } from '../../../core/room/room.store';
import { AdminTournamentStore } from '../../../core/tournament/admin-tournament.store';
import { LoadFailure } from '../../../ui/load-failure/load-failure';
import { RankingCard } from '../../../ui/ranking-card/ranking-card';

/** Classement final d'un tableau actif, mis à jour à chaque changement de la salle. */
@Component({
  selector: 'app-bracket-ranking-panel',
  imports: [LoadFailure, RankingCard],
  providers: [RankingApiService, RankingStore],
  template: `
    <section class="ranking-panel" aria-labelledby="final-ranking-title">
      <h2 class="heading" id="final-ranking-title">Classement final</h2>
      @switch (store.status()) {
        @case ('ready') {
          @for (ranking of store.rankings(); track ranking.bracketId) {
            <app-ranking-card
              [ranking]="ranking"
              [isTitleVisible]="false"
              (exportRequested)="export($event, ranking)"
            />
          }
        }
        @case ('error') {
          <app-load-failure [message]="store.failureMessage()" (retryRequested)="store.retry()" />
        }
        @default {
          <p class="status" role="status">Chargement du classement…</p>
        }
      }
    </section>
  `,
  styles: `
    .ranking-panel {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }
    .heading {
      font-size: var(--text-xl, var(--text-lg));
      font-weight: 700;
    }
    .status {
      color: var(--color-ink-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BracketRankingPanel {
  readonly tournamentId = input.required<string>();
  readonly bracketId = input.required<string>();

  protected readonly store = inject(RankingStore);

  private readonly roomStore = inject(RoomStore);
  private readonly tournamentStore = inject(AdminTournamentStore);
  private readonly downloader = inject(RankingDownloadService);
  private lastSeenRoomRevision = this.roomStore.revision();

  constructor() {
    effect(() => void this.tournamentStore.load(this.tournamentId()));
    effect(() => void this.store.load(this.tournamentId(), this.bracketId()));
    effect(() => {
      const revision = this.roomStore.revision();
      if (revision > this.lastSeenRoomRevision) {
        void this.store.refresh();
      }
      this.lastSeenRoomRevision = revision;
    });
  }

  protected export(format: RankingExportFormat, ranking: BracketRanking): Promise<void> {
    const context = buildRankingExportContext(this.tournamentStore.view(), new Date());
    return this.downloader.download(format, [ranking], context);
  }
}
