import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { RoomApiService } from '../../../core/room/room-api.service';
import { MatchSheetStore } from '../../../core/room/match-sheet.store';
import { parseMatchIdsParam } from '../../../core/room/match-sheet.helper';
import { BracketApiService } from '../../../core/brackets/bracket-api.service';
import { PlayerApiService } from '../../../core/players/player-api.service';
import { NotFoundNavigationService } from '../../../core/routing/not-found-navigation.service';
import { ThemeService } from '../../../core/theme/theme.service';
import { AdminTournamentStore } from '../../../core/tournament/admin-tournament.store';
import { resolveEffectiveBaseUrl } from '../../../core/tournament/public-base-url.helper';
import { Icon } from '../../../ui/icon/icon';
import { ArrowLeftIcon, PrinterIcon } from '../../../ui/icon/icons';
import { LoadFailure } from '../../../ui/load-failure/load-failure';
import { buildMatchSheetViews, describeMissingMatches } from './match-sheet-view.helper';

@Component({
  selector: 'app-match-sheets-page',
  imports: [Icon, LoadFailure, RouterLink],
  providers: [RoomApiService, BracketApiService, PlayerApiService, MatchSheetStore],
  templateUrl: './match-sheets-page.html',
  styleUrl: './match-sheets-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchSheetsPage {
  readonly tournamentId = input.required<string>();
  readonly matchIds = input<string | undefined>(undefined);

  protected readonly arrowLeftIcon = ArrowLeftIcon;
  protected readonly printerIcon = PrinterIcon;
  protected readonly tournament = inject(AdminTournamentStore);
  protected readonly sheetStore = inject(MatchSheetStore);

  private readonly document = inject(DOCUMENT);
  private readonly notFoundNavigation = inject(NotFoundNavigationService);

  protected readonly isReady = computed(
    () => this.tournament.status() === 'ready' && this.sheetStore.status() === 'ready',
  );
  protected readonly hasFailed = computed(
    () => this.tournament.status() === 'error' || this.sheetStore.status() === 'error',
  );
  protected readonly sheets = computed(() => {
    const view = this.tournament.view();
    if (view === null || this.sheetStore.status() !== 'ready') {
      return [];
    }
    return buildMatchSheetViews(
      {
        tournamentId: view.id,
        tournamentName: view.name,
        scoreEntryMode: view.scoreEntryMode,
        publicBaseUrl: resolveEffectiveBaseUrl(view.publicBaseUrl, this.document.location.origin),
      },
      this.sheetStore.sources(),
      this.sheetStore.playersById(),
    );
  });
  protected readonly missingMessage = computed(() =>
    describeMissingMatches(this.sheetStore.missingMatchIds().length),
  );

  constructor() {
    const themeService = inject(ThemeService);
    themeService.forceTheme('light');
    inject(DestroyRef).onDestroy(() => themeService.forceTheme(null));
    effect(() => void this.tournament.load(this.tournamentId()));
    effect(
      () => void this.sheetStore.load(this.tournamentId(), parseMatchIdsParam(this.matchIds())),
    );
    effect(() => {
      if (this.tournament.status() === 'not-found') {
        this.notFoundNavigation.showNotFound();
      }
    });
  }

  protected retry(): void {
    void this.tournament.retry();
    void this.sheetStore.load(this.tournamentId(), parseMatchIdsParam(this.matchIds()));
  }

  protected print(): void {
    this.document.defaultView?.print();
  }
}
