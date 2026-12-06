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
import { Icon } from '../../../ui/icon/icon';
import { FileSpreadsheetIcon, FileTextIcon } from '../../../ui/icon/icons';
import { LoadFailure } from '../../../ui/load-failure/load-failure';
import { PageHeader } from '../../../ui/page-header/page-header';
import { RankingCard } from '../../../ui/ranking-card/ranking-card';

@Component({
  selector: 'app-classements-page',
  imports: [Icon, LoadFailure, PageHeader, RankingCard],
  providers: [RankingApiService, RankingStore],
  templateUrl: './classements-page.html',
  styleUrl: './classements-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClassementsPage {
  readonly tournamentId = input.required<string>();

  protected readonly store = inject(RankingStore);
  protected readonly icons = { csv: FileSpreadsheetIcon, pdf: FileTextIcon };

  private readonly roomStore = inject(RoomStore);
  private readonly tournamentStore = inject(AdminTournamentStore);
  private readonly downloader = inject(RankingDownloadService);
  private lastSeenRoomRevision = this.roomStore.revision();

  constructor() {
    effect(() => void this.tournamentStore.load(this.tournamentId()));
    effect(() => void this.store.load(this.tournamentId(), null));
    effect(() => {
      const revision = this.roomStore.revision();
      if (revision > this.lastSeenRoomRevision) {
        void this.store.refresh();
      }
      this.lastSeenRoomRevision = revision;
    });
  }

  protected exportAll(format: RankingExportFormat): Promise<void> {
    return this.export(format, this.store.rankings());
  }

  protected exportOne(format: RankingExportFormat, ranking: BracketRanking): Promise<void> {
    return this.export(format, [ranking]);
  }

  private export(format: RankingExportFormat, rankings: readonly BracketRanking[]): Promise<void> {
    const context = buildRankingExportContext(this.tournamentStore.view(), new Date());
    return this.downloader.download(format, rankings, context);
  }
}
