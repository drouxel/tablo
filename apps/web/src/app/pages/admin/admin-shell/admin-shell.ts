import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { RefereeSessionStore } from '../../../core/auth/referee-session.store';
import { BracketApiService } from '../../../core/brackets/bracket-api.service';
import { BracketListStore } from '../../../core/brackets/bracket-list.store';
import { formatIsoDate } from '../../../core/format/iso-date.helper';
import { PlayerApiService } from '../../../core/players/player-api.service';
import { PlayerDirectoryStore } from '../../../core/players/player-directory.store';
import { AdminEventStreamService } from '../../../core/realtime/admin-event-stream.service';
import { RoomApiService } from '../../../core/room/room-api.service';
import { RoomStore } from '../../../core/room/room.store';
import { NotFoundNavigationService } from '../../../core/routing/not-found-navigation.service';
import { ThemeService } from '../../../core/theme/theme.service';
import { AdminTournamentStore } from '../../../core/tournament/admin-tournament.store';
import { formatTableCount } from '../../../core/tournament/tournament-labels.helper';
import { Brand } from '../../../ui/brand/brand';
import { ConnectionStatus } from '../../../ui/connection-status/connection-status';
import { Icon } from '../../../ui/icon/icon';
import { LogOutIcon } from '../../../ui/icon/icons';
import { ThemeToggle } from '../../../ui/theme-toggle/theme-toggle';
import { buildNavigationItems } from './navigation-item.helper';

@Component({
  selector: 'app-admin-shell',
  imports: [Brand, ConnectionStatus, Icon, RouterLink, RouterOutlet, ThemeToggle],
  providers: [
    AdminEventStreamService,
    RoomApiService,
    RoomStore,
    PlayerApiService,
    PlayerDirectoryStore,
    BracketApiService,
    BracketListStore,
  ],
  templateUrl: './admin-shell.html',
  styleUrl: './admin-shell.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminShell {
  readonly tournamentId = input.required<string>();

  private readonly router = inject(Router);
  private readonly sessionStore = inject(RefereeSessionStore);
  private readonly notFoundNavigation = inject(NotFoundNavigationService);
  private readonly playerDirectory = inject(PlayerDirectoryStore);
  private readonly roomStore = inject(RoomStore);
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly store = inject(AdminTournamentStore);
  protected readonly eventStream = inject(AdminEventStreamService);
  protected readonly logOutIcon = LogOutIcon;
  protected readonly formatIsoDate = formatIsoDate;
  protected readonly formatTableCount = formatTableCount;
  protected readonly navigationItems = computed(() =>
    buildNavigationItems(
      this.tournamentId(),
      this.currentUrl(),
      this.playerDirectory.status() === 'ready' ? this.playerDirectory.playerCount() : null,
    ),
  );

  constructor() {
    inject(ThemeService).useRouteDefault('light');
    effect(() => void this.store.load(this.tournamentId()));
    effect(() => void this.playerDirectory.load(this.tournamentId()));
    effect(() => this.eventStream.connect(this.tournamentId()));
    effect(() => void this.roomStore.connect(this.tournamentId()));
    effect(() => {
      if (this.store.status() === 'not-found') {
        this.notFoundNavigation.showNotFound();
      }
    });
  }

  protected logOut(): void {
    this.sessionStore.clear();
    void this.router.navigate(['/t', this.tournamentId(), 'admin', 'login']);
  }
}
