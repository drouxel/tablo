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
import { NotFoundNavigationService } from '../../../core/routing/not-found-navigation.service';
import { ThemeService } from '../../../core/theme/theme.service';
import { AdminTournamentStore } from '../../../core/tournament/admin-tournament.store';
import { resolveEffectiveBaseUrl } from '../../../core/tournament/public-base-url.helper';
import { LoadFailure } from '../../../ui/load-failure/load-failure';
import { buildQrLabels, paginateLabels } from './qr-code-sheet.helper';
import { type QrSvgPath, buildQrSvgPath } from './qr-svg.helper';
import { Icon } from '../../../ui/icon/icon';
import { ArrowLeftIcon, PrinterIcon } from '../../../ui/icon/icons';

interface RenderedQrLabel {
  readonly tableNumber: number;
  readonly accessUrl: string;
  readonly qr: QrSvgPath;
}

@Component({
  selector: 'app-qr-codes-page',
  imports: [Icon, LoadFailure, RouterLink],
  templateUrl: './qr-codes-page.html',
  styleUrl: './qr-codes-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QrCodesPage {
  protected readonly arrowLeftIcon = ArrowLeftIcon;
  protected readonly printerIcon = PrinterIcon;
  readonly tournamentId = input.required<string>();

  private readonly document = inject(DOCUMENT);
  private readonly notFoundNavigation = inject(NotFoundNavigationService);

  protected readonly store = inject(AdminTournamentStore);
  protected readonly pages = computed(() => this.buildPages());

  constructor() {
    const themeService = inject(ThemeService);
    themeService.forceTheme('light');
    inject(DestroyRef).onDestroy(() => themeService.forceTheme(null));
    effect(() => void this.store.load(this.tournamentId()));
    effect(() => {
      if (this.store.status() === 'not-found') {
        this.notFoundNavigation.showNotFound();
      }
    });
  }

  protected print(): void {
    this.document.defaultView?.print();
  }

  private buildPages(): RenderedQrLabel[][] {
    const view = this.store.view();
    if (view === null) {
      return [];
    }
    const publicBaseUrl = resolveEffectiveBaseUrl(
      view.publicBaseUrl,
      this.document.location.origin,
    );
    const labels = buildQrLabels({
      tournamentId: view.id,
      tableCount: view.tableCount,
      publicBaseUrl,
    });
    return paginateLabels(
      labels.map((label) => ({ ...label, qr: buildQrSvgPath(label.accessUrl) })),
    );
  }
}
