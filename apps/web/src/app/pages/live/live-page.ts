import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { LiveApiService } from '../../core/live/live-api.service';
import {
  WIDE_SCREEN_MINIMUM_WIDTH_PIXELS,
  buildCarouselSteps,
  countBracketPages,
  countPoolPages,
  paginateBrackets,
  paginatePools,
  parseCarouselIntervalSeconds,
  type LiveViewKind,
} from '../../core/live/live-carousel.helper';
import { formatLiveUpdateTime } from '../../core/live/live-presentation.helper';
import { LiveStore } from '../../core/live/live.store';
import { formatIsoDate } from '../../core/format/iso-date.helper';
import { RealtimeConnectionService } from '../../core/realtime/realtime-connection.service';
import { NotFoundNavigationService } from '../../core/routing/not-found-navigation.service';
import { ThemeService } from '../../core/theme/theme.service';
import { PublicTournamentStore } from '../../core/tournament/public-tournament.store';
import { Alert } from '../../ui/alert/alert';
import { Brand } from '../../ui/brand/brand';
import { ConnectionStatus } from '../../ui/connection-status/connection-status';
import { Icon } from '../../ui/icon/icon';
import { GitForkIcon, LayoutGridIcon, PauseIcon, PlayIcon, UsersIcon } from '../../ui/icon/icons';
import { LoadFailure } from '../../ui/load-failure/load-failure';
import { ThemeToggle } from '../../ui/theme-toggle/theme-toggle';
import { LiveBracketsView } from './live-brackets-view/live-brackets-view';
import { LiveCarousel } from './live-carousel';
import { LivePoolsView } from './live-pools-view/live-pools-view';
import { LiveTablesView } from './live-tables-view/live-tables-view';

const MILLISECONDS_PER_SECOND = 1_000;

const TAB_DEFINITIONS = [
  { view: 'tables', label: 'Tables', icon: LayoutGridIcon },
  { view: 'pools', label: 'Poules', icon: UsersIcon },
  { view: 'brackets', label: 'Tableaux', icon: GitForkIcon },
] as const satisfies readonly { view: LiveViewKind; label: string; icon: unknown }[];

@Component({
  selector: 'app-live-page',
  imports: [
    Alert,
    Brand,
    ConnectionStatus,
    Icon,
    LiveBracketsView,
    LivePoolsView,
    LiveTablesView,
    LoadFailure,
    ThemeToggle,
  ],
  providers: [RealtimeConnectionService, LiveApiService, LiveStore],
  templateUrl: './live-page.html',
  styleUrl: './live-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LivePage {
  protected readonly tabs = TAB_DEFINITIONS;
  protected readonly playIcon = PlayIcon;
  protected readonly pauseIcon = PauseIcon;

  readonly tournamentId = input.required<string>();
  readonly intervalle = input<string | undefined>();

  private readonly notFoundNavigation = inject(NotFoundNavigationService);
  private readonly document = inject(DOCUMENT);

  protected readonly realtimeConnection = inject(RealtimeConnectionService);
  protected readonly tournamentStore = inject(PublicTournamentStore);
  protected readonly liveStore = inject(LiveStore);
  protected readonly isConnectionLost = computed(
    () => this.realtimeConnection.connectionStatus() === 'reconnecting',
  );

  protected readonly carousel = new LiveCarousel({
    steps: computed(() => buildCarouselSteps(this.liveStore.view())),
    intervalMilliseconds: computed(
      () => parseCarouselIntervalSeconds(this.intervalle()) * MILLISECONDS_PER_SECOND,
    ),
    isInitiallyActive: this.isWideScreen(),
  });

  protected readonly currentView = computed(() => this.carousel.currentStep().view);
  protected readonly visiblePools = computed(() => {
    const pools = this.liveStore.view()?.pools ?? [];
    return this.carousel.isActive()
      ? paginatePools(pools, this.carousel.currentStep().pageIndex)
      : pools;
  });
  protected readonly poolPageLabel = computed(() => {
    const pageCount = countPoolPages(this.liveStore.view()?.pools.length ?? 0);
    return this.carousel.isActive() && pageCount > 1
      ? `Page ${this.carousel.currentStep().pageIndex + 1} sur ${pageCount}`
      : null;
  });
  protected readonly visibleBrackets = computed(() => {
    const brackets = this.liveStore.view()?.brackets ?? [];
    return this.carousel.isActive()
      ? paginateBrackets(brackets, this.carousel.currentStep().pageIndex)
      : brackets;
  });
  protected readonly bracketPageLabel = computed(() => {
    const pageCount = countBracketPages(this.liveStore.view()?.brackets ?? []);
    return this.carousel.isActive() && pageCount > 1
      ? `Tableau ${this.carousel.currentStep().pageIndex + 1} sur ${pageCount}`
      : null;
  });
  protected readonly treeVariant = computed(() =>
    this.carousel.isActive() ? 'screen' : 'compact',
  );
  protected readonly updateTime = computed(() => {
    const view = this.liveStore.view();
    return view === null ? null : formatLiveUpdateTime(view.generatedAt);
  });
  protected readonly tournamentDate = computed(() => {
    const tournament = this.tournamentStore.tournament();
    return tournament === null ? null : formatIsoDate(tournament.date);
  });
  protected readonly isFailed = computed(() => this.liveStore.status() === 'error');
  protected readonly isLoaded = computed(() => this.liveStore.view() !== null);

  constructor() {
    inject(ThemeService).useRouteDefault('light');
    effect(() => this.realtimeConnection.connect(this.tournamentId()));
    effect(() => void this.tournamentStore.load(this.tournamentId()));
    effect(() => void this.liveStore.follow(this.tournamentId()));
    effect(() => {
      const isMissing =
        this.tournamentStore.status() === 'not-found' || this.liveStore.status() === 'not-found';
      if (isMissing) {
        this.notFoundNavigation.showNotFound();
      }
    });
  }

  protected retry(): void {
    if (this.tournamentStore.status() === 'error') {
      void this.tournamentStore.retry();
    }
    if (this.liveStore.status() === 'error') {
      void this.liveStore.retry();
    }
  }

  private isWideScreen(): boolean {
    const viewportWidth = this.document.defaultView?.innerWidth ?? 0;
    return viewportWidth >= WIDE_SCREEN_MINIMUM_WIDTH_PIXELS;
  }
}
