import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { PublicMatchApiService } from '../../core/public-match/public-match-api.service';
import { PublicMatchStore } from '../../core/public-match/public-match.store';
import { RealtimeConnectionService } from '../../core/realtime/realtime-connection.service';
import { NotFoundNavigationService } from '../../core/routing/not-found-navigation.service';
import { ThemeService } from '../../core/theme/theme.service';
import { LoadFailure } from '../../ui/load-failure/load-failure';
import { PublicScreen } from '../../ui/public-screen/public-screen';
import { MatchPanel } from './match-panel/match-panel';
import { describeMatchAnnouncement } from './match-presentation.helper';

@Component({
  selector: 'app-match-page',
  imports: [LoadFailure, MatchPanel, PublicScreen],
  providers: [RealtimeConnectionService, PublicMatchApiService, PublicMatchStore],
  templateUrl: './match-page.html',
  styleUrl: './match-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchPage {
  readonly tournamentId = input.required<string>();
  readonly matchId = input.required<string>();

  private readonly notFoundNavigation = inject(NotFoundNavigationService);

  protected readonly realtimeConnection = inject(RealtimeConnectionService);
  protected readonly matchStore = inject(PublicMatchStore);
  protected readonly announcement = computed(() =>
    this.matchStore.status() === 'ready'
      ? describeMatchAnnouncement(this.matchStore.match(), null)
      : '',
  );

  constructor() {
    inject(ThemeService).useRouteDefault('dark');
    effect(() => this.realtimeConnection.connect(this.tournamentId()));
    effect(
      () =>
        void this.matchStore.follow({
          kind: 'match',
          tournamentId: this.tournamentId(),
          matchId: this.matchId(),
        }),
    );
    effect(() => {
      if (this.matchStore.status() === 'not-found') {
        this.notFoundNavigation.showNotFound();
      }
    });
  }
}
