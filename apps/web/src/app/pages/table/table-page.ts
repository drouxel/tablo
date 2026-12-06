import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  numberAttribute,
} from '@angular/core';
import { formatTableLabel } from '@tablo/domain';
import { PublicMatchApiService } from '../../core/public-match/public-match-api.service';
import { PublicMatchStore } from '../../core/public-match/public-match.store';
import { RealtimeConnectionService } from '../../core/realtime/realtime-connection.service';
import { NotFoundNavigationService } from '../../core/routing/not-found-navigation.service';
import { ThemeService } from '../../core/theme/theme.service';
import { PublicTournamentStore } from '../../core/tournament/public-tournament.store';
import { Icon } from '../../ui/icon/icon';
import { ClockIcon } from '../../ui/icon/icons';
import { LoadFailure } from '../../ui/load-failure/load-failure';
import { PublicScreen } from '../../ui/public-screen/public-screen';
import { MatchPanel } from '../match/match-panel/match-panel';
import { describeMatchAnnouncement } from '../match/match-presentation.helper';

@Component({
  selector: 'app-table-page',
  imports: [Icon, LoadFailure, MatchPanel, PublicScreen],
  providers: [RealtimeConnectionService, PublicMatchApiService, PublicMatchStore],
  templateUrl: './table-page.html',
  styleUrl: './table-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TablePage {
  protected readonly clockIcon = ClockIcon;
  readonly tournamentId = input.required<string>();
  readonly tableNumber = input.required<number, unknown>({ transform: numberAttribute });

  private readonly notFoundNavigation = inject(NotFoundNavigationService);

  protected readonly realtimeConnection = inject(RealtimeConnectionService);
  protected readonly tournamentStore = inject(PublicTournamentStore);
  protected readonly matchStore = inject(PublicMatchStore);
  protected readonly tableLabel = computed(() => formatTableLabel(this.tableNumber()));
  protected readonly isUnknownTable = computed(() => {
    const tournament = this.tournamentStore.tournament();
    return tournament !== null && this.tableNumber() > tournament.tableCount;
  });
  protected readonly announcement = computed(() =>
    this.matchStore.status() === 'ready'
      ? describeMatchAnnouncement(this.matchStore.match(), this.tableNumber())
      : '',
  );

  protected retry(): void {
    if (this.tournamentStore.status() === 'error') {
      void this.tournamentStore.retry();
    }
    if (this.matchStore.status() === 'error') {
      void this.matchStore.retry();
    }
  }

  constructor() {
    inject(ThemeService).useRouteDefault('dark');
    effect(() => this.realtimeConnection.connect(this.tournamentId()));
    effect(() => void this.tournamentStore.load(this.tournamentId()));
    effect(
      () =>
        void this.matchStore.follow({
          kind: 'table',
          tournamentId: this.tournamentId(),
          tableNumber: this.tableNumber(),
        }),
    );
    effect(() => {
      const isMissing =
        this.tournamentStore.status() === 'not-found' || this.matchStore.status() === 'not-found';
      if (isMissing || this.isUnknownTable()) {
        this.notFoundNavigation.showNotFound();
      }
    });
  }
}
